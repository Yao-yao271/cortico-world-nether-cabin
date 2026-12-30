import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { windowPlan, launchCabinWindow } from '../cortico-world-nether-cabin/dist/cabin-window.js';

const local = 'http://127.0.0.1:18426/cabin';
function child() {
  const proc = new EventEmitter();
  proc.kill = () => {
    proc.killed = true;
    proc.exitCode = 0;
    proc.emit('exit',0);
  };
  return proc;
}

async function setup(t,options) {
  const world = cabin.create({cfg:{port:0, enabled:true}, ...options});
  t.after(() => world.stop());
  await world.start();
  const invoke = (method, ...args) => world.webUi().invoke('cabin',method,args);
  return {world,invoke};
}

test('app windows accept only canonical cabin and porch addresses', async () => {
  for (const bad of ['https://127.0.0.1:18426/cabin', 'http://127.1:18426/cabin',
    'http://127.0.0.1:18426@elsewhere/cabin', 'http://127.0.0.1/cabin',
    local+'?view=remote',local+'#',local+'/../cabin',local+' --x',local+'/']) {
    assert.equal(windowPlan(bad),null);
    let attempted = false;
    await launchCabinWindow(bad,() => {attempted=true;});
    assert.equal(attempted,false);
  }
});

test('Edge receives one isolated temporary profile and no shell', {skip:!windowPlan(local)}, async () => {
  const profiles = [];
  for (const url of [local,local.replace('cabin','desktop')]) {
    const proc = child();
    let launch;
    const opened = await launchCabinWindow(url,(command,args,opts) => {
      launch = {command,args,opts};
      if (url!==local) queueMicrotask(() => proc.kill());
      return proc;
    });
    assert.equal(opened,url===local ? proc : null);
    assert.equal(path.basename(launch.command),'msedge.exe');
    assert.equal(launch.opts.shell,false);
    assert.deepEqual(launch.args.filter(s=>s.startsWith('--app=')),['--app='+url]);
    const dirs = launch.args.filter(s=>s.startsWith('--user-data-dir='));
    assert.equal(dirs.length,1);
    const profile = dirs[0].slice('--user-data-dir='.length);
    assert.equal(path.dirname(profile),path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('nether-cabin-window-'));
    if (opened) {
      assert.ok(fs.existsSync(profile));
      proc.kill();
    }
    profiles.push(profile);
    for (let i=0; i<40 && fs.existsSync(profile); i++) await delay(50);
    assert.ok(!fs.existsSync(profile));
  }
  assert.notEqual(...profiles);
});

test('an early Edge app handoff keeps its isolated profile until the identified successor exits', {skip:!windowPlan(local)}, async () => {
  const starter=child(),successor=child();
  starter.pid=127;
  let tracked;
  const launched=await launchCabinWindow(local,()=>{
    queueMicrotask(()=>{starter.exitCode=0;starter.emit('exit',0);});
    return starter;
  },false,async details=>{tracked=details;return successor;});
  assert.equal(launched,successor);
  assert.equal(tracked.pid,127);
  assert.equal(tracked.url,local);
  assert.ok(tracked.from<=tracked.to);
  assert.equal(path.dirname(tracked.profile),path.resolve(os.tmpdir()));
  assert.ok(fs.existsSync(tracked.profile));
  successor.kill();
  for(let i=0;i<40 && fs.existsSync(tracked.profile);i++)await delay(50);
  assert.ok(!fs.existsSync(tracked.profile));
});

test('panel launch is single-flight, keeps explicit browser access and ends a crashed visit', async t => {
  const calls = [], app = child();
  const {world, invoke} = await setup(t,{
    async launchWindow(url) { calls.push(['window',url]); await delay(10); return app; },
    openBrowser(url) { calls.push(['browser',url]); return true; },
  });
  const [first,second] = await Promise.all([invoke('open',{window:true}), invoke('open')]);
  assert.equal(first.view,'window');
  assert.equal(second.opened,true);
  assert.equal((await invoke('open')).view,'existing');
  assert.equal((await invoke('open',{launch:false})).opened,false);
  assert.deepEqual(calls,[['window',world.status().openUrl]]);
  app.kill();
  await delay(600);
  assert.equal(world.status().active,false);
  assert.equal((await invoke('open',{window:false})).view,'browser');
  assert.deepEqual(calls.at(-1),['browser',world.status().openUrl]);
});

test('window failure falls back once', async t => {
  let count=0;
  const openBrowser = () => { count++; return true; };
  for (const launchWindow of [()=>null,()=>{throw Error('unavailable');}]) {
    const {invoke} = await setup(t,{openBrowser,launchWindow});
    assert.equal((await invoke('open',{window:true})).view,'browser');
  }
  assert.equal(count,2);
});

test('an explicit app window overrides an injected browser without changing the default', async t => {
  const calls = [];
  const {world,invoke} = await setup(t,{openBrowser() { calls.push('browser'); return true; }});
  // Verify the selected built-in launcher, then replace it before invoking either route.
  assert.equal(world.opts.launchWindow,launchCabinWindow);
  world.opts.launchWindow = () => { calls.push('window'); return child(); };
  assert.equal((await invoke('open')).view,'browser');
  await invoke('leave');
  assert.equal((await invoke('open',{window:true})).view,'window');
  assert.deepEqual(calls,['browser','window']);
});

test('the host owns only its current inline visit and leaves on crash', async t => {
  let id;
  const proc = child();
  const {world,invoke} = await setup(t,{
    launchDesktop(url) {
      id = new URL(url).searchParams.get('window');
      setImmediate(() => void world.desktopAction('ready',id));
      return proc;
    },
    openBrowser() { throw Error('unexpected launch'); },
  });
  await invoke('openDesktop');
  await assert.rejects(world.desktopAction('inside','stale'),/当前桌面/);
  const entry = await world.desktopAction('inside',id);
  assert.equal(entry.active,true);
  assert.equal(entry.visit,world.server.visit);
  assert.equal((await invoke('open')).view,'existing');
  await assert.rejects(world.desktopAction('inside',id),/状态已改变/);
  proc.kill();
  assert.equal(world.status().active,false);
  assert.equal(world.status().desktopOpen,false);
});
