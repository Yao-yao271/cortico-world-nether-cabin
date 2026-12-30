// A loopback-only mock of the four console endpoints the two real Worlds use.
// No deployment, config file, desktop process, chat model, or write to a live instance.
import http from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const manifest = JSON.parse(readFileSync(new URL('../cortico-world-nether-cabin/package.json', import.meta.url)));
const cabinPrefix = '/api/webui/providers/world:nether-cabin/panels/cabin/';
const stagePrefix = '/api/webui/providers/world:duo-stage/panels/stage/';

export async function startPreviewPair({ world, stageDir, setConsole, linked = 'auto', native, figureIds, onOpen, test = false }) {
  const moduleAt = name => import(pathToFileURL(path.join(stageDir,'dist',name+'.js')).href);
  const [{DuoStageWorld}, {DuoStageServer}, {discoverFigures, addStageFigures}] =
    await Promise.all(['world','stage-server','figures'].map(moduleAt));
  const providerWorld = new DuoStageWorld({cfg:{role:'host'}});
  const enabled = {stage:linked === 'auto', cabin:true};
  const opened = [];
  const extensionWebDir = path.join(stageDir,'web');
  const figures = () => {
    const items = discoverFigures({builtinWebDir:native});
    addStageFigures(items,extensionWebDir,native);
    return items;
  };
  const catalog = figures();
  const mini = !catalog.has('kitten') || !catalog.has('whale');
  const selected = figureIds ?? (mini ? ['duo-mochi','duo-tide'] : ['kitten','whale']);
  if (selected.length !== 2 || !selected.every(id => catalog.has(id))) {
    throw Error('请用 --figures=主位,副位 指定两个可用形象。可选 ' + [...catalog.keys()].join('、'));
  }
  const [host, guest] = selected;
  const scheme = id => ({ 'duo-mochi':'mint', 'duo-tide':'dusk', whale:'deepseek-cape' })[id] ?? 'original';
  const api = http.createServer(async (req,res) => {
    const reply = (code, body = {}) => {
      res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});
      res.end(JSON.stringify(body));
    };
    if (req.headers.host !== '127.0.0.1:' + api.address().port || req.headers.origin || req.headers['sec-fetch-site']) {
      return reply(403);
    }
    try {
      const ui = world.webUi();
      const url = req.url;
      if (req.method === 'GET' && url === '/api/worlds') {
        if (enabled.outage) return reply(503);
        return reply(200,{worlds:[
          ...(enabled.removed ? [] : [{id:world.id,status:enabled.cabin?'active':'inactive',label:ui.label,lamps:ui.lamps}]),
          ...(enabled.stage ? [{id:'duo-stage',status:'active'}] : []),
        ]});
      }
      if (req.method === 'GET' && url === '/api/extensions') {
        return reply(200,{extensions:enabled.removed?[]:[{kind:'world',name:manifest.name,worldId:world.id,metadata:manifest.cortico}]});
      }
      if (req.method === 'GET' && url === '/api/webui/manifest') {
        return reply(200,{providers:[{id:'world:'+world.id,links:ui.links}]});
      }
      const room = url.startsWith(cabinPrefix);
      if (!room && !url.startsWith(stagePrefix)) return reply(404);
      const method = url.slice((room ? cabinPrefix : stagePrefix).length);
      const panel = room ? ui : providerWorld.webUi();
      if (!room && !enabled.stage && method !== 'cabinVisitors') return reply(404);
      const reads = room ? ['status'] : ['cabinLink','cabinVisitors'];
      const writes = room ? ['enter','leave','councilID','councilClaim','chatReady','chatRun','chatClaim','chatCancel'] : ['visitCabin','returnCabin'];
      if (req.method === 'GET' ? (!reads.includes(method) || !panel.panels[0].getMethods.includes(method)) :
          (req.method !== 'POST' || !writes.includes(method) || req.headers['content-type'] !== 'application/json')) {
        return reply(404);
      }
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32768) return reply(413);
      }
      const result = await panel.invoke(room?'cabin':'stage',method,body ? JSON.parse(body).args : []);
      reply(200,{ok:true,result});
    } catch { reply(400,{ok:false}); }
  });
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  const port = api.address().port;
  if (linked) setConsole(port);
  let stage;
  async function stop() {
    stage?.server?.closeAllConnections();
    await stage?.stop();
    api.closeAllConnections();
    api.close();
  }
  try {
    stage = new DuoStageServer({
      port:0, extensionWebDir, builtinPetWebDir:native, bubbles:()=>true, figures, portalRecallHelper:false,
      initialHost:{
        connected:true, displayName:'青团', figure:host, scheme:scheme(host),
        skin:{figure:host,head:'none',...(test && {privateData:'not-for-the-cabin'})},
        consoleUrl:'http://127.0.0.1:'+port,
      },
      initialGuest:{connected:true,displayName:'紫团',figure:guest,scheme:scheme(guest)},
      twilightPollAlways:true, twilightPollMs:test ? 60000 : 3500,
      onOpenConsole(role,target) {
        opened.push([role,target]);
        if (onOpen && target === world.status().openUrl) return onOpen(target);
      },
    });
    await stage.start();
    providerWorld.server=stage;
    stage.updatePrefs({global:{twilight:test ? {awayHide:true,autoSense:true,leaveOnRecall:true} :
      {visible:true,openPage:true}}});
    return {stage,providerWorld,enabled,opened,world,stop};
  } catch (err) {
    await stop();
    throw err;
  }
}
