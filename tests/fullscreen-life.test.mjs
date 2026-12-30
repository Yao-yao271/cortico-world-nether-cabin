import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { resolveDuoStageDir } from '../scripts/duo-stage.mjs';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { startPreviewCouncil } from '../scripts/preview-council.mjs';
import { startPreviewPair } from '../scripts/preview-pair.mjs';

const stageDir = resolveDuoStageDir({ requireRoom: true });
const skip=!stageDir || !process.env.DUO_UI_LIB ? 'Set DUO_STAGE_DIR and DUO_UI_LIB for the linked Edge test' : false;

async function until(check,label,timeout=10000) {
  for (const end=Date.now()+timeout; Date.now()<end; ) {
    if (check()) return;
    await delay(40);
  }
  assert.fail('Timed out waiting for '+label);
}

// Freeze even frames queued before minimize, and allow the app to cancel those
// callbacks while hidden. Timers and the simulated model replies keep running.
function simulateMinimize() {
  if (window!==window.top) return;
  const raf=window.requestAnimationFrame.bind(window), cancel=window.cancelAnimationFrame.bind(window);
  const frames=new Map();
  let hidden=false, serial=0;
  Object.defineProperties(document,{
    hidden:{get:()=>hidden},
    visibilityState:{get:()=>hidden?'hidden':'visible'},
  });
  window.requestAnimationFrame=callback=>{
    const id=++serial;
    const entry={run:now=>{frames.delete(id);callback(now);}};
    frames.set(id,entry);
    if (!hidden) entry.handle=raf(entry.run);
    return id;
  };
  window.cancelAnimationFrame=id=>{
    cancel(frames.get(id)?.handle);
    frames.delete(id);
  };
  window.setMinimized=value=>{
    hidden=value;
    for (const entry of frames.values()) {
      if (hidden) cancel(entry.handle);
      else entry.handle=raf(entry.run);
    }
    document.dispatchEvent(new Event('visibilitychange'));
  };
}

test('Edge: a linked fullscreen visit keeps gathering without foreground frames and restores the same pair', {skip}, async t=>{
  const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const launches=[], errors=[];
  const blocked=()=>{ errors.push('unexpected desktop or browser launch'); return false; };
  let minimized=0,focused=0;
  const child=Object.assign(new EventEmitter(),{
    focusCabin:async()=>{ focused++;return true; },
    minimizeCabin:async()=>{ minimized++;return true; },
    kill() { this.killed=true;this.exitCode=0;this.emit('exit',0);return true; },
  });
  const world=cabin.create({
    cfg:{enabled:true,port:0}, openBrowser:blocked, launchWindow:blocked, launchDesktop:blocked,
    launchFullscreen:async url=>{launches.push(url);return child;},
  });
  let pair,browser;
  const council=await startPreviewCouncil(world,{delay:650,stagePort:()=>pair?.stage.actualPort});
  t.after(async()=>{
    try { await browser?.close(); } finally {
      if (pair) pair.stage.controller=null;
      try { await pair?.stop(); } finally { await council.stop(); }
    }
  });
  pair=await startPreviewPair({world,stageDir,setConsole:council.setConsole,linked:'auto',test:true});
  const {stage}=pair;
  stage.controller={readyState:1,send(){}};
  await world.refreshLink();
  const origin=new URL(world.status().openUrl).origin;
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
  const allowed=new Set([origin,'http://127.0.0.1:'+stage.actualPort]);
  await page.route('**/*',route=>{
    if (allowed.has(new URL(route.request().url()).origin)) return route.continue();
    errors.push('unexpected origin');
    return route.abort();
  });
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(14000);
  await page.addInitScript(simulateMinimize);
  const opened=await world.open({fullscreen:true});
  assert.ok(opened.opened && opened.view==='fullscreen');
  assert.equal(world.status().fullscreenOpen,true);
  assert.deepEqual(launches,[origin+'/cabin-fullscreen']);
  assert.equal(stage.twilightVisits.size,2);
  const nonce=stage.twilightAway.host.visitNonce;
  assert.ok(nonce && stage.twilightAway.guest.visitNonce===nonce);

  assert.equal((await page.goto(launches[0])).status(),200);
  assert.equal(await page.locator('html').getAttribute('data-view'),'fullscreen');
  await page.locator('#stage-root[data-scene=plain] .trip-door:visible').first().waitFor();
  await page.locator('.cabin-pet[data-art=linked]:visible').nth(1).waitFor();
  assert.deepEqual(await page.locator('.cabin-pet-tag:visible').allTextContents(),['青团','紫团']);
  const visit=world.server.visit;
  const stock=()=>world.server.cabin.prefs.homestead;
  const materials=()=>(stock()?.wood || 0)+(stock()?.stone || 0);
  const initial=materials();
  await page.keyboard.press('h');
  await until(()=>council.events.length>0,'first invitation');
  await page.locator('#btn-cabin-minimize').click();
  await until(()=>minimized===1,'minimize request');
  await page.evaluate(()=>{
    window.setMinimized(true);
    requestAnimationFrame(()=>{window.frameRan=true;});
  });
  assert.ok(council.events.length<3);
  await until(()=>stock()?.plan,'agreement while hidden');
  assert.deepEqual(stock().plan,{place:'creek',style:'garden',priority:'stone'});
  await until(()=>materials()>initial,'materials gathered with frozen animation frames',30000);
  assert.ok(await page.evaluate(()=>document.hidden && !window.frameRan));
  assert.equal(world.status().fullscreenOpen,true);
  assert.equal(stock().paused,false);

  const before=focused;
  const again=await world.open({fullscreen:true});
  assert.ok(again.opened && again.reused && again.view==='fullscreen');
  assert.equal(focused,before+1);
  await page.evaluate(()=>window.setMinimized(false));
  await page.waitForFunction(()=>!document.hidden && window.frameRan);
  assert.equal(launches.length,1);
  assert.equal(world.server.visit,visit);
  assert.equal(stage.twilightAway.host.visitNonce,nonce);
  assert.equal(stage.twilightAway.guest.visitNonce,nonce);
  // A game uses the same two visitors. Freeze foreground frames a second
  // time and observe both seats making moves through the room's timer.
  await page.keyboard.press('h');
  await page.keyboard.press('g');
  await page.locator('[data-action=lounge-four]').click();
  const board=page.locator('.cabin-parlor-live[data-kind=four]');
  await board.waitFor();
  await page.evaluate(()=>{ window.setMinimized(true); window.frameRan=false; requestAnimationFrame(()=>{window.frameRan=true;}); });
  await until(()=>world.server.chatStatus()?.activity?.ply>=2,'two moves while minimized',18000);
  assert.ok(await page.evaluate(()=>document.hidden && !window.frameRan));
  await page.evaluate(()=>window.setMinimized(false));
  await board.locator('[data-action=watch-stop]').click();
  await page.keyboard.press('g');
  await page.locator('[data-action=lounge-berries]').click();
  await page.locator('.cabin-hall[data-phase=enter]').waitFor();
  await page.evaluate(()=>{window.setMinimized(true);window.frameRan=false;requestAnimationFrame(()=>{window.frameRan=true;});});
  await until(()=>{
    const game=world.server.chatStatus()?.activity;
    return game?.kind==='berries' && game.host+game.guest>0;
  },'coin, zoom and catch a berry without foreground frames',19000);
  assert.ok(await page.evaluate(()=>document.hidden && !window.frameRan));
  await page.evaluate(()=>window.setMinimized(false));
  await page.keyboard.press('Escape');
  await page.locator('.cabin-hall').waitFor({state:'detached'});
  assert.equal(world.server.cabin.prefs.parlor?.arcade,undefined);
  assert.equal(world.server.visit,visit);
  assert.equal(stage.twilightVisits.size,2);
  await page.locator('.cabin-return-portal').click();
  await until(()=>!world.status().active && !world.status().fullscreenOpen && child.killed &&
    !stage.twilightVisits.size && !stage.twilightAway.host && !stage.twilightAway.guest,'window close and both pets returning');
  assert.deepEqual(council.events.map(e=>e.role),['host','guest','host']);
  assert.deepEqual(pair.opened,[]);
  assert.deepEqual(errors,[]);
});
