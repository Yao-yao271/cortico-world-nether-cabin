import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import http from 'node:http';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { PET, SELF, STAGE } from '../cortico-world-nether-cabin/dist/cabin-link.js';

async function serve(servers, route) {
  const server = http.createServer(async (req, res) => {
    if (req.headers.host !== '127.0.0.1:'+server.address().port || req.headers.origin) return res.writeHead(403).end();
    res.setHeader('content-type', 'application/json');
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const data = await route(req.url, req.method, body ? JSON.parse(body).args : []);
      if (data === undefined) res.statusCode = 404;
      res.end(JSON.stringify(data ?? {}));
    } catch { res.writeHead(400).end('{}'); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  servers.push(server);
  return server.address().port;
}

async function instance(servers, figure) {
  const cfg = {enabled:true, port:0, defaultDuo:true, councilRole:'off'};
  const pet = {visible:true, inWindow:true, calls:[], launches:0, stage:'inactive'};
  const port = await serve(servers, url => url === '/api/figures'
    ? [{id:figure, base:'/web/'+figure+'/', entry:'figure.js'}] : undefined);
  const world = cabin.create({
    cfg,
    launchDesktop(url) {
      const id = new URL(url).searchParams.get('window');
      const child = pet.child = new EventEmitter();
      pet.launches++;
      child.kill = () => { child.exitCode = 0; child.emit('exit',0); };
      setImmediate(() => {
        if (world.desktop.windowId === id) void world.desktopAction('ready',id);
      });
      return child;
    },
    openBrowser: () => false, launchWindow: () => null, launchFullscreen: () => null,
  });
  const invoke = (method, ...args) => world.webUi().invoke('cabin', method, args);
  const prefix = '/api/webui/providers/world:';
  cfg.consolePort = await serve(servers, async (url, method, args) => {
    if (url === '/api/worlds') return {worlds:[
      {id:world.id, status:'active'}, {id:'desktop-pet', status:'active'}, {id:'duo-stage', status:pet.stage},
    ]};
    if (url === prefix+SELF+'returnDesktop' && method === 'POST') pet.lastReturn = args;
    if (url.startsWith(prefix+SELF)) {
      const action = url.slice((prefix+SELF).length);
      const result = await invoke(action,...args);
      if (action === 'status' && pet.offline) return;
      if (action === 'status' && pet.gone) return {result:{...result,desktopOpen:false,desktopOffer:null}};
      return {result};
    }
    if (url === prefix+STAGE+'cabinLink') return {version:1, role:'host', available:true, desktop:true, stageRoom:1};
    if (!url.startsWith(prefix+PET)) return;
    const action = url.slice((prefix+PET).length);
    if (method === 'POST') {
      pet.calls.push(action);
      if (action === 'hideWindow') pet.visible = false;
      if (action === 'closeWindow') pet.inWindow = false;
      if (action === 'openWindow' && !pet.inWindow) pet.inWindow = pet.visible = true;
    }
    return {onDesktop:pet.visible, inWindow:pet.inWindow, url:'http://127.0.0.1:'+port+'/', skin:{figure}};
  });
  return {world, cfg, pet, invoke};
}

async function pair(t) {
  const servers = [];
  const a = await instance(servers, 'kitten');
  const b = await instance(servers, 'whale');
  b.cfg.guestConsolePort = a.cfg.consolePort;
  t.after(async () => {
    try { for (const {world} of [b,a]) if (world.running) await world.stop(); }
    finally { for (const server of servers) { server.closeAllConnections(); server.close(); } }
  });
  await Promise.all([a.world.start(), b.world.start()]);
  await Promise.all([a.world.refreshLink(), b.world.refreshLink()]);
  return [a,b];
}

const roundTrip = ['hideWindow','closeWindow','openWindow'];

test('a council guest with no room can lend its own window without starting a model turn', async t => {
  const [a,b] = await pair(t);
  await a.world.stop();
  a.cfg.councilRole = 'guest';
  a.cfg.guestConsolePort = b.cfg.consolePort;
  await a.world.start();
  assert.equal(a.world.status().openUrl,null);
  await b.invoke('openDesktop');
  assert.ok(a.world.status().desktopBorrowed);
  await a.world.checkDesktop();
  assert.equal(a.pet.visible,false);
  await b.invoke('closeDesktop');
  assert.deepEqual(a.pet.calls,roundTrip);
  assert.equal(a.world.council.turn.pending,null);
});

test('an unconfirmed desktop invitation cannot hide a pet and a failed host rolls back the guest', async t => {
  const [a,b] = await pair(t);
  const rejected = await a.invoke('lendDesktop',{
    id:b.world.status().desktopInstance, target:a.world.status().desktopInstance, from:b.cfg.consolePort,
  });
  assert.equal(rejected.ok,false);
  assert.deepEqual(a.pet.calls,[]);
  b.pet.inWindow = false;
  await assert.rejects(b.invoke('openDesktop'));
  assert.equal(a.world.status().desktopBorrowed,null);
  assert.deepEqual(a.pet.calls,roundTrip);
  assert.deepEqual(b.pet.calls,[]);
  assert.equal(b.world.status().desktopOpen,false);
});

test('only a connected standalone app or fullscreen room borrows the pair, never a preview tab', async t => {
  const [a,b] = await pair(t);
  const world = b.world;
  const child = () => Object.assign(new EventEmitter(), {kill() {this.killed = true;}});
  world.opts.launchWindow = world.fullscreen.launch = child;
  const send = path => fetch(new URL('/api/cabin/'+path,world.server.openUrl()), {
    method:'POST', headers:{
      'x-cabin-token':world.fullscreen.session?.authToken ?? world.server.authToken,
      'x-cabin-visit':String(world.server.visit),
    },
  });
  for (const view of [{window:false,launch:false}, {window:true}, {fullscreen:true}]) {
    await b.invoke('open',view);
    assert.ok(a.pet.visible && b.pet.visible);
    assert.equal((await send('enter')).status,200);
    const owns = view.launch !== false;
    assert.equal(world.status().desktopRoom,owns);
    assert.equal(a.pet.visible,!owns);
    assert.equal(b.pet.visible,!owns);
    if (owns) {
      assert.equal(world.status().visitors,2);
      assert.equal((await send('enter')).status,409);
      await a.world.checkDesktop();
      await world.checkDesktop();
      assert.ok(a.world.status().desktopBorrowed);
      await assert.rejects(b.invoke('openDesktop'));
    }
    assert.equal((await send('leave')).status,200);
    await world.desktop.queue;
    assert.ok(a.pet.visible && b.pet.visible);
    assert.equal(world.status().pendingRestore,false);
  }
  for (const {pet} of [a,b]) assert.deepEqual(pet.calls,[...roundTrip,...roundTrip]);
});

test('an active stage inherits ownership until its desktop and stow have ended', async t => {
  const [a,b] = await pair(t);
  await b.invoke('openDesktop');
  a.pet.stage = 'active';
  await a.world.checkDesktop();
  await b.world.checkDesktop();
  assert.equal(a.world.status().desktopBorrowed,null);
  assert.equal(b.world.status().desktopOpen,false);
  assert.equal(a.pet.visible,false);
  assert.equal(a.world.status().pendingRestore,true);
  assert.equal(b.pet.visible,true);
  a.pet.stage = 'inactive';
  await a.world.checkDesktop();
  assert.ok(a.pet.visible && !a.world.status().pendingRestore);
});

test('one desktop borrows both visible pets, stow retains them, and solo returns only the partner', async t => {
  const [a,b] = await pair(t);
  await b.invoke('openDesktop');
  const id = b.world.desktop.windowId;
  const loan = a.world.status().desktopBorrowed;
  assert.ok(loan);
  const meta = await fetch(new URL('/api/cabin-meta',b.world.status().openUrl), {
    headers:{'x-cabin-token':b.world.server.authToken},
  }).then(response => response.json());
  assert.ok(meta.defaultDuo);
  assert.deepEqual([meta.pets.host.art?.skin.figure,meta.pets.guest.art?.skin.figure],['whale','kitten']);
  assert.deepEqual(a.pet.calls,['hideWindow']);
  assert.deepEqual(b.pet.calls,['hideWindow']);
  assert.ok((await b.world.desktopAction('stow',id)).stowed);
  assert.deepEqual([a.pet.visible,b.pet.visible],[false,false]);
  await b.invoke('recall');
  assert.equal(a.world.status().desktopBorrowed,loan);
  assert.deepEqual([a.pet.visible,b.pet.visible],[false,false]);
  await b.world.desktopAction('solo',id);
  await b.world.desktop.queue;
  assert.equal(a.world.status().desktopBorrowed,null);
  assert.deepEqual([a.pet.visible,b.pet.visible],[true,false]);
  await b.world.desktopAction('duo',id);
  await b.world.desktop.queue;
  const next = a.world.status().desktopBorrowed;
  assert.ok(next && next !== loan);
  // A delayed release from the first outing cannot dismiss the second.
  await a.invoke('returnDesktop',...a.pet.lastReturn).catch(() => {});
  assert.equal(a.world.status().desktopBorrowed,next);
  assert.deepEqual([a.pet.visible,b.pet.visible],[false,false]);
  await b.invoke('closeDesktop');
  assert.equal(a.world.status().desktopBorrowed,null);
  assert.deepEqual(a.pet.calls,[...roundTrip,...roundTrip]);
  assert.deepEqual(b.pet.calls,roundTrip);
  assert.ok(a.pet.visible && b.pet.visible);
});

test('a borrowed pet cannot open another desktop, and reentry never repeats a hide', {timeout:8000}, async t => {
  const [a,b] = await pair(t);
  const results = await Promise.allSettled([b.invoke('openDesktop'), b.invoke('openDesktop')]);
  assert.ok(results.some(r => r.status === 'fulfilled'), results.map(r => r.reason?.message).join(' / '));
  await assert.rejects(a.invoke('openDesktop'));
  assert.equal(b.pet.launches,1);
  assert.equal(a.pet.launches,0);
  assert.deepEqual(a.pet.calls,['hideWindow']);
  assert.deepEqual(b.pet.calls,['hideWindow']);
  await b.invoke('closeDesktop');
  assert.ok(a.pet.visible && b.pet.visible);
});

test('concurrent doors settle without double ownership or stale hides', {timeout:8000}, async t => {
  const [a,b] = await pair(t);
  const results = await Promise.allSettled([a.invoke('openDesktop'), b.invoke('openDesktop')]);
  assert.ok(results.some(r => r.status === 'fulfilled'), results.map(r => r.reason?.message).join(' / '));
  assert.ok(a.world.desktop.open || b.world.desktop.open);
  assert.ok(!(a.world.desktop.open && a.world.status().desktopBorrowed));
  await Promise.all([a,b].filter(x => x.world.desktop.open).map(x => x.invoke('closeDesktop')));
  for (const {pet,world} of [a,b]) {
    assert.equal(world.status().desktopBorrowed,null);
    assert.ok(pet.visible);
    assert.deepEqual(pet.calls,pet.calls.length ? roundTrip : []);
  }
});

test('an originally hidden partner stays hidden on both normal close and host shutdown', async t => {
  const [a,b] = await pair(t);
  a.pet.visible = false;
  await b.invoke('openDesktop');
  await b.invoke('closeDesktop');
  await b.invoke('openDesktop');
  await b.world.stop();
  assert.equal(a.pet.visible,false);
  assert.deepEqual(a.pet.calls,[]);
  assert.deepEqual(b.pet.calls,[...roundTrip,...roundTrip]);
});

test('an active partner stage keeps its own pet', async t => {
  const [a,b] = await pair(t);
  a.pet.stage = 'active';
  await a.world.refreshLink();
  // Refusing the request or opening only the owner's door are both safe.
  const opened = await b.invoke('openDesktop').catch(() => null);
  assert.equal(a.world.status().desktopBorrowed,null);
  if (opened?.desktopOpen) await b.invoke('closeDesktop');
  else assert.equal(b.world.desktop.open,false);
  assert.deepEqual(a.pet.calls,[]);
  assert.ok(a.pet.visible && b.pet.visible);
});

test('a crashed door and a stopped owner each restore both pets exactly once', async t => {
  const [a,b] = await pair(t);
  await b.invoke('openDesktop');
  b.pet.child.kill();
  await b.world.desktop.queue;
  for (const {pet} of [a,b]) assert.deepEqual(pet.calls,roundTrip);
  await b.invoke('openDesktop');
  await b.world.stop();
  for (const {pet} of [a,b]) {
    assert.ok(pet.visible);
    assert.deepEqual(pet.calls,[...roundTrip,...roundTrip]);
  }
});

test('a brief outage keeps the loan, but a vanished owner releases the partner without a return message', async t => {
  const [a,b] = await pair(t);
  await b.invoke('openDesktop');
  const loan = a.world.status().desktopBorrowed;
  assert.ok(loan);
  b.pet.offline = true;
  await a.world.checkDesktop();
  assert.equal(a.world.status().desktopBorrowed,loan);
  assert.equal(a.pet.visible,false);
  b.pet.offline = false;
  b.pet.gone = true;
  await a.world.checkDesktop();
  assert.equal(a.world.status().desktopBorrowed,null);
  assert.ok(a.pet.visible);
  assert.deepEqual(a.pet.calls,roundTrip);
  assert.equal(a.pet.lastReturn,undefined);
  b.pet.gone = false;
  await b.world.checkDesktop();
  assert.ok(b.pet.visible);
  assert.equal(b.world.desktop.open,false);
});
