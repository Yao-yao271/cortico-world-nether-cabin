import { test } from 'node:test';
import {enterRoom} from './enter-room.mjs';
import assert from 'node:assert/strict';
import { startPreviewPair } from '../scripts/preview-pair.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { resolveDuoStageDir } from '../scripts/duo-stage.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const stageDir = resolveDuoStageDir();
const inStage = !!stageDir && fs.existsSync(path.join(stageDir, 'web', 'cabin-view.js'));
const linkedSkip = stageDir
  ? false
  : 'Set DUO_STAGE_DIR to cortico-world-duo-stage to run cross-world linkage tests';

let DuoStageWorld;
if (stageDir) {
  ({ DuoStageWorld } = await import(pathToFileURL(path.join(stageDir, 'dist', 'world.js')).href));
}

function temporaryHome(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-preview-'));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const setConsole = (port) => fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ web: { port } }));
  const world = cabin.create({ dataDir, botName: '青团', cfg: { port: 0, enabled: true } });
  context.after(async () => {
    await world.stop();
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('cabin-preview-')) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  return { world, setConsole };
}

async function pair(context, linked = false, mini = false) {
  const { world, setConsole } = temporaryHome(context);
  await world.start();
  const demo = await startPreviewPair({
    world, stageDir, setConsole, linked, test:true,
    native:mini ? undefined : process.env.COOPANION_DESKTOP_PET_WEB,
  });
  context.after(demo.stop);
  return demo;
}

for (const pollInside of [true, false]) {
  test(
    'host-only cabin returns to stage when leaving ' + (pollInside ? 'during suppression' : 'before the first poll'),
    { skip: linkedSkip },
    async (context) => {
      const { world, stage, opened } = await pair(context);
      const visit = await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
      assert.equal(visit.ok, true, visit.reason);
      assert.deepEqual(visit.roles, ['host']);
      assert.deepEqual(opened, inStage ? [] : [['host', world.status().openUrl]]);
      assert.equal(world.status().active, true);
      assert.equal(stage.twilightAway.host?.worldId, world.id);
      if (pollInside) await stage.stepTwilightWatcher();
      assert.equal(stage.twilightAway.host?.worldId, world.id);
      const result = await fetch(new URL('/api/cabin/leave', world.status().openUrl), {
        method: 'POST',
        headers: { authorization: 'Bearer ' + world.server.authToken },
      });
      assert.equal(result.status, 200);
      assert.equal(world.status().active, false);
      await stage.stepTwilightWatcher();
      assert.equal(stage.twilightAway.host?.worldId, undefined);
      assert.equal(opened.length, inStage ? 0 : 1);
    },
  );
}

test('manual recall calls the real cabin panel and leaves the local service ready', { skip: linkedSkip }, async (context) => {
  const { stage, world } = await pair(context);
  await stage.visitTwilightWorld({ worldId: world.id });
  assert.equal(world.status().active, true);
  assert.equal((await stage.recallTwilightRole({ role: 'host' })).ok, true);
  assert.equal(world.status().active, false);
  assert.equal(world.status().running, true);
});

async function meta(world) {
  const response = await fetch(new URL('/api/cabin-meta', world.status().openUrl), {
    headers: { authorization: 'Bearer ' + world.server.authToken },
  });
  assert.equal(response.status, 200);
  return response.json();
}

test('one host cabin takes both current visitors, forgets them on exit, and recalls both', { skip: linkedSkip }, async (context) => {
  const { world, stage, opened } = await pair(context, true);
  const visit = await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
  assert.deepEqual(visit.roles, ['host', 'guest']);
  assert.deepEqual(opened, inStage ? [] : [['host', world.status().openUrl]]);
  assert.equal(stage.cabinVisitors, null);
  const room = await meta(world);
  assert.equal(room.source, 'duo-stage');
  assert.equal(room.defaultDuo, true);
  assert.equal(room.pets.host.name, '青团');
  assert.equal(room.pets.guest.name, '紫团');
  assert.ok(room.pets.host.art && room.pets.guest.art);
  assert.doesNotMatch(JSON.stringify(room), /not-for-the-cabin|consoleUrl|pairingCode|authToken/);
  assert.equal(stage.twilightAway.guest?.worldId, world.id);
  world.leave();
  await stage.stepTwilightWatcher();
  assert.deepEqual(stage.twilightAway, { host: null, guest: null });
  assert.equal((await meta(world)).source, 'cabin');
  await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
  const stale = await fetch(new URL('/api/cabin/leave', world.status().openUrl), {
    method: 'POST',
    headers: { authorization: 'Bearer ' + world.server.authToken, 'x-cabin-visit': String(room.visit) },
  });
  assert.equal(stale.status, 409);
  assert.equal(world.status().active, true);
  assert.deepEqual((await stage.recallTwilightRole({ role: 'guest' })).roles, ['host', 'guest']);
  assert.equal(world.status().active, false);
});

test('host-only, disconnected guest and solo mode never bring an invented companion', { skip: linkedSkip }, async (context) => {
  const { world, stage } = await pair(context, true);
  for (const mode of ['host', 'disconnected', 'solo']) {
    stage.slots.guest.connected = mode !== 'disconnected';
    stage.setSolo(mode === 'solo');
    const visit = await stage.visitTwilightWorld({ worldId: world.id, role: mode === 'host' ? 'host' : 'both' });
    assert.deepEqual(visit.roles, ['host']);
    const room = await meta(world);
    assert.equal(room.source, 'duo-stage');
    assert.equal(room.defaultDuo, false);
    assert.equal(room.pets.guest.art, undefined);
    await stage.recallTwilightRole({ role: 'host' });
  }
});

async function preview(context, world) {
  const { chromium } = createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  context.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'zh-CN' });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.name));
  await page.addInitScript(()=>{
    // The iframe viewport and its logical drawing bounds must agree. A
    // minimum of 224 alone misses a native rig clipped just below its head.
    addEventListener('message',event=>{
      if(event.source===parent && event.data?.t==='init'){
        const {W,H}=event.data.bounds;
        window.cabinDrawingSize={W,H};
      }
    });
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(new URL(response.url()).pathname + ' ' + response.status());
  });
  const checks = new URL('../checks/', import.meta.url);
  fs.mkdirSync(checks, { recursive: true });
  const capture = async (name, clip) => {
    fs.writeFileSync(new URL(name + '.png', checks), await page.screenshot({ clip, scale: clip ? 'device' : 'css' }));
  };
  await page.goto(world.status().openUrl);
  await enterRoom(page);
  await page.locator('.cabin-block').first().waitFor();
  await page.waitForFunction(() => !document.querySelector('.cabin-pet[data-art=loading]'));
  for (const frame of page.frames().slice(1)) {
    assert.ok(await frame.evaluate(() => {
      const {W,H}=window.cabinDrawingSize || {W:224,H:224};
      return innerWidth>=W-1 && innerHeight>=H-1;
    }), 'clipped figure on high-DPI display');
  }
  assert.deepEqual(errors, []);
  return { page, capture, errors };
}

test(
  'Edge: native desktop figure on direct entry',
  { skip: !process.env.CABIN_NATIVE_CONSOLE_PORT || !process.env.DUO_UI_LIB },
  async (context) => {
    const { world, setConsole } = temporaryHome(context);
    setConsole(Number(process.env.CABIN_NATIVE_CONSOLE_PORT));
    await world.start();
    const info = await meta(world);
    assert.equal(info.source, 'desktop-pet');
    const { page, capture } = await preview(context, world);
    assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(), 1);
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isHidden());
    assert.equal(await page.locator('#cabin-arrival').textContent(), '来自原生桌宠');
    await capture('native-visit');
  },
);

test(
  'Edge: stage visitors use the real rigs, sleep and return through the same door',
  { skip: linkedSkip || !process.env.DUO_UI_LIB || !process.env.COOPANION_DESKTOP_PET_WEB },
  async (context) => {
    const { world, stage } = await pair(context, true);
    await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
    const seed = await fetch(new URL('/api/cabin-state', world.status().openUrl), {
      method: 'POST',
      headers: { authorization: 'Bearer ' + world.server.authToken },
      body: JSON.stringify({
        op: 'saveLayout',
        prefs: { autoBuild: false },
        layout: {
          cols: 22,
          blocks: [{ type: 'bed', col: 11, row: 0, layer: 'fg', state: { facing: 'left' } }],
        },
      }),
    });
    assert.equal(seed.status, 200);
    const { page, capture, errors } = await preview(context, world);
    assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(), 2);
    assert.equal(await page.locator('#cabin-arrival').textContent(), '来自猫和肥鱼');
    assert.deepEqual(await page.locator('.cabin-pet-tag').allTextContents(), ['青团', '紫团']);
    const frames = await page
      .locator('.cabin-figure iframe')
      .evaluateAll((nodes) => nodes.map((node) => new URL(node.src).searchParams.get('pack')));
    assert.deepEqual(frames, ['kitten', 'whale']);
    assert.equal((await meta(world)).pets.guest.art.scheme, 'deepseek-cape');
    await capture('stage-visit');
    const box = await page.locator('[data-block-type=bed]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6);
    await page.locator('.cabin-pet[data-role=host][data-pose=sleep]').waitFor();
    await page.waitForTimeout(1000);
    await capture('stage-single', { x: box.x - 110, y: box.y - 120, width: 326, height: 218 });
    await page.mouse.click(box.x + box.width - 8, box.y + box.height - 6);
    await page.locator('.cabin-bed-blanket[data-shared=true]').waitFor();
    await page.mouse.move(200, 250);
    await page.waitForTimeout(1100);
    await capture('stage-quilt', { x: box.x - 110, y: box.y - 120, width: 326, height: 218 });
    assert.equal(await page.locator('.cabin-pet[data-art=linked][data-pose=sleep]').count(), 2);
    await page.locator('#btn-toggle-duo').click();
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isHidden());
    await page.locator('#btn-toggle-duo').click();
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isVisible());
    await page.locator('.cabin-return-portal').click();
    await page.locator('#cabin-leave-overlay').waitFor();
    await stage.stepTwilightWatcher();
    assert.deepEqual(stage.twilightAway, { host: null, guest: null });
    assert.equal(await page.locator('iframe').count(), 0);
    assert.doesNotMatch(fs.readFileSync(world.server.cabinFile, 'utf8'), /青团|紫团|figure-frame|scheme/);
    await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
    await page.reload();
    await page.locator('.cabin-pet[data-role=guest][data-art=linked]').waitFor();
    await stage.recallTwilightRole({ role: 'guest' });
    await page.locator('#cabin-leave-overlay').waitFor();
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(world.status().active, false);
    assert.deepEqual(errors, []);
  },
);

// A stride already moves the outer pet. Applying a late sandbox coordinate to
// its iframe caused intermittent 200+ px jumps, even with a smooth outer path.
async function observeFrames(page) {
  return page.evaluateHandle(()=>{
    const frames=[...document.querySelectorAll('.cabin-figure iframe')];
    let max=0;
    const sample=()=>{
      for(const f of frames) max=Math.max(max,Math.abs(parseFloat(f.style.translate)||0));
    };
    const observer=new MutationObserver(sample);
    for (const f of frames) observer.observe(f,{attributes:true,attributeFilter:['style']});
    sample();
    return ()=>{sample();observer.disconnect();return {max,count:frames.length};};
  });
}
async function checkFrames(handle) {
  const {max,count}=await handle.evaluate(stop=>stop());
  await handle.dispose();
  assert.equal(count,2);
  assert.ok(max<12,'unexpected double displacement of '+max+' px');
}

async function setWalkingTargets(world) {
  const seed = await fetch(new URL('/api/cabin-state', world.status().openUrl), {
    method:'POST', headers:{authorization:'Bearer ' + world.server.authToken},
    body:JSON.stringify({op:'saveLayout', prefs:{autoBuild:false}, layout:{
      cols:30, blocks:[2,28].map(col => ({type:'cushion', col, row:0, layer:'fg', state:{}})),
    }}),
  });
  assert.equal(seed.status,200);
}

// Inspect only presented frames. The SVG pack exposes articulated legs. The
// cape is a WebGL rig, so sample the width of the lowest four rows of boots.
function watchStride() {
  let starts=0, stops=0, visible=0, anchor;
  const ankles=[], soles=[];
  const canvas=document.querySelector('canvas');
  const copy=document.createElement('canvas');
  copy.width=copy.height=128;
  const ctx=canvas && copy.getContext('2d',{willReadFrequently:true});
  function read(event) {
    if(event.source!==parent)return;
    const m=event.data;
    if(m?.t==='walk')starts++;
    if(m?.t==='stop-walk')stops++;
    if(!starts || stops || m?.t!=='tick' || !m.draw)return;
    const group=document.querySelector('svg.kit>g');
    const x=group?.transform.baseVal.getItem(0).matrix.e;
    anchor??=x;
    if(Math.abs(x-anchor)>.5)anchor=Infinity;
    visible++;
    const legs=document.querySelectorAll('[data-part^="leg-"]');
    if(legs.length===2) {
      const [a,b]=Array.from(legs,leg=>leg.getScreenCTM());
      ankles.push(a.b/a.a-b.b/b.a);
    }
    if(ctx && visible%3===1) {
      ctx.clearRect(0,0,128,128);
      ctx.drawImage(canvas,0,0,128,128);
      const data=ctx.getImageData(32,96,64,32).data;
      let left=64,right=-1,rows=0;
      for(let y=31;y>=0 && rows<4;y--){
        let filled=false;
        for(let x=0;x<64;x++)if(data[(64*y+x)*4+3]>=128){
          left=Math.min(left,x);right=Math.max(right,x);filled=true;
        }
        if(filled)rows++;
      }
      if(rows===4)soles.push(right-left);
    }
  }
  addEventListener('message',read);
  return ()=>{removeEventListener('message',read);return {starts,stops,visible,anchor,ankles,soles};};
}

test('Edge: the two dressed visitors hold a continuous stride with visible leg and boot travel', {
  skip: linkedSkip || !process.env.DUO_UI_LIB || !process.env.COOPANION_DESKTOP_PET_WEB,
}, async context => {
  const {world,stage}=await pair(context,true);
  await stage.visitTwilightWorld({worldId:world.id,role:'both'});
  await setWalkingTargets(world);
  const {page,errors}=await preview(context,world);
  assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(),2);
  const probes=await Promise.all(['kitten','whale'].map(id=>
    page.frames().find(f=>new URL(f.url()).searchParams.get('pack')===id).evaluateHandle(watchStride)));
  const cushions=page.locator('[data-block-type=cushion]');
  await cushions.first().click();
  await cushions.last().click();
  await page.locator('.cabin-pet[data-pose=sit]').nth(1).waitFor({timeout:14000});
  const [a,b]=await Promise.all(probes.map(p=>p.evaluate(read=>read())));
  for(const trip of [a,b]) {
    assert.equal(trip.starts,1,'do not reset acceleration between steps');
    assert.equal(trip.stops,1);
    assert.ok(trip.visible>12 && Number.isFinite(trip.anchor),'feet moved without a second translation');
  }
  assert.ok(Math.min(...a.ankles)<-.5 && Math.max(...a.ankles)>.5,'both legs must swing past the hip');
  assert.ok(Math.max(...b.soles)-Math.min(...b.soles)>16,'cape boots must separate and cross');
  assert.deepEqual(errors,[]);
});

test('Edge: changed visitors alternate their feet, stop on seats and interrupt a run on drag', {
  skip: linkedSkip || !process.env.DUO_UI_LIB || !process.env.COOPANION_DESKTOP_PET_WEB,
}, async context => {
  const { world, stage } = await pair(context, true);
  const visit = () => stage.visitTwilightWorld({worldId:world.id, role:'both'});
  await visit();
  const before = await meta(world);
  assert.deepEqual([before.pets.host.figure, before.pets.guest.figure], ['kitten','whale']);
  await stage.recallTwilightRole({role:'host'});
  // Swap both slots on the mock stage. The room must fetch the new packs.
  for (const [role,figure] of [['host','coo'],['guest','kitten']]) {
    Object.assign(stage.slots[role], {figure, scheme:'original', skin:{figure}});
  }
  await visit();
  await setWalkingTargets(world);
  const {page, errors} = await preview(context,world);
  const rig = id => page.frames().find(f => new URL(f.url()).searchParams.get('pack') === id);
  const coo = rig('coo'), kitten = rig('kitten');
  assert.ok(coo && kitten);
  const measure=await observeFrames(page);
  const cushions = page.locator('[data-block-type=cushion]');
  await cushions.first().click();
  await cushions.last().click();
  // Observe actual opposite foot lifts and leg angles inside the sandbox.
  // Translating or bouncing the outer element alone cannot satisfy this.
  for (const sign of [1,-1]) {
    await Promise.all([
      coo.waitForFunction(sign => {
        const [a,b] = Array.from(document.querySelectorAll('g.ink[stroke-linecap=round] > path'),
          path => path.getPointAtLength(path.getTotalLength()).y);
        return sign * (a-b) > 2;
      }, sign),
      kitten.waitForFunction(sign => {
        const [a,b] = Array.from(document.querySelectorAll('[data-part^="leg-"]'),
          leg => leg.getScreenCTM().b);
        return sign * (a-b) > 0.005;
      }, sign),
    ]);
  }
  await page.locator('.cabin-pet[data-pose=sit]').nth(1).waitFor();
  await page.waitForFunction(() => !document.querySelector('.cabin-figure.stepping'));
  await checkFrames(measure);
  await page.locator('#btn-company').click();
  await page.locator('[data-action=company-meet]').click();
  const runner = page.locator('.cabin-pet[data-role=guest]');
  await runner.locator('.cabin-figure.stepping').waitFor();
  assert.ok(await runner.evaluate(el => el.classList.contains('running')));
  const box = await runner.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x,box.y-80,{steps:3});
  await page.locator('.cabin-pet.dragging').waitFor();
  await page.waitForFunction(() => !document.querySelector('.cabin-figure.stepping, .cabin-pet.running'));
  await page.mouse.up();
  assert.deepEqual(errors,[]);
});

const autoSkip = linkedSkip || (!new DuoStageWorld({cfg:{role:'host'}}).webUi().panels[0].getMethods.includes('cabinLink')
  && 'Installed stage only supports one-way visits');

async function until(condition, wait = 3500) {
  const end = Date.now() + wait;
  while (!condition() && Date.now() < end) await new Promise(r => setTimeout(r, 50));
  assert.ok(condition());
}

test('direct panel entry uses the stage once, keeps the room open with default awayHide off, and rejects old receipts',
  { skip:autoSkip }, async context => {
    const { stage, world, opened, enabled } = await pair(context, 'auto');
    const invoke = (method, ...args) => world.webUi().invoke('cabin', method, args);
    stage.updatePrefs({global:{twilight:{awayHide:false, autoSense:false}}});
    const status = await invoke('refresh');
    assert.equal(status.mode, 'linked');
    assert.equal(status.stowOwner, 'twilight');
    assert.equal((await invoke('open',{launch:false})).visitors,2);
    const room = await meta(world);
    assert.equal(room.source,'duo-stage');
    assert.deepEqual(opened,[]);
    assert.equal(stage.twilightAway.host.worldId,world.id);
    const first = stage.twilightAway.guest.visitNonce;
    await invoke('open',{launch:false});
    assert.equal((await meta(world)).visit,room.visit);
    stage.updatePrefs({global:{twilight:{visible:true}}});
    assert.equal(stage.twilightAway.host.visitNonce, first);
    assert.equal(world.status().active,true);
    await invoke('leave');
    await until(() => !stage.twilightVisits.size && !stage.twilightBusy.size);
    await invoke('open',{launch:false});
    assert.notEqual(stage.twilightAway.host.visitNonce,first);
    await invoke('leave',{visitNonce:first});
    assert.equal(world.status().active,true);
    await stage.recallTwilightRole({role:'guest'});
    assert.equal(world.status().active,false);
    enabled.stage = false;
    assert.equal((await invoke('refresh')).stowOwner, 'nether');
    enabled.stage = true;
    assert.equal((await invoke('refresh')).stowOwner, 'twilight');
    await assert.rejects(world.desktopAction('stow'),/不能收容/);
    enabled.cabin = false;
    await stage.stepTwilightWatcher();
    assert.equal(stage.stateSnapshot().cabinDoor,false);
    enabled.cabin = true;
    await stage.stepTwilightWatcher();
    assert.equal(stage.stateSnapshot().cabinDoor,true);
  });

test('a solo guest visit uses the guest figure in the first position without a duplicate host',
  {skip:autoSkip}, async context => {
    const {world,stage} = await pair(context,'auto');
    const result = await stage.visitTwilightWorld({worldId:world.id,role:'guest'});
    assert.deepEqual(result.roles,['guest']);
    const room = await meta(world);
    assert.equal(room.pets.host.name,'紫团');
    assert.equal(room.defaultDuo,false);
    assert.equal(stage.twilightAway.host,null);
    await stage.recallTwilightRole({role:'guest'});
  });

test('Edge: recalling a pair mid-rescue leaves both in the original stage, without late repairs',
  {skip:autoSkip || !inStage || !process.env.DUO_UI_LIB}, async context=>{
    const {stage,world,providerWorld,opened}=await pair(context,'auto');
    stage.updatePrefs({global:{twilight:{visible:true,awayHide:false,autoSense:false,openPage:true}}});
    const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
    const browser=await chromium.launch({channel:'msedge',headless:true});
    context.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.name));
    const trail=()=>world.server.cabin.prefs.trail;
    const s=newTrail();
    s.scene='mine';s.zone=2;s.mine.depth=1;s.mine.hits=[1,2,2,0,0,0,0,0,0];
    s.host.bag.wood=s.guest.bag.wood=2;
    world.server.cabin.prefs.trail=s;
    await page.addInitScript(()=>{if(location.pathname==='/stage-room')Math.random=()=>.001;});
    await page.goto(providerWorld.stageUrl());
    await until(()=>stage.stageConnected,8000);
    await stage.stepTwilightWatcher();
    const door=page.locator('#nether-portal:enabled:not(.awaiting):not(.entering):not(.returning)');
    const iframe=page.locator('iframe#duo-cabin-room');
    const room=page.frameLocator('iframe#duo-cabin-room');
    const enter=async()=>{
      await door.click();
      await page.locator('#nether-portal.awaiting:enabled').click();
      await page.locator('.duo-cabin-surface.ready').waitFor();
      await room.locator('#stage-root[data-scene=mine]').waitFor();
      assert.equal(await iframe.count(),1);
      assert.equal(stage.twilightVisits.size,2);
    };
    await enter();
    await room.locator('.mine-line').waitFor();
    assert.equal(await room.locator('.cabin-pet:visible').count(),2);
    await until(()=>world.server.chatStatus()?.trail?.cooperation==='rescue');
    assert.equal(trail().team.incident.repaired,false);
    await stage.recallTwilightRole({role:'host'});
    await iframe.waitFor({state:'detached'});
    await until(()=>!world.active && !stage.twilightVisits.size);
    await door.waitFor();
    assert.equal(stage.twilightAway.host,null);
    assert.equal(stage.twilightAway.guest,null);
    await enter();
    await room.locator('[data-trail=auto][aria-pressed=true]').click();
    await until(()=>!world.server.cabin.prefs.autoBuild);
    assert.equal(await room.locator('.mine-line,.mine-shaft,.cabin-pet.airborne').count(),0);
    assert.equal(trail().team.rescues,0);
    assert.equal(trail().host.bag.wood+trail().guest.bag.wood,4);
    await room.locator('.cabin-return-portal').click();
    await iframe.waitFor({state:'detached'});
    await until(()=>!stage.twilightVisits.size);
    assert.deepEqual(opened,[]);
    assert.deepEqual(errors,[]);
  });

test('Edge: original stage window recalls both visitors during the arcade camera move',
  {skip:autoSkip || !inStage || !process.env.DUO_UI_LIB}, async context=>{
    const {stage,world,providerWorld,opened}=await pair(context,'auto');
    stage.updatePrefs({global:{twilight:{visible:true,awayHide:false,autoSense:false,openPage:true}}});
    Object.assign(world.server.cabin.prefs,{autoBuild:false,trail:{...newTrail(),scene:'cabin'}});
    const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
    const browser=await chromium.launch({channel:'msedge',headless:true});
    context.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.name));
    await page.goto(providerWorld.stageUrl());
    await until(()=>stage.stageConnected,8000);
    await stage.stepTwilightWatcher();
    const door=page.locator('#nether-portal:enabled:not(.awaiting):not(.entering):not(.returning)');
    const frame=page.locator('iframe#duo-cabin-room');
    const room=page.frameLocator('iframe#duo-cabin-room');
    const enter=async()=>{
      await door.click();
      await page.locator('#nether-portal.awaiting:enabled').click();
      await page.locator('.duo-cabin-surface.ready').waitFor();
      await room.locator('#stage-root[data-scene=cabin]').waitFor();
      await room.locator('.cabin-pet:visible').nth(1).waitFor();
      assert.equal(await frame.count(),1);
      assert.equal(stage.twilightVisits.size,2);
    };
    await enter();
    await room.locator('[data-action=parlor]').click();
    await room.locator('[data-action=lounge-hall]').click();
    await room.locator('.cabin-hall[data-phase=browse]').waitFor();
    assert.equal(await room.locator('.cabin-pet:visible').count(),2);
    assert.deepEqual(opened,[]);
    await room.locator('[data-action=hall-play]').click();
    await room.locator('.cabin-hall[data-phase=zoom]').waitFor();
    assert.equal(await frame.count(),1);
    await stage.recallTwilightRole({role:'host'});
    await frame.waitFor({state:'detached'});
    await until(()=>!world.active && !stage.twilightVisits.size);
    assert.equal(stage.twilightAway.host,null);
    assert.equal(stage.twilightAway.guest,null);
    await enter();
    assert.equal(await room.locator('.cabin-hall,.cabin-arcade,.hall-kiosk,.cabin-pet[style*="--arc-"]').count(),0);
    assert.equal(world.server.cabin.prefs.parlor?.arcade,undefined);
    await room.locator('.cabin-return-portal').click();
    await frame.waitFor({state:'detached'});
    await until(()=>!stage.twilightVisits.size);
    assert.deepEqual(opened,[]);
    assert.deepEqual(errors,[]);
  });

test('Edge: actual stage door, shared visit, room return, Twilight-only stow and live disable',
  {skip:autoSkip || !process.env.DUO_UI_LIB}, async context => {
    const {stage,world,providerWorld,enabled,opened} = await pair(context,'auto');
    stage.updatePrefs({global:{twilight:{visible:true, awayHide:false,autoSense:false,openPage:true}}});
    const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
    const browser=await chromium.launch({channel:'msedge',headless:true});
    context.after(()=>browser.close());
    const pages=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',reducedMotion:'reduce'});
    const page=await pages.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(10000);
    const url = providerWorld.stageUrl();
    const response = await page.goto(url);
    assert.equal(response.status(),200);
    await until(()=>stage.stageConnected,8000);
    await stage.stepTwilightWatcher();
    const door = page.locator('#nether-portal');
    await door.waitFor();
    await page.waitForFunction(()=>!document.getElementById('nether-portal')?.disabled);
    assert.equal(await door.getByText(/收容|收起/).count(),0);
    const checks = new URL('../checks/',import.meta.url);
    fs.mkdirSync(checks,{recursive:true});
    await page.locator('.twilight-portal').click();
    await page.locator('.twilight-picker').getByText('一键收容').waitFor();
    await page.waitForTimeout(400);
    fs.writeFileSync(new URL('two-doors.png',checks),await page.screenshot());
    await page.keyboard.press('Escape');
    await door.click();
    const waiting = page.locator('#nether-portal.awaiting:enabled');
    const ready = page.locator('#nether-portal:enabled:not(.awaiting):not(.entering):not(.returning)');
    const frame = page.locator('iframe#duo-cabin-room');
    let room;
    if (inStage) {
      await waiting.waitFor();
      assert.deepEqual(opened,[]);
      assert.equal(await frame.count(),0);
      await waiting.click();
      await page.locator('.duo-cabin-surface.ready').waitFor();
      room = page.frameLocator('iframe#duo-cabin-room');
    } else {
      await until(()=>opened.length > 0 || errors.length,15000);
      assert.deepEqual(opened,[['host',world.status().openUrl]]);
      room=await pages.newPage();
      room.on('pageerror',err=>errors.push(err.message));
      await room.goto(opened[0][1]);
    }
    assert.deepEqual(errors,[]);
    assert.equal((await meta(world)).source,'duo-stage');
    assert.equal(stage.twilightVisits.size,2);
    if (inStage) {
      const trail=()=>world.server.cabin.prefs.trail;
      await room.locator('#stage-root[data-scene=plain]').waitFor();
      if (world.server.cabin.prefs.autoBuild!==false) {
        await room.locator('.trip-menu [data-trail=auto]').click();
        await until(()=>world.server.cabin.prefs.autoBuild===false);
      }
      const walkTo=async zone=>{
        await room.locator('[data-trail=go-'+zone+']').click();
        await until(()=>trail()?.zone===zone,9000);
        await room.locator('.cabin-pet:is(.walking,.running)').first().waitFor({state:'hidden'});
      };
      await walkTo(1);
      await room.locator('[data-farm=sow-carrot]').click();
      await room.locator('[data-farm=water-carrot]').waitFor();
      await walkTo(2);
      await room.locator('[data-horizon=mine]').click();
      await room.locator('#stage-root[data-scene=mine]:not(.trip-transition)').waitFor();
      await room.locator('[data-mine=vein-0-0]').click();
      await until(()=>trail()?.host.bag.stone===2,8000);
      assert.equal(await frame.count(),1);
      assert.equal(stage.twilightVisits.size,2);
      assert.deepEqual(opened,[]);
      fs.writeFileSync(new URL('mine-original-window.png',checks),await page.screenshot());
      await room.locator('[data-mine=exit]').click();
      await room.locator('#stage-root[data-scene=plain]:not(.trip-transition)').waitFor();
      await walkTo(0);
    }
    await enterRoom(room);
    await room.locator('.cabin-block').first().waitFor();
    await page.waitForTimeout(1300);
    assert.equal(world.status().active,true);
    if (inStage) {
      await room.locator('[data-action=parlor]').click();
      await room.locator('[data-action=lounge-volley]').click();
      await room.locator('.cabin-arcade[data-kind=volley][data-phase=play]').waitFor();
      assert.equal(await frame.count(),1);
      assert.equal(stage.twilightVisits.size,2);
      assert.deepEqual(opened,[]);
      fs.writeFileSync(new URL('arcade-original-window.png',checks),await page.screenshot());
      await page.keyboard.press('Escape');
      await room.locator('.cabin-arcade').waitFor({state:'detached'});
      await room.locator('.cabin-hall').waitFor({state:'detached'});
      assert.equal(await frame.count(),1);
      assert.equal(world.server.cabin.prefs.parlor?.arcade,undefined);
        await room.locator('[data-action=parlor]').click();
        await room.locator('[data-action=lounge-paint]').click();
        await room.locator('.cabin-arcade[data-kind=paint][data-phase=play]').waitFor();
        assert.equal(await frame.count(),1);
        assert.equal(stage.twilightVisits.size,2);
        assert.deepEqual(opened,[]);
        await page.keyboard.press('Escape');
        await room.locator('.cabin-arcade').waitFor({state:'detached'});
        await room.locator('.cabin-hall').waitFor({state:'detached'});
        assert.equal(world.server.cabin.prefs.parlor?.arcade,undefined);
      await room.locator('[data-action=parlor]').click();
      await room.locator('[data-action=lounge-gomoku]').click();
      await room.locator('.cabin-parlor-live[data-ply="2"]').waitFor();
      assert.equal(await room.locator('.cabin-pet[data-pose=sit]:visible').count(),2);
      assert.equal(await frame.count(),1);
      assert.deepEqual(opened,[]);
      fs.writeFileSync(new URL('parlor-original-window.png',checks),await page.screenshot());
    }
    await room.locator('.cabin-return-portal').click();
    if (inStage) await frame.waitFor({state:'detached'});
    else {
      await room.locator('#cabin-leave-overlay').waitFor();
      await room.close();
      await page.bringToFront();
    }
    await stage.stepTwilightWatcher();
    await until(()=>!stage.twilightVisits.size);
    await ready.waitFor();
    assert.equal(world.server.cabin.prefs.parlor?.last,undefined);
    const doorBox = await door.boundingBox();
    const movedX = inStage ? 460 : 280;
    await page.mouse.move(doorBox.x+40,doorBox.y+50);
    await page.mouse.down();
    await page.mouse.move(movedX,doorBox.y+50,{steps:7});
    await page.mouse.up();
    assert.ok(Math.abs((await door.boundingBox()).x+40-movedX)<3);
    assert.equal(world.status().active,false);
    // No delay between a drop and the visit, or between recall and the next
    // drag. The figure lives in another frame and its pose may arrive late.
    for (let pass=0;pass<(inStage?3:1);pass++) {
      const from=pass?movedX:doorBox.x+40;
      if (inStage) await until(()=>Math.abs(1280*stage.poses.host.x-from)<130);
      await page.mouse.move(1280*stage.poses.host.x,636);
      await page.mouse.down();
      await page.mouse.move(movedX,doorBox.y+50,{steps:16});
      await page.locator('#nether-portal.near').waitFor();
      await page.mouse.up();
      if (inStage) await waiting.waitFor();
      else await until(()=>opened.length===2 || errors.length,15000);
      assert.equal(stage.twilightVisits.size,2);
      await page.waitForFunction(()=>!document.getElementById('nether-portal')?.disabled);
      await door.click({button:inStage?'right':'left'});
      await until(()=>!world.status().active && !stage.twilightVisits.size);
      await ready.waitFor();
    }
    if (inStage) assert.deepEqual(opened,[]);
    await page.locator('.twilight-portal').click();
    await page.locator('.twilight-picker').getByText('一键收容').click();
    await door.waitFor({state:'hidden'});
    await until(()=>stage.portalState.stowed);
    assert.equal((await world.refreshLink()).stowed,true);
    await assert.rejects(world.enter(), /暮色传送门/);
    assert.equal(world.status().active,false);
    stage.sendPortalCommand('recall');
    await door.waitFor();
    await until(()=>!stage.isPortalIsolated());
    assert.equal((await world.refreshLink()).stowed,false);
    enabled.cabin=false;
    await stage.stepTwilightWatcher();
    await door.waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
  });

test('a recalled room cannot be reopened by a late stage splash', {skip:autoSkip}, async context => {
  const {stage,world,opened} = await pair(context,'auto');
  stage.controller = {readyState:1};
  try {
    const trip = await stage.visitTwilightWorld({worldId:world.id,role:'both',via:'door'});
    assert.ok(trip.ok);
    assert.equal(stage.pendingTwilightOpens.size,inStage ? 0 : 1);
    const pending = inStage ? trip.visitNonce : [...stage.pendingTwilightOpens.keys()][0];
    assert.ok((await stage.recallTwilightRole({role:'host'},trip.visitNonce)).ok);
    assert.equal(stage.flushTwilightOpenPage(pending),false);
    assert.deepEqual(opened,[]);
    assert.equal(world.status().active,false);
    assert.equal(stage.twilightVisits.size,0);
  } finally { stage.controller = null; }
});

test('a failed catalog poll keeps visitors while confirmed cabin removal brings them home', {skip:autoSkip}, async context => {
  const {stage,world,enabled} = await pair(context,'auto');
  stage.updatePrefs({global:{twilight:{autoSense:false,awayHide:false}}});
  assert.ok((await stage.visitTwilightWorld({worldId:world.id,role:'both'})).ok);
  enabled.outage = true;
  await stage.stepTwilightWatcher();
  assert.equal(stage.twilightVisits.size,2);
  assert.equal(world.status().active,true);
  enabled.outage = false;
  enabled.removed = true;
  await stage.stepTwilightWatcher();
  assert.equal(stage.twilightVisits.size,0);
  assert.equal(stage.stateSnapshot().cabinDoor,false);
});

test('Edge: stage mini figures travel without any native kit and expire on return', {
  skip:autoSkip || !process.env.DUO_UI_LIB,
}, async context => {
  const {stage,world}=await pair(context,'auto',true);
  assert.equal((await world.webUi().invoke('cabin','open',[{launch:false}])).visitors,2);
  const room=await meta(world);
  assert.equal(room.pets.host.figure,'duo-mochi');
  assert.equal(room.pets.guest.figure,'duo-tide');
  assert.equal(room.pets.host.art.scheme,'mint');
  assert.equal(room.pets.guest.art.scheme,'dusk');
  const {page,capture,errors}=await preview(context,world);
  assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(),2);
  assert.equal(await page.locator('iframe').count(),2);
  const measure=await observeFrames(page);
  const target = room.pets.host.art.frame;
  const frame = await fetch(target);
  assert.equal(frame.status,200);
  const ancestors=frame.headers.get('content-security-policy').split(';')
    .map(part=>part.trim()).find(part=>part.startsWith('frame-ancestors '));
  assert.equal(ancestors,'frame-ancestors '+new URL(world.status().openUrl).origin+
    (inStage ? ' '+new URL(target).origin : ''));
  await frame.body.cancel();
  await page.locator('#btn-company').click();
  await page.locator('[data-action=company-meet]').click();
  await page.locator('.cabin-pet.running .cabin-figure.stepping').first().waitFor();
  await page.getByText('靠近一点点。').waitFor();
  await page.waitForFunction(() => !document.querySelector('.cabin-figure.stepping'));
  await capture('stage-mini');
  await checkFrames(measure);
  await page.keyboard.press('Escape');
  await page.locator('#cabin-leave-overlay').waitFor();
  await until(()=>!stage.twilightVisits.size);
  assert.equal((await fetch(target)).status,403);
  assert.deepEqual(errors,[]);
});
