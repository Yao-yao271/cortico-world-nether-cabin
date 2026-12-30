import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalGame} from '../scripts/play-local.mjs';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const viewport={width:1440,height:810};
const errors=[],launches=[];
const directory=mkdtempSync(join(tmpdir(),'windbell-background-'));
let browser,game;

// Some minimized app windows keep their last rendering surface but temporarily
// report no client area. Restore the same size without a second resize event.
function minimize() {
  const keys=['innerWidth','innerHeight','requestAnimationFrame'];
  const saved=keys.map(key=>[key,Object.getOwnPropertyDescriptor(window,key)]);
  window.restoredFrame=false;
  Object.defineProperties(document,{hidden:{value:true,configurable:true},
    visibilityState:{value:'hidden',configurable:true}});
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperties(window,{
    innerWidth:{value:0,configurable:true},innerHeight:{value:0,configurable:true},
    requestAnimationFrame:{value:()=>-1,configurable:true},
  });
  window.dispatchEvent(new Event('resize'));
  window.restoreGame=()=>{
    Object.defineProperties(window,Object.fromEntries(saved));
    delete document.hidden;
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
    requestAnimationFrame(()=>{window.restoredFrame=true;});
  };
}

try {
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport,locale:'zh-CN',reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const start=Date.now();
  await page.clock.install({time:new Date(start)});
  await page.clock.pauseAt(new Date(start+5000));

  // Only the native window is stubbed. Keep the local save, fullscreen route,
  // visit ownership and the game's normal autonomous scheduler.
  game=await startLocalGame({directory,fullscreen:true,launchFullscreen:async url=>{
    launches.push(url);
    const child=new EventEmitter();
    child.kill=()=>{child.killed=true;child.emit('exit',0);};
    return child;
  }});
  const {world}=game,{server}=world;
  const visit=server.visit;
  assert.deepEqual(launches,[new URL('/cabin-fullscreen',server.openUrl()).href]);
  server.cabin.prefs.trail=newTrail();
  // Keep the save, scheduler and all event handlers real. Choose a repeatable
  // draw for this specific camera/hidden-window scenario.
  await page.addInitScript(()=>{Math.random=()=>.001;});
  const trail=()=>server.cabin.prefs.trail;
  await page.goto(launches[0]);
  await page.locator('html[data-view=fullscreen] #stage-root[data-scene=plain]').waitFor();
  await page.evaluate(minimize);

  // Advance only the page clock. Extra time allows for cooperative actions,
  // different house plans, naps and complete board games before the next trip.
  async function until(label,seconds,done) {
    for (let elapsed=0;elapsed<seconds;elapsed+=2) {
      await page.clock.runFor(2000);
      assert.deepEqual(errors,[]);
      assert.ok(world.active && server.visit===visit,'the same visit must stay attached');
      if (done(trail())) return;
    }
    const {scene,mine}=trail();
    assert.fail(label+' timed out in '+scene+' at floor '+mine.depth+', hits '+mine.hits+', trips '+mine.runs);
  }

  // Restore on a stationary farm camera. The garden should accept input even
  // when its only scroll event arrived with a zero-width browser viewport.
  await until('hidden farm trip',245,s=>s.zone===1 && s.farm.plots.some(p=>p.age>0));
  await page.evaluate(()=>window.restoreGame());
  await page.clock.runFor(550);
  assert.ok(await page.evaluate(()=>window.restoredFrame && !document.hidden));
  assert.equal(await page.locator('.trip-garden').evaluate(n=>n.inert),false,'the garden accepts input on restore');
  await page.evaluate(minimize);

  await until('hidden rescue',275,s=>s.team.rescues===1 && s.scene==='mine');
  await page.evaluate(()=>{Math.random=()=>.13;});
  await until('hidden mining trip',275,s=>s.mine.runs===1 && ['home','cabin'].includes(s.scene));
  assert.equal(trail().team.rescues,1,'the first mine rescue completes exactly once without a foreground frame');
  assert.equal(trail().team.incident,null,'an old shaft must not follow the pair home');
  const caveSize=()=>page.evaluate(()=>{
    const room=document.querySelector('.mine-room');
    const measure=name=>parseFloat(room.style.getPropertyValue('--mine-'+name));
    return [Math.round(room.querySelector('.mine-cavern').width*measure('pixel')),
      measure('ground')+measure('floor')];
  });
  assert.ok(await page.evaluate(()=>document.hidden && !innerWidth && !innerHeight));
  assert.deepEqual(await caveSize(),[viewport.width,viewport.height]);

  await page.evaluate(()=>window.restoreGame());
  await page.clock.runFor(550);
  assert.ok(await page.evaluate(()=>window.restoredFrame && !document.hidden));
  const door=await page.locator('.trip-back').boundingBox();
  assert.ok(door && door.x>0 && door.x+door.width<=viewport.width && door.y>0 &&
    door.y+door.height<=viewport.height,'restored room fits the viewport');
  assert.equal(await page.locator('.cabin-pet:visible').count(),2);
  await page.evaluate(()=>{Math.random=()=>.001;});
  await until('second outing',580,s=>s.scene==='mine' && s.mine.runs===1 && s.mine.hits.some(Boolean));
  assert.deepEqual(await caveSize(),[viewport.width,viewport.height]);
  assert.equal(launches.length,1);
  console.log('Fullscreen passed. Farm controls restored, rescued and returned at 0x0 without frames, resumed and went mining again.');
} finally {
  await browser?.close();
  await game?.close();
  rmSync(directory,{recursive:true,force:true});
}
