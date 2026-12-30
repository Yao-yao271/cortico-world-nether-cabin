import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { editCabin, readCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';

async function serve(context, reply) {
  const server = http.createServer((req,res) => {
    const result = reply(req.url,req.method);
    req.resume();
    res.writeHead(result ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(result ?? {}));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => { server.closeAllConnections(); server.close(); });
  return server.address().port;
}

async function desktop(context, options = {}) {
  const env = {
    stage:'inactive', role:'host', calls:[], ready:true, skin:null,
    visible:true, inWindow:true, launches:0, nativeUrl:'http://127.0.0.1:19280/',
    ...options,
  };
  const cfg = { enabled:true, port:0 };
  const invoke = (method, ...args) => world.webUi().invoke('cabin',method,args);
  const world = cabin.create({
    cfg, openBrowser(url) { env.opened = new URL(url).pathname; return !env.failOpen; },
    launchDesktop(url) {
      env.launches++;
      const target = new URL(url);
      assert.equal(target.pathname,'/desktop');
      const id = target.searchParams.get('window');
      assert.ok(id);
      const child = env.child = new EventEmitter();
      child.kill = () => { child.exitCode = 0; child.emit('exit'); };
      if (env.ready) setImmediate(() => void world.desktopAction('ready',id));
      return child;
    },
  });
  cfg.consolePort = await serve(context, (url, method) => {
    if (url === '/api/worlds') return {
      worlds: [{ id:'nether-cabin',status:'active' }, { id:'desktop-pet',status:'active' },
        ...(env.stage ? [{ id:'duo-stage', status:env.stage }] : [])],
    };
    if (url === '/api/figures') return [{id:'kitten',base:'/web/kitten/',entry:'figure.js'}];
    if (url.endsWith('/cabin/status')) return env.wrong ? {...world.status(),port:1234,openUrl:'http://127.0.0.1:1234/cabin'} : world.status();
    if (url.endsWith('/stage/cabinLink')) return env.legacy ? null : {
      version:1,available:true,role:env.role,stowed:env.stowed,pairedPort:env.pairedPort,
    };
    if (url.endsWith('/stage/cabinVisitors')) return env.party || null;
    if (!url.includes('/panels/pet/')) return null;
    const action = url.split('/').pop();
    if (method === 'POST') env.calls.push(action);
    if (action === 'hideWindow') env.visible = false;
    if (action === 'closeWindow') env.inWindow = false;
    if (action === 'openWindow' && !env.inWindow) env.inWindow = env.visible = true;
    return {onDesktop:env.visible,inWindow:env.inWindow,url:env.nativeUrl,skin:env.skin};
  });
  await world.start();
  await world.refreshLink();
  context.after(() => world.stop());
  return { world, env, invoke };
}

function api(world, route, body, visit) {
  return fetch(new URL('/api/' + route, world.status().openUrl), {
    headers: {authorization:'Bearer ' + world.server.authToken, 'content-type':'application/json',
      ...(visit != null && { 'x-cabin-visit': String(visit) })},
    ...(body !== undefined && { method:'POST',body:JSON.stringify(body) }),
  });
}

test('native host waits for readiness, stows, recalls, visits and restores exactly its own visible pet', async context => {
  const { world, env, invoke } = await desktop(context);
  assert.equal((await invoke('openDesktop')).desktopOpen,true);
  const id = world.desktop.windowId;
  assert.deepEqual(env.calls,['hideWindow']);
  await invoke('openDesktop');
  assert.equal(env.launches,1);
  await assert.rejects(world.desktopAction('stow','old-window'),/当前桌面/);
  assert.equal((await world.desktopAction('stow',id)).stowed,true);
  await assert.rejects(world.desktopAction('enter',id),/先唤回/);
  assert.equal((await invoke('recall')).stowed,false);
  assert.equal((await world.desktopAction('enter',id)).active,true);
  assert.equal(env.opened,'/cabin');
  await assert.rejects(world.desktopAction('stow',id),/不能收容/);
  await invoke('leave');
  env.failOpen=true;
  await assert.rejects(world.desktopAction('enter',id),/未能打开/);
  assert.equal(world.status().active,false);
  await invoke('closeDesktop');
  assert.ok(env.visible);
  assert.deepEqual(env.calls,['hideWindow','closeWindow','openWindow']);
  await assert.rejects(world.desktopAction('stow',id),/当前桌面/);
  await world.stop();
  assert.equal(env.calls.length,3);
});

test('closing a starting window cancels promptly and a previously hidden original stays hidden', async context => {
  const { world, env, invoke } = await desktop(context, { ready:false, visible:false });
  const opening = assert.rejects(invoke('openDesktop'),/未就绪|取消/);
  for (let i=0; i<50 && !env.child; i++) await delay(10);
  assert.ok(env.child);
  await invoke('closeDesktop');
  await opening;
  env.ready = true;
  await invoke('openDesktop');
  env.child.kill();
  await world.desktop.queue;
  assert.equal(world.status().desktopOpen,false);
  assert.equal(env.visible,false);
  assert.deepEqual(env.calls,[]);
});

test('host crash restores a visible original and an active stage takes ownership even during stow', async context => {
  const { world, env, invoke } = await desktop(context, { stage:null });
  await invoke('openDesktop');
  env.child.kill();
  await world.desktop.queue;
  assert.ok(env.visible);
  assert.equal(world.status().pendingRestore,false);
  await invoke('openDesktop');
  await world.desktopAction('stow',world.desktop.windowId);
  env.stage = 'active';
  assert.equal((await invoke('refresh')).stowOwner,'twilight');
  await world.desktop.queue;
  assert.ok(env.visible);
  assert.equal(world.status().stowed,false);
  assert.equal(world.status().desktopOpen,false);
  await assert.rejects(invoke('openDesktop'),/双宠舞台/);
  assert.deepEqual(env.calls,['hideWindow','closeWindow','openWindow','hideWindow','closeWindow','openWindow']);
});

test('wrong instance, starting stage, legacy stage, guest and hibernation never grant a second stow', async context => {
  const { world, env, invoke } = await desktop(context, { wrong:true });
  assert.equal((await invoke('refresh')).stowOwner,null);
  await assert.rejects(invoke('openDesktop'));
  env.wrong=false;
  for (const [stage, role, legacy, mode] of [
    ['starting','host',false,'waiting'], ['active','host',true,'twilight'],
    ['active','guest',false,'guest'], ['active','host',false,'linked'],
  ]) {
    Object.assign(env,{stage,role,legacy,stowed:true});
    assert.equal((await invoke('refresh')).mode,mode);
    await assert.rejects(world.desktopAction('stow'));
    await assert.rejects(invoke('openDesktop'));
  }
  await assert.rejects(invoke('open',{launch:false}),/暮色传送门/);
  assert.equal(world.status().active,false);
  assert.equal(env.launches,0);
  assert.deepEqual(env.calls,[]);
});

test('a recycled port cannot receive another window restore, panel retry works after verification', async context => {
  const { world, env, invoke } = await desktop(context);
  await invoke('openDesktop');
  env.wrong = true;
  await assert.rejects(invoke('closeDesktop'),/所属实例/);
  assert.equal(world.status().pendingRestore,true);
  assert.deepEqual(env.calls,['hideWindow']);
  env.wrong = false;
  assert.equal((await invoke('closeDesktop')).pendingRestore,false);
  assert.ok(env.visible);
});

test('a secondary instance supplies only a figure, never a window or a duplicate of this instance', async context => {
  const { world, env } = await desktop(context, { skin:{figure:'kitten'} });
  const cfg = world.opts.cfg;
  env.nativeUrl = 'http://127.0.0.1:' + cfg.consolePort + '/';
  const reads = [];
  const partner = await serve(context,(path,method) => {
    reads.push(method);
    if (path.endsWith('/pet/state')) return {url:'http://127.0.0.1:' + partner + '/',skin:{figure:'whale'}};
    if (path === '/api/figures') return [{id:'whale',base:'/web/whale/',entry:'figure.js'}];
  });
  const meta = async () => (await api(world,'cabin-meta')).json();
  cfg.guestConsolePort=cfg.consolePort;
  assert.equal((await meta()).defaultDuo,false);
  cfg.guestConsolePort=partner;
  const pair = await meta();
  assert.ok(pair.defaultDuo);
  assert.equal(pair.pets.guest.art.base,'http://127.0.0.1:' + partner + '/web/whale/');
  assert.equal(pair.pets.host.art.base,env.nativeUrl + 'web/kitten/');
  assert.deepEqual(reads,['GET','GET']);
  assert.deepEqual(env.calls,[]);
});

test('visitor receipts must match the transmitting stage and a paired guest can host both pets', async context => {
  const { world, env, invoke } = await desktop(context,{stage:'active'});
  const party = {version:1,visitNonce:'latest',roles:['host','guest'],port:18541,host:{name:'阿甲'},guest:{name:'阿乙'}};
  env.party = party;
  const request = {source:'duo-stage',version:1,visitNonce:'old'};
  assert.equal((await invoke('enter', request)).ok,false);
  assert.equal(world.status().active,false);
  Object.assign(env,{party:null,role:'guest',pairedPort:18540});
  await invoke('refresh');
  Object.assign(request, {party,visitNonce:party.visitNonce});
  assert.equal((await invoke('enter', request)).ok,false);
  env.pairedPort = party.port;
  assert.equal((await invoke('enter', request)).visitors,2);
  assert.equal((await (await api(world,'cabin-meta')).json()).pets.guest.name,'阿乙');
  await invoke('leave',request);
  assert.equal(world.status().active,false);
});

test('a cabin on a port refused by fetch falls back to a usable preview port', async context => {
  for (const port of [4190,6679]) {
    const world = cabin.create({cfg:{enabled:true,port}});
    context.after(() => world.stop());
    await world.start();
    assert.notEqual(world.status().port,port);
    const response = await fetch(world.status().openUrl);
    await response.body.cancel();
    assert.equal(response.status,200);
  }
});

test('second tab supersedes the first, saves on unload and rejects stale layout writes and exits', async context => {
  const world = cabin.create({cfg:{enabled:true,port:10080}});
  context.after(() => world.stop());
  await world.start();
  assert.notEqual(world.status().port,10080);
  const open = async () => (await (await api(world,'cabin/enter',{})).json()).visit;
  const before = await open(), next = await open();
  assert.ok(next > before);
  const body = {op:'saveLayout',prefs:{sky:'rain',dim:true},layout:{cols:10,blocks:[{type:'oak',col:2,row:0,layer:'fg'}]}};
  for (const route of ['cabin-state','cabin/leave']) assert.equal((await api(world,route,body,before)).status,409);
  assert.equal(world.status().active,true);
  assert.equal(world.status().blocks,0);
  assert.equal((await api(world,'cabin/leave',body,next)).status,200);
  assert.equal(world.status().blocks,1);
  assert.equal(world.status().active,false);
  assert.equal(world.server.cabin.prefs.sky,'rain');
  assert.equal(world.server.cabin.prefs.dim,true);
  assert.throws(() => editCabin(readCabin(null),{op:'updatePrefs',sky:'storm'}));
  assert.throws(() => editCabin(readCabin(null),{op:'updatePrefs',dim:'false'}));
});
