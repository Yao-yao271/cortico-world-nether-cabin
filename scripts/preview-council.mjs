// Two isolated World instances exercise the same panel handoff and reply tool
// as the installed extension. Both event recipients here are deterministic fixtures.
import http from 'node:http';
import { once } from 'node:events';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { SELF, STAGE } from '../cortico-world-nether-cabin/dist/cabin-link.js';

const lines=[
  {place:'pine',style:'garden',priority:'wood',line:'想要个长满青草的屋顶，去松林扛木头吧？'},
  {place:'creek',style:'watch',priority:'stone',line:'我想去竹溪捡圆石！搭两座亮灯的小塔呢？'},
  {place:'creek',style:'garden',priority:'stone',line:'那就先去竹溪捡石头，草屋上给你留个烟囱。'},
];
async function localConsole(world,stagePort) {
  const prefix='/api/webui/providers/world:';
  const api=http.createServer(async (req,res)=>{
    const send=(status,value)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
    if (req.headers.host!=='127.0.0.1:'+api.address().port || req.headers.origin) return send(403,{});
    if (req.url==='/api/worlds') return send(200,{worlds:[{id:world.id,status:'active'}]});
    if (stagePort?.() && req.url===prefix+STAGE+'cabinLink') {
      return send(200,{result:{role:'guest',pairedPort:stagePort()}});
    }
    if (!req.url.startsWith(prefix+SELF)) return send(404,{});
    const method=req.url.slice((prefix+SELF).length);
    if (method!=='status' && (req.method!=='POST' ||
        !['councilID','councilClaim','councilInvite','councilCancel','councilReady',
          'chatReady','chatRun','chatClaim','chatCancel'].includes(method))) return send(404,{});
    try {
      let body='';
      for await (const chunk of req) {
        body+=chunk;
        if (body.length>1024) return send(413,{});
      }
      const result=await world.webUi().invoke('cabin',method,body ? JSON.parse(body).args:[]);
      send(200,{result});
    } catch { send(400,{}); }
  });
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  return api;
}

export async function startPreviewCouncil(world,{delay=1960,stagePort,respond}={}) {
  const guest=cabin.create({cfg:{port:0,enabled:true,councilRole:'guest'},demoCouncil:true});
  const timers=new Set(),events=[];
  const hostApi=(instance,role)=>({
    async pushEvent(event,options) {
      const cursor=events.push({event,role,options});
      const sequence=role==='guest'?1:event.text.includes('请敲定')?2:0;
      const reply=respond ? respond(role,sequence,event):event.text.includes('进门商量。')?[
        {activity:'mine',line:'去地下找找水晶怎么样？'},
        {activity:'board',line:'我想先和你下盘棋！'},
        {activity:'board',line:'好呀，让我看看你的新招。'},
      ][sequence]:lines[sequence];
      if (reply) {
        const timer=setTimeout(()=>{
          timers.delete(timer);
          void instance.tools()[0].handler({requestId:event.meta.requestId,...reply},{});
        },delay);
        timers.add(timer);
      }
      return {cursor,contextDelivery:'deliver'};
    },
  });
  const first=await localConsole(world);
  const second=await localConsole(guest,stagePort);
  const setConsole=port=>{
    world.opts.cfg.consolePort=guest.opts.cfg.guestConsolePort=port;
  };
  Object.assign(world.opts.cfg,{guestConsolePort:second.address().port,councilRole:'host'});
  world.opts.demoCouncil=true;
  guest.opts.cfg.consolePort=second.address().port;
  setConsole(first.address().port);
  async function stop() {
    for (const timer of timers) clearTimeout(timer);
    await guest.stop();
    await world.stop();
    for (const server of [first,second]) { server.closeAllConnections(); server.close(); }
  }
  try {
    await guest.start(hostApi(guest,'guest'));
    await world.start(hostApi(world,'host'));
    // Finish the standalone probe before a paired preview switches consoles.
    await world.refreshLink();
    return {guest,setConsole,events,stop};
  } catch (error) { await stop();throw error; }
}
