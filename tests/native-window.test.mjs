import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NativeWindow } from '../cortico-world-nether-cabin/dist/native-window.js';
import { PET, SELF } from '../cortico-world-nether-cabin/dist/cabin-link.js';

// Exercise the real panelAt request/response path without a listening socket,
// an Electron process or sleeps during slow startup and timeout scenarios.
function fixture(t, guest=false) {
  const origin='http://127.0.0.1:19001', cabin=guest ? null : 'http://127.0.0.1:19002/cabin';
  const prefix=origin+'/api/webui/providers/world:';
  const self={running:true,openUrl:cabin,desktopInstance:guest?'guest':'host'};
  const pet={url:'http://127.0.0.1:19003/pet',connected:true,inWindow:true,onDesktop:true,
    window:{phase:'running',pid:101}};
  const native=new NativeWindow(), calls=[], deadlines=new WeakMap();
  const env={native,origin,cabin,self,pet,calls,now:0,requests:0,
    hide:()=>native.hide(origin,cabin,guest?'guest':'host')};
  t.mock.method(Date,'now',()=>env.now);
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{ env.now+=ms; queueMicrotask(fn); });
  t.mock.method(AbortSignal,'timeout',ms=>{
    const signal=new AbortController().signal;
    deadlines.set(signal,ms);
    return signal;
  });
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    env.requests++;
    if (url===prefix+SELF+'status') return Response.json({result:self});
    if (url===prefix+PET+'state') {
      if (env.read?.()===503) return new Response(null,{status:503});
    } else {
      const action=url.slice((prefix+PET).length);
      calls.push(action);
      if (action==='hideWindow') pet.onDesktop=false;
      if (action==='closeWindow') {
        pet.connected=pet.inWindow=pet.onDesktop=false;
        pet.window={phase:'stopped',pid:null};
      }
      if (action==='openWindow' && !pet.inWindow) {
        pet.connected=pet.inWindow=pet.onDesktop=true;
        pet.window={phase:'running',pid:202};
      }
      const ms=env.after?.(action,deadlines.get(options.signal)) || 0;
      env.now+=ms;
      if (ms>deadlines.get(options.signal)) throw Error('late reply');
    }
    return Response.json({result:pet});
  });
  return env;
}

test('a delayed hide, slow close and cold start survive an intermittent state failure',async t=>{
  const e=fixture(t), {native,pet}=e;
  let ready=0, failures=0, closeBudget=0;
  e.after=(action,timeout)=>{
    if (action==='hideWindow') pet.onDesktop=true;
    if (action==='closeWindow') { closeBudget=timeout; return 1400; }
    if (action==='openWindow') {
      ready=e.now+2450;
      pet.connected=pet.inWindow=pet.onDesktop=false;
    }
  };
  e.read=()=>{
    if (!ready && e.calls.length===1 && e.now>=320) pet.onDesktop=false;
    if (!ready) return;
    if (!failures++) return 503;
    if (e.now>=ready) pet.connected=pet.inWindow=pet.onDesktop=true;
  };
  await e.hide();
  assert.ok(e.now>=320 && pet.inWindow && !pet.onDesktop);
  await Promise.all([native.restore(),native.restore()]);
  assert.ok(closeBudget>3000);
  assert.ok(pet.onDesktop && e.now>ready);
  assert.equal(native.original,null);
  assert.deepEqual(e.calls,['hideWindow','closeWindow','openWindow']);
});

test('a disconnected or browser-only page is not a successful hide',async t=>{
  const e=fixture(t);
  e.after=()=>{ e.pet.inWindow=false; e.pet.window.phase='stopped'; };
  await assert.rejects(e.hide(),/隐藏/);
  assert.ok(e.native.original);
  e.after=null;
  await e.native.restore();
  assert.deepEqual(e.calls,['hideWindow','openWindow']);
  assert.equal(e.native.original,null);
});

test('a transient visible report cannot complete restoration or cause repeated restarts',async t=>{
  const e=fixture(t);
  await e.hide();
  let reads=0;
  e.read=()=>{ if (e.calls.includes('openWindow')) e.pet.onDesktop=++reads===1; };
  await assert.rejects(e.native.restore(),/暂未恢复/);
  assert.ok(e.native.original);
  e.read=null;
  e.pet.onDesktop=true;
  await e.native.restore();
  assert.equal(e.native.original,null);
  assert.deepEqual(e.calls,['hideWindow','closeWindow','openWindow']);
});

test('the guest needs its own instance even without a cabin URL, including between close and open',async t=>{
  const e=fixture(t,true);
  await assert.rejects(e.native.hide(e.origin,null,'other'),/所属实例/);
  await assert.rejects(e.native.hide(e.origin,null),/所属实例/);
  assert.deepEqual(e.calls,[]);
  await e.hide();
  e.after=action=>{ if (action==='closeWindow') e.self.desktopInstance='replacement'; };
  await assert.rejects(e.native.restore(),/所属实例/);
  assert.deepEqual(e.calls,['hideWindow','closeWindow']);
  assert.ok(e.native.original);
  e.self.desktopInstance='guest';
  e.after=()=>{ throw Error('reply lost after launch'); };
  await e.native.restore();
  assert.deepEqual(e.calls,['hideWindow','closeWindow','openWindow']);
});

test('wrong console, changed pet URL and a replacement hidden child never receive closeWindow',async t=>{
  const e=fixture(t);
  await assert.rejects(e.native.hide('http://127.1:19001',e.cabin,'host'),/所属实例/);
  assert.equal(e.requests,0);
  await e.hide();
  const petUrl=e.pet.url;
  e.self.openUrl='http://127.0.0.1:19004/cabin';
  await assert.rejects(e.native.restore(),/所属实例/);
  e.self.openUrl=e.cabin;
  e.pet.url='http://127.0.0.1:19005/pet';
  await assert.rejects(e.native.restore(),/所属实例/);
  e.pet.url=petUrl;
  e.pet.window.pid=303;
  await assert.rejects(e.native.restore(),/所属实例/);
  assert.ok(e.native.original);
  e.pet.onDesktop=true;
  await e.native.restore();
  assert.deepEqual(e.calls,['hideWindow']);
  assert.equal(e.native.original,null);
});

test('an initially hidden window stays untouched, including legacy status shapes',async t=>{
  const e=fixture(t);
  delete e.self.desktopInstance;
  delete e.pet.window;
  delete e.pet.connected;
  e.pet.onDesktop=false;
  await e.native.hide(e.origin,e.cabin);
  await e.native.restore();
  assert.equal(e.native.original,null);
  assert.deepEqual(e.calls,[]);
  e.pet.onDesktop=true;
  await e.native.hide(e.origin,e.cabin);
  await e.native.restore();
  assert.deepEqual(e.calls,['hideWindow','closeWindow','openWindow']);
});
