import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import {startPreviewCouncil} from '../scripts/preview-council.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const world=cabin.create({cfg:{enabled:true,port:0}});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
const checks=new URL('../checks/',import.meta.url);
fs.mkdirSync(checks,{recursive:true});
page.setDefaultTimeout(12000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const shot=async id=>fs.writeFileSync(new URL('council-'+id+'.png',checks),await page.screenshot());
const team=await startPreviewCouncil(world,{delay:540});
const key=k=>page.keyboard.press(k);
const ready=()=>page.locator('#stage-root[data-scene=plain]').waitFor();
const btn=id=>page.locator('[data-action="'+id+'"]');
const count=()=>page.locator('.cabin-block').count();
const stock=()=>world.server.cabin.prefs.homestead;
try {
  await page.goto(world.status().openUrl);
  await ready();
  const initial=await count();
  // Explicit build requests keep the dedicated house/style discussion.
  await key('h');
  await page.locator('.council-route').waitFor({timeout:60000});
  assert.equal(await page.locator('.cabin-home-board').getAttribute('data-origin'),'request');
  assert.equal(await page.locator('.council-mode[data-mode=demo]').count(),1);
  assert.deepEqual(await page.locator('.cabin-council-line').evaluateAll(ns=>ns.map(n=>n.dataset.role)),['host','guest','host']);
  assert.equal(await page.locator('.council-card[data-choice=chosen]').getAttribute('data-place'),'creek');
  await shot('agreement');
  await key('h');
  await page.waitForTimeout(470);
  const trip={place:'creek',style:'garden',priority:'stone'};
  assert.deepEqual(stock().plan,trip);
  assert.ok(stock().paused);
  await page.reload();
  await ready();
  await key('h');
  await page.locator('.cabin-home-scout[data-place=creek]').first().waitFor({state:'attached'});
  await page.locator('.cabin-home-tool[data-art=pick]').waitFor({timeout:24000});
  assert.equal(await page.locator('.cabin-home-tool[data-art=axe]').count(),0);
  await page.waitForTimeout(190);
  await shot('creek');
  await page.locator('.cabin-home-board').waitFor({state:'detached',timeout:55000});
  await page.waitForTimeout(1100);
  assert.equal(await count(),initial+29);
  assert.deepEqual(stock().lastTrip,trip);
  assert.equal(stock().plan,undefined);
  assert.ok(stock().complete);
  assert.equal(team.events.length,3);
  await shot('garden');
  await key('Control+z');
  assert.equal(await count(),initial);
  await key('c');
  await btn('journey').click();
  await page.locator('[data-value=maple]').click();
  await page.locator('[data-value=watch]').click();
  await page.locator('[data-value=wood]').click();
  await shot('map');
  await btn('trip-go').click();
  await page.locator('.cabin-home-scout[data-place=maple]').first().waitFor({state:'attached'});
  await page.locator('.cabin-home-tool[data-art=axe]').waitFor({timeout:21000});
  assert.equal(await page.locator('.cabin-home-tool[data-art=pick]').count(),0);
  await page.waitForTimeout(194);
  await shot('maple');
  await page.locator('.cabin-home-board').waitFor({state:'detached',timeout:65000});
  await page.waitForTimeout(1050);
  assert.equal(await count(),initial+32);
  assert.deepEqual(stock().lastTrip,{place:'maple',style:'watch',priority:'wood'});
  assert.equal(team.events.length,3);
  assert.equal(await page.locator('.cabin-block.scaffold,.cabin-home-woods,.cabin-home-fx').count(),0);
  await shot('watch');
  // A fresh narrow window needs a buildable clearing before the first scale change.
  const compact=cabin.create({cfg:{enabled:true,port:0}});
  const small=await startPreviewCouncil(compact,{delay:1000});
  try {
    await page.setViewportSize({width:768,height:480});
    await page.goto(compact.status().openUrl);
    await ready();
    await key('c');
    await btn('journey').click();
    assert.ok(await page.locator('#cabin-journey').evaluate(n=>n.scrollHeight<=n.clientHeight));
    await shot('compact');
    await page.locator('#cabin-journey [data-action=homestead]').click();
    await page.locator('.council-who').waitFor();
    await settledBeforeReply();
    await key('h');
    await page.waitForTimeout(1300);
    assert.equal(small.events.length,1);
    assert.equal(compact.council.turn.pending,null);
    assert.ok(compact.server.cabin.prefs.homestead.paused);
    await key('h');
    await page.locator('.cabin-home-scout[data-place=pine]').first().waitFor({state:'attached'});
    assert.equal(small.events.length,1);
    await key('h');
  } finally { await small.stop(); }
  async function settledBeforeReply() {
    for (let i=0;i<35 && !small.events.length;i++) await page.waitForTimeout(20);
    assert.equal(small.events.length,1);
  }
  assert.deepEqual(errors,[]);
  console.log('Council passed. Three turns, reload without resending, creek stone first, grass roof, local maple wood first and two towers.');
} catch(e) {
  await shot('failure');
  throw e;
} finally {
  await browser.close();
  await team.stop();
}
