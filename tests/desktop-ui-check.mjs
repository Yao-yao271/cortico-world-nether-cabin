import {enterRoom} from './enter-room.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import cabin from '../cortico-world-nether-cabin/dist/world.js';

const { chromium } = createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const browser = await chromium.launch({channel:'msedge', headless:true});
const world = cabin.create({ cfg:{ enabled:true, port:0 } });
const checks = new URL('../checks/', import.meta.url);
fs.mkdirSync(checks, { recursive:true });
try {
  await world.start();
  const page = await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN', reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', res => { if (res.status() >= 400) errors.push([new URL(res.url()).pathname, res.status()]); });
  page.setDefaultTimeout(6500);
  const screenshot = async name => fs.writeFileSync(new URL(name + '.png', checks), await page.screenshot());
  const url = new URL('/desktop', world.status().openUrl).href;
  await page.goto(url);
  const gate = page.locator('#door-enter');
  const stow = page.locator('#door-stow');
  const pet = page.locator('.cabin-pet[data-role=host]');
  await stow.waitFor();
  assert.equal(world.status().active, false);
  await pet.click();
  await page.locator('.stage-bubble').waitFor();
  await screenshot('desktop');
  const pos = await gate.boundingBox();
  await page.mouse.move(pos.x+44,pos.y+55);
  await page.mouse.down();
  await page.mouse.move(320,pos.y+53,{steps:8});
  await page.mouse.up();
  assert.ok(Math.abs((await gate.boundingBox()).x+44-320)<2);
  assert.equal(world.status().active,false);
  await stow.click();
  await page.locator('#door-recall').waitFor();
  assert.ok(await pet.isHidden() && await gate.isHidden());
  assert.ok(world.status().stowed);
  await page.reload();
  await page.locator('#door-recall').click();
  await stow.waitFor();
  assert.equal(world.status().stowed,false);
  assert.ok(await pet.isVisible());
  await page.locator('#porch-duo').click();
  const guest = page.locator('.cabin-pet[data-role=guest]');
  await guest.waitFor({state:'hidden'});
  assert.equal(world.status().duo, false);
  await pet.dragTo(gate);
  await enterRoom(page);
  await page.locator('.cabin-block').first().waitFor();
  assert.ok(world.status().active);
  assert.ok(await guest.isHidden());
  assert.ok(await stow.isHidden());
  await page.keyboard.press('Escape');
  await stow.waitFor();
  assert.equal(world.status().active,false);
  assert.ok(await guest.isHidden());
  await page.locator('#porch-duo').click();
  await guest.waitFor();
  await gate.click();
  await page.locator('.cabin-block').first().waitFor();
  await guest.waitFor();
  await page.locator('.cabin-return-portal').click();
  await stow.waitFor();
  assert.deepEqual(errors,[]);
  console.log('Edge passed. Pet touch, drag, portal placement, stow/reload/recall, drag through, click through and return.');
  await page.close();

  // Use a real renderer and a simulated preload / child. No native window or live World.
  const overlay = await browser.newPage({viewport:{width:1100,height:650},reducedMotion:'reduce'});
  overlay.on('pageerror', err => errors.push(err.message));
  overlay.setDefaultTimeout(5000);
  await overlay.addInitScript(() => {
    window.leases = [];
    window.petHost = {
      onCursor(fn) { window.cursorAt = fn; },
      onFloor(fn) { window.setFloor = fn; },
      setInteractive(value) { window.leases.push(value); },
    };
    if (window.name==='full-host') {
      window.keys = [];
      window.petHost.grabFocus = () => window.keys.push('grab');
      window.petHost.releaseFocus = () => window.keys.push('release');
    }
  });
  let browserPath;
  const mock = cabin.create({
    cfg:{port:0,enabled:true},
    launchDesktop(url) {
      const child = new EventEmitter();
      child.kill = () => { child.exitCode=0;child.emit('exit'); };
      void overlay.goto(url).catch(() => child.emit('exit'));
      return child;
    },
    openBrowser(url) { browserPath=new URL(url).pathname; return true; },
  });
  try {
    await mock.start();
    const invoke = method => mock.webUi().invoke('cabin',method,[]);
    await invoke('openDesktop');
    assert.equal(mock.desktop.ready,true);
    const gate = overlay.locator('#door-enter');
    await gate.waitFor();
    assert.deepEqual(await overlay.evaluate(() => {
      window.setFloor(45);
      const door = document.querySelector('#door-enter').getBoundingClientRect();
      window.cursorAt({x:door.left+30,y:door.top+24});
      window.cursorAt({x:600,y:100});
      return [getComputedStyle(document.body).backgroundColor, innerHeight-door.bottom, window.leases];
    }),['rgba(0, 0, 0, 0)',51,[false,true,false]]);
    await gate.click({button:'right'});
    await overlay.locator('#porch-duo').click();
    await overlay.locator('.cabin-pet[data-role=guest]').waitFor({state:'hidden'});
    await gate.click();
    await overlay.getByText(/正在屋里/).waitFor();
    assert.equal(browserPath,'/cabin');
    await invoke('leave');
    await gate.waitFor();
    await overlay.locator('#door-stow').click();
    await overlay.locator('#door-recall').waitFor();
    await invoke('recall');
    await gate.waitFor();
    await invoke('closeDesktop');
    assert.equal(mock.status().desktopOpen,false);
    assert.deepEqual(errors,[]);
    console.log('Edge passed. Simulated host readiness, transparent view, floor, cursor pass-through, menu, enter and panel recall.');

    await overlay.evaluate(() => { window.name='full-host'; });
    browserPath = null;
    await invoke('openDesktop');
    await gate.waitFor();
    const address = overlay.url();
    const room = overlay.locator('#cabin-world');
    const pet = overlay.locator('.cabin-pet[data-role=host]');
    await pet.dragTo(gate);
    await enterRoom(overlay);
    await room.waitFor();
    await overlay.locator('.cabin-block').first().waitFor();
    assert.equal(overlay.url(),address);
    assert.equal(browserPath,null);
    assert.equal(await gate.isHidden(),true);
    await overlay.waitForTimeout(510);
    assert.deepEqual(await overlay.evaluate(() => {
      window.cursorAt({x:500,y:150});
      return [window.keys,window.leases.slice(-2)];
    }),[['grab'],[true,true]]);
    await overlay.setViewportSize({width:1160,height:680});
    await overlay.locator('#btn-company').click();
    await overlay.locator('[data-action=scale-60]').click();
    await overlay.keyboard.press('Escape');
    await overlay.locator('.cabin-return-portal').click();
    await gate.waitFor();
    assert.equal(mock.server.cabin.prefs.roomScale,60);
    assert.equal(await room.count(),0);
    assert.equal(mock.status().active,false);
    assert.equal(overlay.url(),address);
    assert.deepEqual(await overlay.evaluate(() => [window.keys,window.leases.at(-1)]),[['grab','release'],false]);
    await gate.click();
    await overlay.locator('.cabin-block').first().waitFor();
    await overlay.keyboard.press('Escape');
    await gate.waitFor();
    assert.equal(mock.status().active,false);
    await gate.click();
    await room.waitFor();
    await invoke('leave');
    await gate.waitFor();
    assert.equal(await room.count(),0);
    assert.equal(await overlay.locator('#cabin-leave-overlay').isHidden(),true);
    assert.equal(browserPath,null);
    assert.deepEqual(await overlay.evaluate(() => window.keys),['grab','release','grab','release','grab','release']);
    await overlay.route('**/api/cabin/enter', route => route.fulfill({status:503,json:{ok:false,reason:'模拟连接中断'}}),{times:1});
    await gate.click();
    await overlay.getByText('模拟连接中断').waitFor();
    await gate.waitFor();
    assert.equal(mock.status().active,false);
    assert.equal(await room.count(),0);
    assert.deepEqual(await overlay.evaluate(() => [window.keys.slice(-2),window.leases.at(-1)]),[['grab','release'],false]);
    assert.deepEqual(errors,[]);
    console.log('Edge passed. Same-host room entry, save, resize, cursor renewal, focus return, second visit and recall.');
  } finally {
    await overlay.close();
    await mock.stop();
  }
} finally {
  await browser.close();
  await world.stop();
}
