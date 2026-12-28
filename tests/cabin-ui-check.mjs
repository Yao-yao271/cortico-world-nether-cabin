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
  const overlay = page.locator('#cabin-leave-overlay');
  const point = pet => pet.evaluate(node => ({left:parseFloat(node.style.left), top:parseFloat(node.style.top)}));
  const click = selector => page.locator(selector).click();
  await page.goto(url);
  await page.locator('.cabin-block').first().waitFor();
  assert.ok(world.status().active);
  await capture('first-room');
  await click('#btn-custom-art');
  assert.equal(await page.locator('.cabin-art-slot').count(), 12);
  await click('#btn-art-close');
  await click('#btn-sound');
  await click('#btn-toggle-duo');
  assert.ok(await guest.isHidden());
  await click('#btn-toggle-duo');
  assert.ok(await guest.isVisible());
  await page.keyboard.press('Escape');
  await overlay.waitFor();
  assert.equal(world.status().active, false);

  const seed = await fetch(new URL('/api/cabin-state',url),{
    method:'POST',headers:{authorization:'Bearer ' + world.server.authToken},
    body:JSON.stringify({op:'saveLayout',prefs:{autoBuild:false},layout:{cols:22,blocks:[
      {type:'bed',col:11,row:0,layer:'fg',state:{facing:'left'}},
    ]}}),
  });
  assert.equal(seed.status, 200);
  await page.reload();
  await bed.waitFor();
  const box = await bed.boundingBox();
  const before = await point(host);
  await page.mouse.move(before.left, before.top - 65);
  await page.mouse.down();
  await page.mouse.move(before.left + 3, before.top - 63);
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
  await page.mouse.click(box.x + box.width/2, box.y + box.height - 6);
  await page.locator('.cabin-pet[data-role=host][data-pose=sleep]').waitFor();
  const steps = await page.evaluate(() => window.walkSamples);
  const maxStep = Math.max(...steps.slice(1).map((value,index) => Math.abs(value - steps[index])));
  assert.ok(steps.length > 5 && maxStep < 12, 'walk skipped ' + maxStep + 'px');
  assert.equal(await quilt.getAttribute('data-shared'), 'false');
  const clip = {x:box.x-110,y:box.y-120,width:326,height:218};
  await page.mouse.move(250,260);
  await capture('single-bed',clip);
  await page.mouse.click(box.x+box.width-8,box.y+box.height-6);
  await page.locator('.cabin-bed-blanket[data-shared=true]').waitFor();
  assert.equal(await quilt.count(), 1);
  assert.equal(await page.locator('.cabin-pet[data-pose=sleep]').count(), 2);
  await page.mouse.move(250,260);
  await capture('shared-bed',clip);
  await click('#btn-toggle-duo');
  assert.equal(await quilt.getAttribute('data-shared'), 'false');
  const sleeping = await host.boundingBox();
  await page.mouse.click(sleeping.x+sleeping.width/2,sleeping.y+sleeping.height/2);
  assert.equal(await quilt.count(), 0);
  const awake = await point(host);
  await page.mouse.move(awake.left,awake.top-44);
  await page.mouse.down();
  await page.mouse.move(300,220,{steps:8});
  await page.mouse.up();
  assert.ok((await point(host)).top < 400, 'drop jumped to the floor');
  await page.waitForFunction(() => parseFloat(document.querySelector('.cabin-pet').style.top) === innerHeight-64);
  await page.keyboard.press('b');
  await page.mouse.click(200,630);
  await page.locator('[data-block-type=oak]').waitFor();
  await click('.cabin-return-portal');
  await overlay.waitFor();
  assert.match(await overlay.textContent(), /已保存/);
  assert.equal(world.status().blocks, 2);
  await click('#btn-reenter');
  await page.locator('[data-block-type=oak]').waitFor();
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
