import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {resolveDuoStageDir} from '../scripts/duo-stage.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {startPreviewPair} from '../scripts/preview-pair.mjs';

function fakeWindow() {
  return Object.assign(new EventEmitter(),{
    focused:0,hidden:0,
    async focusCabin() { this.focused++; return true; },
    async minimizeCabin() { this.hidden++; return true; },
    kill() { this.killed=true; this.exitCode=0; this.emit('exit',0); },
  });
}

async function setup(t,extra={}) {
  const launches=[],windows=[],fallback=[];
  const world=cabin.create({
    cfg:{port:0,enabled:true},
    openBrowser(){fallback.push('browser');return false;},
    launchWindow(){fallback.push('window');return null;},
    async launchFullscreen(url) {
      launches.push(url);
      await wait(10);
      const child=fakeWindow();
      windows.push(child);
      return child;
    },
    ...extra,
  });
  await world.start();
  t.after(async()=>{await world.stop();assert.deepEqual(fallback,[]);});
  const origin=world.server ? new URL(world.status().openUrl).origin : null;
  const open=()=>world.webUi().invoke('cabin','open',[{fullscreen:true}]);
  const call=(name,token,visit=world.server.visit,method='POST')=>fetch(origin+'/api/cabin/'+name,{
    method,headers:{'x-cabin-token':token,'x-cabin-visit':String(visit)},
  });
  async function attach() {
    const res=await fetch(origin+'/cabin-fullscreen');
    assert.equal(res.status,200);
    assert.ok(res.headers.get('content-security-policy').endsWith("frame-ancestors 'none'"));
    const html=await res.text();
    assert.ok(html.includes('data-view="fullscreen" data-cabin-visit="'+world.server.visit+'"'));
    const key=html.match(/name="cabin-token" content="([^"]+)"/)?.[1];
    assert.ok(key && key!==world.server.authToken);
    assert.equal((await call('enter',key)).status,200);
    return key;
  }
  return {world,launches,windows,open,origin,call,attach};
}

test('fullscreen uses one owner and one visit, old tabs cannot replace, minimize or save over it',async t=>{
  const {world,windows,open,origin,launches,call,attach}=await setup(t);
  assert.equal((await fetch(origin+'/cabin-fullscreen')).status,403);
  const stale=await fetch(origin+'/cabin-fullscreen',{headers:{'sec-fetch-dest':'document'}});
  assert.equal(stale.status,403);
  assert.match(stale.headers.get('content-type'),/^text\/html/);
  const html=await stale.text();
  assert.match(html,/这扇门已关闭/);
  assert.doesNotMatch(html,/cabin-token|cabin-visit/);
  assert.equal((await world.open({fullscreen:true,launch:false})).opened,false);
  assert.equal(launches.length,0);
  const result=await Promise.all([open(),open()]);
  assert.ok(result.every(r=>r.opened&&r.view==='fullscreen'));
  assert.deepEqual(launches,[origin+'/cabin-fullscreen']);
  const [child]=windows;
  const visit=world.server.visit;
  const key=await attach();
  assert.equal((await fetch(launches[0])).status,403);
  assert.equal((await call('enter',key)).status,409);
  assert.equal((await call('minimize',key,visit-1)).status,409);
  for (const method of ['enter','leave','minimize','council']) {
    assert.equal((await call(method,world.server.authToken)).status,409);
  }
  assert.equal((await fetch(origin+'/api/cabin-state',{
    method:'POST',headers:{'x-cabin-token':world.server.authToken,'x-cabin-visit':String(visit)},
    body:'{"op":"saveLayout"}',
  })).status,409);
  assert.equal(child.hidden,0);
  assert.ok((await (await call('minimize',key)).json()).minimized);
  assert.equal(child.hidden,1);
  const same=await open();
  assert.ok(same.reused && same.focused);
  assert.equal(child.focused,1);
  assert.equal(world.server.visit,visit);
  assert.equal((await world.open({window:false})).opened,false);
  const recall=world.webUi().invoke('cabin','leave',[]);
  const state=await (await call('visit',key,visit,'GET')).json();
  assert.ok(state.closing);
  assert.ok(world.status().active);
  assert.equal((await call('leave',key)).status,200);
  assert.equal((await recall).fullscreenOpen,false);
  await open();
  assert.equal((await call('leave',key)).status,401);
  await wait(380);
  assert.ok(child.killed && world.status().active && !windows[1].killed);
});

test('stowed guests, existing pages and a failed launch cannot create a second copy',async t=>{
  const {world,launches,open,call}=await setup(t);
  world.desktop.stowed=true;
  await assert.rejects(open(),/唤回/);
  world.desktop.stowed=false;
  await world.enter();
  assert.equal((await call('enter',world.server.authToken)).status,200);
  await assert.rejects(open(),/原窗口/);
  assert.ok(world.status().active);
  assert.equal(launches.length,0);
  world.leave();
  world.fullscreen.launch=()=>null;
  await assert.rejects(open(),/启动失败/);
  assert.equal(world.status().fullscreenOpen,false);
  assert.equal(world.status().active,false);
  const guest=await setup(t,{cfg:{enabled:true,port:0,councilRole:'guest'}});
  assert.equal((await guest.open()).ok,false);
  assert.equal(guest.world.status().fullscreenAvailable,false);
  assert.equal(guest.launches.length,0);
});

test('a late launch and a crashed child cannot end a different trip',async t=>{
  let finish;
  const {world,open}=await setup(t,{launchFullscreen:()=>new Promise(resolve=>{finish=resolve;})});
  const old=fakeWindow();
  const opening=open();
  for(let i=0;i<60&&!finish;i++) await wait(10);
  assert.ok(finish);
  world.leave();
  await world.enter();
  finish(old);
  assert.equal((await opening).opened,false);
  assert.ok(old.killed && world.status().active);
  const next=fakeWindow();
  world.fullscreen.launch=()=>next;
  await open();
  next.kill();
  await wait(630);
  assert.equal(world.status().active,false);
  assert.equal(world.status().fullscreenOpen,false);
});

const stageDir=resolveDuoStageDir({requireRoom:true});
test('opt-in direct stage launch keeps the receipt and honors a right-click recall while minimized',
  {skip:!stageDir&&'Set DUO_STAGE_DIR to the in-window stage'},async t=>{
    const {world,launches,windows,call,attach}=await setup(t);
    assert.equal(cabin.defaults().fullscreenOnVisit,false);
    world.opts.cfg.fullscreenOnVisit=true;
    const pair=await startPreviewPair({world,stageDir,setConsole:p=>{world.opts.cfg.consolePort=p;},linked:'auto',test:true});
    const {stage}=pair;
    stage.controller={readyState:1,send(){}};
    t.after(async()=>{stage.controller=null;await pair.stop();});
    await world.refreshLink();
    const trip=await stage.visitTwilightWorld({worldId:world.id,role:'both',via:'door'});
    assert.ok(trip.ok);
    for(let i=0;i<50&&!windows[0];i++) await wait(15);
    assert.equal(launches.length,1);
    const key=await attach();
    assert.equal(world.status().visitors,2);
    assert.ok((await (await call('minimize',key)).json()).minimized);
    await world.webUi().invoke('cabin','leave',[{visitNonce:'obsolete'}]);
    assert.equal(world.fullscreen.session.closing,false);
    const recall=stage.recallTwilightRole({role:'host'},trip.visitNonce);
    for(let i=0;i<50&&!world.fullscreen.session?.closing;i++) await wait(15);
    assert.ok(world.fullscreen.session?.closing);
    assert.equal((await call('leave',key)).status,200);
    assert.ok((await recall).ok);
    await wait(400);
    assert.ok(windows[0].killed);
    assert.equal(stage.twilightVisits.size,0);
    assert.equal(world.status().active,false);
    assert.deepEqual(pair.opened,[]);
  });
