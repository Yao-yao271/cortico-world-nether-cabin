import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fullscreenAvailable, launchFullscreenWindow } from '../cortico-world-nether-cabin/dist/cabin-fullscreen.js';
import { windowPlan } from '../cortico-world-nether-cabin/dist/cabin-window.js';

const local = 'http://127.0.0.1:18426/cabin-fullscreen';
const available = fullscreenAvailable();

test('fullscreen accepts only the exact local app address and leaves regular plans alone', async () => {
  assert.equal(available, !!windowPlan(local, true));
  assert.equal(windowPlan(local), null);
  for (const bad of [null, 'https://127.0.0.1:18426/cabin-fullscreen',
    ...['127.1:18426','localhost:18426','127.0.0.1','127.0.0.1:0','127.0.0.1:99999',
      '127.0.0.1:18426@elsewhere','127.0.0.1:018426'].map(host=>'http://'+host+'/cabin-fullscreen'),
    ...['#','?','?url=unsafe','/','/../cabin-fullscreen',' --arg'].map(s=>local+s),
    local.replace('-fullscreen',''),local.replace('cabin-fullscreen','desktop')]) {
    let attempted = false;
    assert.equal(await launchFullscreenWindow(bad, () => { attempted = true; }), null);
    assert.equal(attempted, false);
  }
});

test('only an explicit command may control this fullscreen child and its own profile', {skip:!available}, async t => {
  const child = Object.assign(new EventEmitter(), {pid:121212, exitCode:null});
  const calls = [];
  let app, deny = false;
  const proc = await launchFullscreenWindow(local, (exe,args,options) => {
    app = {exe,args,options};
    return child;
  }, (exe,args,opts,cb) => {
    const env = opts.env;
    calls.push({ exe,args,options:opts, action:env.CABIN_WINDOW_ACTION,
      pid:env.CABIN_WINDOW_PID, image:env.CABIN_WINDOW_EXE });
    queueMicrotask(() => cb(deny ? Error('unavailable') : null));
  });
  const close = () => { child.exitCode=0; child.emit('exit',0); };
  t.after(() => { if (child.exitCode===null) close(); });
  assert.equal(proc,child);
  assert.equal(calls.length,0);
  assert.equal(app.options.shell,false);
  assert.deepEqual(app.args.filter(a=>a.startsWith('--app=')), ['--app='+local]);
  for (const arg of ['--start-fullscreen','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']) assert.ok(app.args.includes(arg));
  assert.ok(!app.args.some(a=>/^--(?:kiosk|remote-debugging|window-size|always-on-top)/.test(a)));
  const profile = app.args.find(a=>a.startsWith('--user-data-dir=')).slice('--user-data-dir='.length);
  assert.ok(fs.existsSync(profile));
  child.pid++;
  assert.equal(await proc.focusCabin(),false);
  assert.equal(calls.length,0);
  child.pid--;
  assert.equal(await proc.minimizeCabin(),true);
  assert.equal(await proc.focusCabin(),true);
  assert.deepEqual(calls.map(c=>c.action),['minimize','focus']);
  for (const call of calls) {
    assert.match(call.exe,/\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
    assert.equal(call.options.windowsHide,true);
    assert.equal(call.options.shell,false);
    assert.equal(call.pid,String(proc.pid));
    assert.equal(call.image,app.exe);
    assert.ok(call.args.includes('-NoProfile'));
    assert.match(call.args.at(-1),/GetWindowThreadProcessId/);
    assert.match(call.args.at(-1),/EnumThreadWindows/);
    assert.match(call.args.at(-1),/Chrome_WidgetWin_1/);
    assert.doesNotMatch(call.args.at(-1),/MainWindowHandle|SendKeys|keybd_event|SetWindowPos/);
  }
  deny = true;
  assert.equal(await proc.focusCabin(),false);
  deny = false;
  const stale = proc.focusCabin();
  assert.equal(await proc.minimizeCabin(),true);
  assert.equal(await stale,false);
  const pending = proc.focusCabin();
  close();
  assert.equal(await pending,false);
  assert.equal(await proc.focusCabin(),false);
  assert.equal(await proc.minimizeCabin(),false);
  assert.equal(calls.length,6);
  for (let i=0; i<45 && fs.existsSync(profile); i++) await delay(50);
  assert.equal(fs.existsSync(profile),false);
});

test('a failed fullscreen launch never attempts to control a window', {skip:!available}, async () => {
  let calls=0;
  const opened=await launchFullscreenWindow(local, () => {
    const child=new EventEmitter();
    queueMicrotask(()=>child.emit('error', Error('unavailable')));
    return child;
  }, () => { calls++; });
  assert.equal(opened,null);
  assert.equal(calls,0);
});
