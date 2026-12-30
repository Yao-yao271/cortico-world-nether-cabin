import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {chatVars} from '../cortico-world-nether-cabin/dist/cabin-chat.js';
import {changeParty} from './enter-room.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const checks=process.env.CABIN_CHECKS || fileURLToPath(new URL('../checks/',import.meta.url));
mkdirSync(checks,{recursive:true});
const world=cabin.create({cfg:{enabled:true,port:0}});
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true,locale:'zh-CN'});
const errors=[];
page.setDefaultTimeout(7000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname);});
const step=ms=>page.clock.runFor(ms);
const shot=id=>page.screenshot({path:join(checks,'arcade-'+id+'.png')});
const root=page.locator('#stage-root'),game=page.locator('.cabin-arcade');
const hall=page.locator('.cabin-hall');
const stage=phase=>page.locator('.cabin-hall[data-phase='+phase+']').isVisible();
const action=id=>page.locator('[data-action="'+id+'"]');
const current=()=>world.server.cabin.prefs.parlor?.arcade;
const manual=()=>page.locator('.arcade-seat[data-manual=true]').count();
async function until(description,check,ms=12000,delta=240){
  for(let i=0;i<ms;i+=delta){
    if(await check())return;
    await step(delta);
    assert.deepEqual(errors,[]);
  }
  assert.fail(description+' timed out');
}
async function play(kind){
  await page.keyboard.press('g');
  await action('lounge-'+kind).click();
  await until('play '+kind,()=>page.locator('.cabin-arcade[data-kind='+kind+'][data-phase=play]').isVisible());
}
async function command(cmd){
  // Keep the simulated room's wall clock aligned with real command expiry.
  // Only animation time is accelerated for matches.
  await page.clock.setSystemTime(new Date());
  let result;
  const waiting=world.server.command(cmd).then(r=>{result=r;});
  await until('command',()=>result,10000,100);
  await waiting;
  return result;
}
async function returned(){
  await until('camera back at the fireplace',async()=>!(await hall.count()),3100,120);
  assert.equal(await game.count(),0);
  assert.equal(await page.locator('.hall-kiosk').count(),0);
  assert.equal(await root.getAttribute('data-arcade'),null);
  assert.equal(await root.getAttribute('data-scene'),'cabin');
  assert.equal(await page.locator('.arcade-result,.cabin-pet[style*="--arc-"]').count(),0);
  assert.equal(await page.locator('.cabin-pet:visible').count(),2);
  assert.equal(await page.locator('#cabin-leave-overlay').isVisible(),false);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.cabin-pet')].every((a,i)=>a===window.originalVisits[i])));
}
try{
  await world.start();
  const {server}=world;
  const url=server.openUrl(),time=Date.now();
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===new URL(url).origin)return route.continue();
    errors.push('outside request');
    return route.abort();
  });
  await page.clock.install({time:new Date(time)});
  await page.clock.pauseAt(new Date(time+3500));
  Object.assign(server.cabin.prefs,{trail:newTrail(),autoBuild:false});
  await page.goto(url);
  await until('initial plain',()=>page.locator('#stage-root[data-scene=plain]').isVisible());
  await step(900);
  await page.keyboard.press('j');
  await until('walk from plain to hall',()=>stage('browse'),22000);
  await page.keyboard.press('Escape');
  await until('back indoors',async()=>!(await hall.count()));
  assert.equal(await root.getAttribute('data-scene'),'cabin');
  await step(1200);
  await page.evaluate(()=>{window.originalVisits=[...document.querySelectorAll('.cabin-pet')];});
  await page.keyboard.press('g');
  await action('lounge-volley').click();
  await page.keyboard.press('Escape');
  await step(1300);
  await returned();
  assert.equal(current(),undefined);

  await page.keyboard.press('j');
  assert.equal(await page.locator('.hall-kiosk').count(),1);
  await until('open cabinet',()=>stage('enter'));
  await page.keyboard.press('Escape');
  await returned();
  await page.keyboard.press('g');
  await action('lounge-hall').click();
  await until('browse',()=>stage('browse'));
  assert.equal(await hall.locator('.hall-machine').count(),7);
  assert.equal(await hall.getAttribute('data-kind'),'fishing');
  assert.equal(await game.count(),0);
  await step(1800);
  assert.equal(world.server.chatStatus()?.activity,undefined);
  await shot('hall');
  await page.keyboard.press('ArrowRight');
  await step(200);
  assert.equal(await page.locator('.cabin-pet.running').count(),2);
  await until('next cabinet',()=>stage('browse'));
  assert.equal(await hall.getAttribute('data-kind'),'bakery');
  await page.setViewportSize({width:390,height:844});
  await step(200);
  await shot('hall-phone');
  await action('hall-prev').tap();
  await until('touch cabinet',()=>stage('browse'));
  assert.equal(await hall.getAttribute('data-kind'),'fishing');
  await page.setViewportSize({width:1280,height:720});
  await step(180);
  await action('hall-bakery').click();
  await until('walk to bakery',()=>stage('browse'));
  await page.keyboard.press('Enter');
  await step(490);
  assert.ok(await stage('coin'));
  await shot('token');
  await until('push through screen',()=>stage('zoom'),2200,80);
  assert.equal(await game.getAttribute('data-phase'),'opening');
  await step(650);
  await shot('camera');
  await page.keyboard.press('Escape');
  await returned();
  assert.equal(current(),undefined);

  await page.keyboard.press('j');
  await until('back in hall',()=>stage('browse'));
  await action('hall-shuffle').click();
  await until('random cabinet',()=>stage('browse'));
  const selected=await hall.getAttribute('data-kind');
  assert.notEqual(selected,'fishing');
  await action('hall-play').tap();
  await until('chosen game',()=>page.locator('.cabin-arcade[data-phase=play]').isVisible());
  assert.equal(await game.getAttribute('data-kind'),selected);
  await action('arcade-swap').click();
  await until('return to same machine',()=>stage('browse'));
  assert.equal(await hall.getAttribute('data-kind'),selected);
  assert.equal(await game.count(),0);
  await action('hall-close').click();
  await returned();
  assert.equal(current(),undefined);

  await play('volley');
  assert.equal(await page.locator('#cabin-standalone-bar').isVisible(),false);
  const host=page.locator('.cabin-pet[data-role=host]');
  const start=await host.boundingBox();
  await page.keyboard.down('d');
  await page.keyboard.press('w');
  await step(240);
  const moved=await host.boundingBox();
  assert.ok(moved.x>start.x+20 && moved.y<start.y-30);
  assert.equal(await manual(),1);
  await action('arcade-guest-2').tap();
  await step(80);
  assert.equal(await manual(),2);
  await page.keyboard.up('d');
  await step(2750);
  assert.equal(await manual(),0);
  await page.keyboard.press('Space');
  const timeText=await game.locator('time').textContent();
  const frozen=await host.boundingBox();
  await step(3200);
  assert.equal(await game.getAttribute('data-phase'),'pause');
  assert.equal(await game.locator('time').textContent(),timeText);
  assert.deepEqual(await host.boundingBox(),frozen);
  await action('arcade-pause').click();
  await page.keyboard.press('w');
  await step(300);
  const beforeTap=await host.boundingBox();
  const dx=beforeTap.x>235?-1:1;
  await action('arcade-host-'+(dx<0?'0':'1')).tap();
  await step(370);
  assert.ok(dx*((await host.boundingBox()).x-beforeTap.x)>3);
  await shot('volley');
  await page.keyboard.press('Escape');
  await returned();
  assert.equal(current(),undefined);

  await play('bridge');
  for(const [width,height] of [[390,844],[768,418],[1440,810]]){
    await page.setViewportSize({width,height});
    await step(380);
    await until('resized field',async()=>{
      const f=await page.locator('.arcade-canvas').boundingBox(),a=await host.boundingBox();
      return f && a && f.x>=0 && f.x+f.width<=width && a.x>=f.x && a.y>=f.y && a.y+a.height<f.y+f.height;
    },3000);
    const rect=await page.locator('.arcade-case').boundingBox();
    assert.ok(rect.y>=0 && rect.y+rect.height<=height);
    assert.equal(await game.getAttribute('data-phase'),'play');
    if(width===390)await shot('touch');
  }
  await until('completed pair',()=>current()?.rounds===1,28000,800);
  assert.equal(current().last.kind,'bridge');
  await shot('score');
  await action('arcade-rematch').click();
  await until('rematch',()=>page.locator('.cabin-arcade[data-phase=play]').isVisible());
  await action('arcade-leave').click();
  await returned();
  assert.equal(current().rounds,1);
  assert.equal((await command({action:'play',game:'berries'})).code,'started');
  await until('berries',()=>page.locator('.cabin-arcade[data-origin=chat][data-kind=berries][data-phase=play]').isVisible());
  await step(2100);
  await shot('berries');
  await page.keyboard.down('ArrowRight');
  await step(260);
  assert.equal(await manual(),1);
  await action('arcade-auto').click();
  await page.keyboard.up('ArrowRight');
  await step(180);
  assert.equal(await manual(),0);
  assert.equal((await command({action:'pause'})).code,'paused');
  await returned();
  assert.equal(current().rounds,1);

  await play('berries');
  await until('berries complete',()=>current()?.rounds===2,34000,1100);
  assert.equal(current().last.kind,'berries');
  await step(7900);
  await returned();
  assert.match((await chatVars(world))['cabin.state'],/上次游戏.*莓果接接乐.*合计/);
  await page.keyboard.press('g');
  assert.equal(await page.locator('.parlor-games button').count(),8);
  await action('lounge-shuffle').click();
  await until('a fresh cartridge',()=>page.locator('.cabin-arcade[data-phase=play]').isVisible());
  assert.notEqual(await game.getAttribute('data-kind'),'berries');
  await page.keyboard.press('Escape');
  await returned();
  const extra=['snowball','fishing','bakery','paint'];
  for(const kind of extra){
    assert.equal((await command({action:'play',game:kind})).code,'started');
    await until(kind,()=>page.locator('.cabin-arcade[data-origin=chat][data-kind='+kind+'][data-phase=play]').isVisible());
    await step(900);
    await page.keyboard.down('w');
    await step(310);
    assert.equal(await manual(),1);
    await page.keyboard.up('w');
    await shot(kind);
    await step(2900);
    assert.equal(await manual(),0);
    assert.equal(world.server.chatStatus()?.activity?.kind,kind);
    await page.keyboard.press('Escape');
    await returned();
    assert.equal(current().rounds,2);
  }
  const saved=structuredClone(current());
  await changeParty(page,false);
  await page.keyboard.press('g');
  for(const kind of ['hall','volley','bridge','berries','shuffle',...extra])assert.ok(await action('lounge-'+kind).isDisabled());
  await page.keyboard.press('g');
  assert.equal((await command({action:'play',game:'volley'})).code,'need_pair');
  await changeParty(page,true);
  await page.reload();
  await until('restored',()=>page.locator('#stage-root[data-scene=cabin]').isVisible());
  await step(600);
  await page.keyboard.press('g');
  assert.match(await page.locator('.parlor-results').innerText(),/小游戏 2 局.*莓果接接乐/);
  assert.deepEqual(current(),saved);
  assert.deepEqual(errors,[]);
  console.log('Edge: arcade invitations, keys, touch, per-seat handoff, resize, pause, rematch, chat, solo, reload and cleanup passed.');
} catch(e) {
  await shot('error');
  console.log(errors,await page.locator('.cabin-notice,.cabin-parlor-live,.arcade-tally').allTextContents());
  throw e;
} finally{
  await browser.close();
  await world.stop();
}
