import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { startPreviewCouncil } from '../scripts/preview-council.mjs';
import { cleanCommand, cleanResult } from '../cortico-world-nether-cabin/dist/cabin-chat.js';

const run=(world,name,args={},ctx={})=>world.tools().find(t=>t.name==='nether_cabin_'+name).handler(args,ctx);
const fallback=()=>assert.fail('A status check must never launch a room');
const cfg={enabled:true,port:0};
const stock={wood:17,stone:5,axe:true,pick:false,complete:false,paused:true};
async function wait(check,label,ms=15000) {
  for (const end=Date.now()+ms;Date.now()<end;) {
    if (await check()) return;
    await delay(100);
  }
  assert.fail('Timed out waiting for '+label);
}
async function pair(t,openBrowser=fallback) {
  const world=cabin.create({cfg:{...cfg},openBrowser});
  const fixture=await startPreviewCouncil(world);
  t.after(fixture.stop);
  const {guest}=fixture;
  world.opts.cfg.councilRole='chat-host';
  guest.opts.cfg.councilRole='chat-guest';
  return {...fixture,world};
}

test('idle chat shares sanitized progress without opening a window, borrowing a pet or inviting a model',async t=>{
  const {world,guest,events}=await pair(t);
  world.server.cabin.prefs.homestead={...stock,privateName:'sensitive',lastTrip:{place:'creek',style:'watch',priority:'wood'}};
  const [a,b]=await Promise.all([world.envPromptVars(),guest.envPromptVars()]);
  assert.equal(a['cabin.state'],b['cabin.state']);
  assert.match(a['cabin.state'],/上次存档.*木料 17.*石料 5.*石斧.*竹溪浅滩.*星灯双塔/);
  assert.doesNotMatch(JSON.stringify([a,b]),/sensitive|127\.0\.0\.1|https?:|requestId/);
  assert.equal(world.council.mode,'off');
  assert.equal(guest.server,null);
  assert.equal((await run(guest,'status')).failed,undefined);
  assert.equal((await run(guest,'pause')).failed,true);
  assert.equal(world.active,false);
  assert.equal(world.desktop.owns,false);
  assert.equal((await guest.council.panel('councilReady',{from:'',to:''})).ok,false);
  await assert.rejects(world.council.confer(world.server,['hearth'],()=>{},new AbortController().signal));
  assert.deepEqual(events,[]);
  await world.stop();
  assert.equal(await world.envPromptVars(),null);
  assert.match((await guest.envPromptVars())['cabin.state'],/无法确认/);
});

test('bad arguments, disabled worlds, stowed pets and stale commands never open a window',async t=>{
  let launched=0;
  const world=cabin.create({cfg:{...cfg},openBrowser:()=>{launched++;return false;}});
  t.after(()=>world.stop());
  assert.equal((await run(world,'enter')).failed,true);
  await world.start();
  for (const [name,args] of [['gather',{material:'wood',count:0}],['gather',{material:'wood',count:9}],
    ['build',{style:'custom'}],['build',{place:'__proto__'}],['craft',{tool:'pick',text:'untrusted'}],
    ['play',{game:'run'}],['enter',{action:'pause'}],['pause',null]]) {
    assert.equal((await run(world,name,args)).failed,true);
  }
  assert.equal(cleanCommand({action:'play',game:'read',extra:1}),null);
  assert.equal(cleanResult({ok:true,code:'arbitrary',status:{}}),null);
  const c=new AbortController();
  c.abort();
  assert.equal((await run(world,'enter',{},{signal:c.signal})).failed,true);
  world.desktop.stowed=true;
  assert.match((await run(world,'enter')).text,/唤回/);
  assert.equal(launched,0);
  assert.equal(world.active,false);
  world.desktop.pair.loan={id:'loan'};
  assert.match((await world.envPromptVars())['cabin.state'],/无法确认/);
  assert.equal((await run(world,'enter')).failed,true);
  world.desktop.pair.loan=null;
});

test('an original-stage order is single-use, cancellable, and bound to that visit',async t=>{
  const {world,guest}=await pair(t);
  const server=world.server;
  const stage=()=>{world.active=true;world.receipt={embedded:true,nonce:'from-stage'};server.setActive(true);};
  stage();
  const order=()=>run(guest,'gather',{material:'stone',count:4});
  assert.match((await order()).text,/尚未开工/);
  assert.equal((await order()).failed,true);
  assert.equal((await run(world,'pause')).failed,undefined);
  assert.equal(world.chat.deferred,null);
  assert.match((await order()).text,/尚未开工/);
  const old=server.visit;
  world.leave();
  stage();
  world.chat.attached(server,old);
  assert.equal(world.chat.deferred,null);
  assert.equal(server.commands.pending,undefined);
});

test('World API v6 renders both prompts using the active host template renderer',{
  skip:!process.env.CABIN_HOST_DIR && 'Set CABIN_HOST_DIR to an isolated or read-only Cortico source tree',
},async t=>{
  const {renderWorldEnvPrompt}=await import(pathToFileURL(join(process.env.CABIN_HOST_DIR,'src/core/prefix.ts')));
  const {world,guest}=await pair(t);
  world.server.cabin.prefs.homestead={...stock};
  for (const member of [world,guest]) {
    const prompt=await renderWorldEnvPrompt(member);
    assert.equal(prompt.sourceKey,'worlds.nether-cabin.envPrompt');
    assert.match(prompt.text,/木料 17.*石料 5/);
    assert.doesNotMatch(prompt.text,/\{\{|\}\}|undefined|http:/);
  }
});

test('Edge: chat tools share one real room, deliver wood, make a pick and finish a house',{
  skip:!process.env.DUO_UI_LIB && 'Set DUO_UI_LIB to Playwright',
  timeout:180000,
},async t=>{
  const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser=await chromium.launch({channel:'msedge',headless:true});
  t.after(()=>browser.close());
  const errors=[];
  let opens=0;
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.name));
  const {world,guest,events}=await pair(t,async url=>{
    opens++;
    await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
    await page.goto(url);
    return true;
  });
  const live=()=>world.server.chatStatus();
  const call=async (who,tool,args)=>{
    const result=await run(who,tool,args);
    assert.ok(!result.failed,result.text);
    return result.text;
  };
  assert.match(await call(guest,'gather',{material:'wood',place:'maple',count:3}),/已接单/);
  assert.equal((await run(world,'craft',{tool:'pick'})).failed,true);
  await wait(()=>live()?.stock.wood===3 && live()?.phase==='paused','actual delivery',30000);
  assert.match(await call(guest,'status'),/木料 3.*已交付.*夕照枫谷.*3 份木料/);
  await call(world,'craft',{tool:'pick',place:'creek'});
  await wait(()=>live()?.stock.pick && live()?.phase==='paused','tool made',35000);
  assert.match((await guest.envPromptVars())['cabin.state'],/木料 1.*石料 0.*已交付.*竹溪浅滩.*石镐/);
  assert.equal(live().stock.axe,false);
  await call(guest,'build',{place:'creek',style:'garden',priority:'stone'});
  await wait(()=>live()?.phase==='build','building',75000);
  await wait(()=>live()?.stock.complete && live()?.phase==='complete','completion',35000);
  assert.match(await call(guest,'status'),/已落成.*竹溪浅滩.*草顶小屋/);
  await wait(()=>world.server.cabin.prefs.homestead?.complete,'committed save');
  assert.ok(world.server.cabin.prefs.homestead.axe);
  await call(guest,'play',{game:'four'});
  await wait(()=>live()?.activity?.ply>=1,'first move in the finished house',18000);
  assert.match(await call(world,'status'),/四子棋.*已下 [1-9]/);
  assert.match((await guest.envPromptVars())['cabin.state'],/四子棋.*已下 [1-9]/);
  await call(world,'pause');
  assert.equal(world.server.cabin.prefs.parlor?.last,undefined);
  assert.equal(opens,1);
  assert.equal(guest.server,null);
  assert.deepEqual(events,[]);
  await page.locator('.cabin-return-portal').click();
  await wait(()=>!world.active,'leaving');
  assert.match((await guest.envPromptVars())['cabin.state'],/尚未进屋.*上次落成.*草顶小屋/);
  assert.deepEqual(errors,[]);
});
