import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolveDuoStageDir } from '../scripts/duo-stage.mjs';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { startPreviewCouncil } from '../scripts/preview-council.mjs';
import { startPreviewPair } from '../scripts/preview-pair.mjs';

const stageDir = resolveDuoStageDir({ requireRoom: true });
const skip = stageDir ? false : 'Set DUO_STAGE_DIR to a stage with in-window cabin support';

async function until(check, label) {
  for (const end=Date.now()+14000; Date.now()<end; ) {
    if (check()) return;
    await delay(40);
  }
  assert.fail('Timed out waiting for '+label);
}

// The two consoles, both council participants and the stage are local test doubles
// or fresh Worlds on ephemeral ports. No native launchers, model or user data.
async function setup(t) {
  const attempts=[];
  const blocked = () => { attempts.push('external window'); return false; };
  const world=cabin.create({
    cfg:{enabled:true,port:0}, openBrowser:blocked, launchWindow:blocked, launchDesktop:blocked,
  });
  let pair;
  const council=await startPreviewCouncil(world,{delay:150,stagePort:()=>pair?.stage.actualPort});
  t.after(async()=>{
    try { await pair?.stop(); } finally { await council.stop(); }
  });
  pair=await startPreviewPair({world,stageDir,setConsole:council.setConsole,linked:'auto',test:true});
  await world.refreshLink();
  pair.stage.updatePrefs({global:{twilight:{visible:true,awayHide:false,autoSense:false,openPage:true}}});
  return {...pair,council,attempts,origin:new URL(world.status().openUrl).origin};
}

test('a recalled stage room cannot attach, plan or end the next visit', {skip}, async t=>{
  const {stage,world,council,origin,opened,attempts}=await setup(t);
  const stageOrigin='http://127.0.0.1:'+stage.actualPort;
  const room=()=>fetch(origin+'/stage-room');
  const resolveRoom=nonce=>fetch(stageOrigin+'/api/twilight/cabin-room',{
    method:'POST',headers:{authorization:'Bearer '+stage.authToken,'x-visit-nonce':nonce},
  });
  const send=()=>stage.visitTwilightWorld({worldId:world.id,role:'both',via:'door'});
  assert.equal((await room()).status,403);
  stage.controller={readyState:1,send(){}};
  try {
    const first=await send();
    assert.ok(first.ok && first.visitNonce);
    const oldVisit=world.server.visit;
    assert.equal((await resolveRoom(first.visitNonce)).status,200);
    const html=await room();
    assert.equal(html.status,200);
    assert.ok(html.headers.get('content-security-policy').endsWith('frame-ancestors '+stageOrigin));
    assert.ok((await html.text()).includes(' data-stage-room='));
    assert.ok((await stage.recallTwilightRole({role:'host'},first.visitNonce)).ok);
    assert.equal((await room()).status,403);

    const next=await send();
    assert.ok(next.ok && next.visitNonce!==first.visitNonce);
    assert.equal((await resolveRoom(first.visitNonce)).status,409);
    const headers={'x-cabin-token':world.server.authToken,'x-cabin-visit':String(oldVisit)};
    for (const action of ['enter','council','leave']) {
      const res=await fetch(origin+'/api/cabin/'+action,{method:'POST',headers});
      assert.equal(res.status,409,action);
    }
    await world.webUi().invoke('cabin','leave',[{visitNonce:first.visitNonce}]);
    assert.equal((await resolveRoom(next.visitNonce)).status,200);
    assert.equal(world.status().visitors,2);
    assert.equal(world.server.attached,false);
    assert.equal(council.events.length,0);
    assert.ok((await stage.recallTwilightRole({role:'host'},next.visitNonce)).ok);
    assert.equal(opened.length+attempts.length,0);
  } finally { stage.controller=null; }
});

test('Edge: follow both pets, agree on a home and return in the same stage window', {
  skip:skip || (!process.env.DUO_UI_LIB && 'Set DUO_UI_LIB to Playwright'),
}, async t=>{
  const {stage,providerWorld,world,council,origin,opened,attempts}=await setup(t);
  const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try {
    const entry=providerWorld.stageUrl();
    const allowed=new Set([new URL(entry).origin,origin]);
    const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',reducedMotion:'reduce'});
    let loads=0;
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if (!allowed.has(url.origin)) { attempts.push('unexpected origin'); return route.abort(); }
      if (url.origin===origin && url.pathname==='/stage-room' && route.request().isNavigationRequest()) loads++;
      return route.continue();
    });
    await context.exposeBinding('notePopup',()=>attempts.push('window.open'));
    await context.addInitScript(()=>{ window.open=()=>{ void window.notePopup(); return null; }; });
    const page=await context.newPage();
    page.setDefaultTimeout(14000);
    context.on('page',p=>{ attempts.push('extra page'); void p.close(); });
    page.on('pageerror',err=>attempts.push(err.name));
    assert.equal((await page.goto(entry)).status(),200);
    page.on('framenavigated',frame=>{ if (frame===page.mainFrame()) attempts.push('stage navigated'); });
    await until(()=>stage.stageConnected,'stage controller');
    await stage.stepTwilightWatcher();
    const ready=page.locator('#nether-portal:enabled:not(.entering):not(.awaiting):not(.returning)');
    const iframe=page.locator('iframe#duo-cabin-room');
    const room=page.frameLocator('iframe#duo-cabin-room');
    const layers=hidden=>page.waitForFunction(hidden=>['host','guest'].every(role=>{
      const layer=document.getElementById('layer-'+role);
      if (!layer) return false;
      const style=getComputedStyle(layer);
      const shown=style.visibility!=='hidden' && style.display!=='none' && +style.opacity>0.1 && !!layer.childElementCount;
      return shown!==hidden;
    }),hidden);

    await layers(false);
    await ready.click();
    const waiting=page.locator('#nether-portal.awaiting:enabled');
    await waiting.waitFor();
    await layers(true);
    assert.equal(stage.twilightVisits.size,2);
    assert.ok(world.status().embedded);
    assert.equal(world.server.attached,false);
    assert.equal(await iframe.count(),0);
    assert.equal(loads,0);
    assert.equal(council.events.length,0);
    await waiting.click();
    await page.locator('.duo-cabin-surface.ready').waitFor();
    assert.equal(await iframe.count(),1);
    assert.ok(await iframe.getAttribute('src')===origin+'/stage-room');
    const box=await iframe.boundingBox();
    assert.ok(Math.abs(box.x)<2 && Math.abs(box.y)<2 && Math.abs(box.width-1280)<2 && Math.abs(box.height-720)<2);
    await room.locator('.cabin-pet[data-art=linked]:visible').nth(1).waitFor();
    assert.deepEqual(await room.locator('.cabin-pet-tag:visible').allTextContents(),['青团','紫团']);
    assert.equal(world.server.attached,true);
    const door=room.locator('.cabin-return-portal');
    await door.focus();
    await page.keyboard.press('h');
    await room.locator('.council-route').waitFor();
    assert.equal(await room.locator('.council-mode[data-mode=demo]').count(),1);
    assert.equal(await room.locator('.council-card[data-choice=chosen]').getAttribute('data-place'),'creek');
    assert.deepEqual(council.events.map(e=>e.role),['host','guest','host']);
    await door.click();
    await until(()=>!stage.twilightVisits.size && !world.status().active &&
      !stage.twilightAway.host && !stage.twilightAway.guest,'both pets returning');
    await page.locator('.duo-cabin-surface').waitFor({state:'detached'});
    await ready.waitFor();
    await layers(false);
    assert.equal(await iframe.count(),0);
    assert.equal(stage.pendingTwilightOpens.size,0);
    assert.equal(loads,1);
    assert.ok(stage.stageConnected && page.url()===entry);
    assert.equal(opened.length,0);
    assert.deepEqual(attempts,[]);
    assert.deepEqual(world.server.cabin.prefs.homestead.plan,{place:'creek',style:'garden',priority:'stone'});
  } finally { await browser.close(); }
});

test('Edge: a chat job travels via the stage, runs after follow and returns without a second window',{
  skip:skip || (!process.env.DUO_UI_LIB && 'Set DUO_UI_LIB to Playwright'),
},async t=>{
  const {stage,providerWorld,world,council,origin,opened,attempts}=await setup(t);
  const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try {
    const entry=providerWorld.stageUrl();
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const allowed=new Set([new URL(entry).origin,origin]);
    await page.route('**/*',route=>allowed.has(new URL(route.request().url()).origin)?route.continue():route.abort());
    page.on('pageerror',e=>attempts.push(e.name));
    await page.goto(entry);
    await until(()=>stage.stageConnected,'stage connection');
    await stage.stepTwilightWatcher();
    await page.locator('#nether-portal:enabled:not(.awaiting)').waitFor();
    const use=(who,action,args={})=>who.tools().find(t=>t.name==='nether_cabin_'+action).handler(args,{});
    const sent=await use(council.guest,'gather',{material:'wood',count:2});
    assert.match(sent.text,/尚未开工/);
    assert.equal(world.server.attached,false);
    assert.equal(stage.twilightVisits.size,2);
    await page.locator('#nether-portal.awaiting:enabled').click();
    await page.locator('.duo-cabin-surface.ready').waitFor();
    const room=page.frameLocator('#duo-cabin-room');
    await room.locator('.cabin-home-board').waitFor();
    assert.equal(world.chat.deferred,null);
    assert.match((await use(world,'pause')).text,/已暂停/);
    await room.locator('.cabin-return-portal').click();
    await until(()=>!stage.twilightVisits.size && !world.active,'return');
    assert.equal(page.url(),entry);
    assert.deepEqual(council.events,[]);
    assert.equal(opened.length+attempts.length,0);
  } finally {await browser.close();}
});
