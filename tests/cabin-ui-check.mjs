import {enterRoom,changeParty} from './enter-room.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import cabin from '../cortico-world-nether-cabin/dist/world.js';

const { chromium } = createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const world = cabin.create({ cfg:{enabled:true, port:0} });
const browser = await chromium.launch({ channel:'msedge', headless:true });
const checks = new URL('../checks/', import.meta.url);
fs.mkdirSync(checks, {recursive:true});
try {
  await world.start();
  const url = world.status().openUrl;
  const page = await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
  const errors = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(new URL(response.url()).pathname + ' ' + response.status());
  });
  const capture = async (name, clip) => {
    fs.writeFileSync(new URL(name + '.png', checks), await page.screenshot({clip}));
  };
  const host = page.locator('.cabin-pet[data-role=host]');
  const guest = page.locator('.cabin-pet[data-role=guest]');
  const bed = page.locator('[data-block-type=bed]');
  const quilt = page.locator('.cabin-bed-blanket');
  const oak = page.locator('[data-block-type=oak]');
  const stock = page.locator('#cabin-hotbar [data-type=oak]');
  const scale = percent => page.locator('[data-action="scale-'+percent+'"]');
  const overlay = page.locator('#cabin-leave-overlay');
  const point = pet => pet.evaluate(node => ({left:parseFloat(node.style.left), top:parseFloat(node.style.top)}));
  const click = selector => page.locator(selector).click();
  await page.goto(url);
  await enterRoom(page);
  await page.locator('.cabin-block').first().waitFor();
  assert.ok(world.status().active);
  await capture('first-room');
  await click('#btn-custom-art');
  assert.equal(await page.locator('.cabin-art-slot').count(), 12);
  await click('#btn-art-close');
  await click('#btn-sound');
  await changeParty(page,false);
  await changeParty(page,true);
  await page.keyboard.press('Escape');
  await overlay.waitFor();
  assert.equal(world.status().active, false);

  const seed = await fetch(new URL('/api/cabin-state',url),{
    method:'POST',headers:{authorization:'Bearer ' + world.server.authToken},
    body:JSON.stringify({op:'saveLayout',prefs:{autoBuild:false,supplyMode:'quota'},layout:{cols:22,inventory:{oak:7},blocks:[
      {type:'bed',col:14,row:0,layer:'fg',state:{facing:'left'}},
    ]}}),
  });
  assert.equal(seed.status, 200);
  const initial = world.server.cabin.layout;
  await page.reload();
  await bed.waitFor();
  const box = await bed.boundingBox();
  const cell = box.height;
  const floor = box.y+cell;
  const standing = await host.boundingBox();
  assert.equal(cell,36);
  assert.equal(await stock.getAttribute('data-count'),'7');
  const before = await point(host);
  const pressY = standing.y+standing.height/3;
  await page.mouse.move(before.left,pressY);
  await page.mouse.down();
  await page.mouse.move(before.left+3,pressY+2);
  await page.mouse.up();
  assert.deepEqual(await point(host), before);
  await page.evaluate(() => {
    window.walkSamples = [];
    const pet = document.querySelector('.cabin-pet[data-role=host]');
    function sample() {
      window.walkSamples.push(parseFloat(pet.style.left));
      if (pet.dataset.pose !== 'sleep' && window.walkSamples.length < 1000) requestAnimationFrame(sample);
    }
    sample();
  });
  await page.mouse.click(box.x+cell,floor-cell*.15);
  await page.locator('.cabin-pet[data-role=host][data-pose=sleep]').waitFor();
  const steps = await page.evaluate(() => window.walkSamples);
  const maxStep = Math.max(...steps.slice(1).map((value,index) => Math.abs(value - steps[index])));
  assert.ok(steps.length > 5 && maxStep < cell/4, 'walk skipped ' + maxStep + 'px');
  assert.equal(await quilt.getAttribute('data-shared'), 'false');
  const clip = {x:box.x-2*cell,y:box.y-2.5*cell,width:6*cell,height:4.5*cell};
  await page.mouse.move(box.x/2,box.y/2);
  await capture('single-bed',clip);
  await page.mouse.click(box.x+box.width-cell*.15,floor-cell*.15);
  await page.locator('.cabin-bed-blanket[data-shared=true]').waitFor();
  assert.equal(await quilt.count(), 1);
  assert.equal(await page.locator('.cabin-pet[data-pose=sleep]').count(), 2);
  await page.mouse.move(box.x/2,box.y/2);
  await capture('shared-bed',clip);
  await changeParty(page,false);
  assert.equal(await quilt.getAttribute('data-shared'), 'false');
  const sleeping = await host.boundingBox();
  await page.mouse.click(sleeping.x+sleeping.width/2,sleeping.y+sleeping.height/2);
  assert.equal(await quilt.count(), 0);
  const awake = await host.boundingBox();
  const dropX = box.x-6.5*cell;
  await page.mouse.move(awake.x+awake.width/2,awake.y+awake.height/2);
  await page.mouse.down();
  await page.mouse.move(dropX, floor/3, {steps:8});
  await page.mouse.up();
  assert.ok((await point(host)).top < floor*.65, 'drop jumped to the floor');
  await page.waitForFunction(y => parseFloat(document.querySelector('.cabin-pet').style.top) === y,floor);
  assert.ok(Math.abs((await point(host)).left-dropX)<1, 'drop moved to another column');
  await page.keyboard.press('b');
  const oakX = box.x-9.5*cell;
  await page.mouse.click(oakX,floor-cell/2);
  await oak.waitFor();
  const checkLayout = async size => {
    const [base,block,pet] = await Promise.all([bed,oak,host].map(el => el.boundingBox()));
    assert.equal(base.height,size);
    assert.equal(base.width,2*size);
    assert.equal(block.width,size);
    assert.equal(block.y,base.y);
    assert.ok(Math.abs(base.x-(block.x+block.width/2)-(box.x-oakX)*size/cell)<1, 'grid moved');
    assert.ok(Math.abs(pet.width-92*size/48)<1);
    assert.equal(await stock.getAttribute('data-count'),'6');
  };
  await checkLayout(cell);
  await page.keyboard.press('c');
  await scale(100).click();
  assert.equal(await scale(100).getAttribute('aria-pressed'),'true');
  assert.equal(await scale(75).getAttribute('aria-pressed'),'false');
  await checkLayout(48);
  await page.keyboard.press('Escape');
  await capture('room-original');
  await page.keyboard.press('c');
  await scale(75).click();
  await checkLayout(cell);
  await scale(60).click();
  assert.equal(await scale(60).getAttribute('aria-pressed'),'true');
  await checkLayout(29);
  await page.keyboard.press('Escape');
  await capture('room-expanded');
  await click('.cabin-return-portal');
  await overlay.waitFor();
  assert.match(await overlay.textContent(), /已保存/);
  assert.equal(world.status().blocks, 2);
  const saved = world.server.cabin;
  assert.equal(saved.prefs.roomScale,60);
  assert.equal(saved.prefs.supplyMode,'quota');
  assert.deepEqual(saved.layout.inventory,{...initial.inventory,oak:6});
  assert.deepEqual(saved.layout.blocks.find(b => b.type==='bed'),initial.blocks[0]);
  assert.equal(saved.layout.blocks.find(b => b.type==='oak').col,initial.blocks[0].col-10);
  await click('#btn-reenter');
  await oak.waitFor();
  await checkLayout(29);
  await page.keyboard.press('c');
  assert.equal(await scale(60).getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#cabin-world').count(), 1);
  assert.ok(world.status().active);
  for (const width of [1120,960,720]) {
    await page.setViewportSize({width,height:680});
    const tools = await page.locator('#cabin-standalone-bar').boundingBox();
    const hud = await page.locator('#cabin-hud').boundingBox();
    assert.ok(tools.y >= hud.y+hud.height || tools.x+tools.width <= hud.x);
  }
  await page.close();
  for (let attempt=0; attempt<30 && world.status().active; attempt++) {
    await new Promise(resolve => setTimeout(resolve,50));
  }
  assert.equal(world.status().active,false);
  assert.deepEqual(errors,[]);
  console.log('Edge passed. Largest walk step', maxStep.toFixed(2), 'px. Reopened with',world.status().blocks,'blocks.');
} finally {
  await browser.close();
  await world.stop();
}
