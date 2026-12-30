import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalGame} from '../scripts/play-local.mjs';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const base=mkdtempSync(join(tmpdir(),'windbell-team-'));
const errors=[];
async function play(tag,seed,verify,{width=1280,auto=true,again=false}={}){
  const game=await startLocalGame({directory:join(base,tag),launch:false});
  const {world}=game;
  const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)},locale:'zh-CN'});
  const start=Date.now();
  const trail=()=>world.server.cabin.prefs.trail;
  const step=ms=>page.clock.runFor(ms);
  const root=page.locator('#stage-root');
  async function until(label,fn,timeout=30000,delta=180){
    for(let t=0;t<timeout;t+=delta){
      if(await fn())return;
      await step(delta);
      assert.deepEqual(errors,[]);
    }
    assert.fail(label+' timed out at '+trail().scene+'/'+await root.getAttribute('data-beat'));
  }
  const phase=(beat,limit)=>until(beat,async()=>await root.getAttribute('data-beat')===beat,limit);
  const seats=()=>page.locator('.cabin-pet:visible').evaluateAll(ns=>Object.fromEntries(ns.map(n=>{
    const rect=n.getBoundingClientRect();
    return [n.dataset.role,{x:rect.x+rect.width/2,y:rect.y+rect.height/2,bottom:rect.bottom,
      gait:n.matches('.walking,.running'),float:n.classList.contains('airborne')}];
  })));
  try{
    page.on('pageerror',err=>errors.push(err.message));
    await page.clock.install({time:new Date(start)});
    await page.clock.pauseAt(new Date(start+4000));
    // A controlled low roll covers the eligible splash, fall and stove
    // branches. Separate simulations check high rolls and quiet expeditions.
    await page.addInitScript(()=>{Math.random=()=>.001;});
    if(!again)Object.assign(world.server.cabin.prefs,{autoBuild:auto,trail:seed,
      homestead:{wood:0,stone:0,axe:true,pick:true,paused:false,complete:true}});
    await page.goto(world.server.openUrl());
    await step(300);
    await page.locator('#stage-root[data-scene]').waitFor({timeout:5000});
    await verify({page,world,root,trail,phase,until,step,seats});
    assert.deepEqual(errors,[]);
  } finally{
    await page.close();await game.close();
  }
}
const mine=()=>{
  const s=newTrail();
  s.zone=2;s.scene='mine';s.mine.depth=1;s.mine.hits=[1,2,2,0,0,0,0,0,0];
  return s;
};
const other=r=>r==='host'?'guest':'host';
const residue='.mine-line,.mine-shaft,.mine-bedrock,.picnic-stove,.farm-spray';
try{
  const first=mine();
  // Last time host built the ladder. This time only the host has timber.
  Object.assign(first.team,{rescues:1,helper:'host'});
  first.host.bag.wood=1;
  first.guest.bag.carrot=1;
  await play('rescue',first,async({page,root,world,trail,phase,until,step,seats})=>{
    await phase('notice');
    const helper=await root.getAttribute('data-rescuer');
    const fallen=other(helper);
    assert.equal(helper,'guest');
    const atBottom=await seats();
    assert.ok(atBottom[fallen].bottom>atBottom[helper].bottom+70);
    assert.equal(trail()[fallen].hp,18);
    assert.equal(trail()[fallen].bag.wood,1);
    assert.equal(await page.locator('.pack-anchor[data-role=host] .pack-vitals:visible').count(),1);
    await phase('relay');
    await phase('ladder');
    assert.equal(world.server.chatStatus().trail.cooperation,'rescue');
    assert.equal(await page.locator('.mine-shaft:visible').count(),1);
    await phase('climb');await step(680);
    const climbing=await seats();
    assert.ok(climbing[fallen].gait && climbing[fallen].bottom<atBottom[fallen].bottom-10);
    assert.equal(await page.locator('.mine-line:visible').count(),1);
    await phase('hold');
    await phase('safe');
    assert.equal(trail().team.rescues,2);
    assert.equal(trail().team.helper,helper);
    assert.equal(trail()[fallen].bag.wood,0);
    assert.equal(trail().team.incident.repaired,true);
    await until('food caught',()=>trail().team.gifts===1);
    assert.equal(trail()[helper].bag.carrot,0);
    assert.equal(trail()[fallen].hp,20);
    assert.equal(await page.locator('.mine-line').count(),0);
    assert.equal(await page.locator('.mine-shaft').count(),1);
    assert.equal(await page.locator('.trip-cave').evaluate(n=>n.style.transform),'');
    await phase('strike');
    await phase('follow');
    await until('both mined one crystal',()=>trail().mine.hits[5]===3);
    assert.equal(trail().host.bag.crystal+trail().guest.bag.crystal,1);
    await until('descent',()=>trail().mine.depth===2);
    assert.equal(await page.locator(residue).count(),0);
  });

  const interrupt=mine();
  interrupt.host.bag.wood=interrupt.guest.bag.wood=2;
  await play('break',interrupt,async({page,root,trail,phase,step,seats})=>{
    await phase('hold');
    const fallen=other(await root.getAttribute('data-rescuer'));
    const p=(await seats())[fallen];
    await page.mouse.move(p.x,p.y);
    await page.mouse.down();await page.mouse.up();
    await step(1100);
    assert.equal(await page.locator(residue).count(),0);
    assert.equal(await root.getAttribute('data-team'),null);
    assert.equal(await page.locator('.trip-cave').evaluate(n=>n.style.transform),'');
    const [a,b]=Object.values(await seats());
    assert.ok(Math.abs(a.bottom-b.bottom)<1 && !a.float && !b.float);
    assert.equal(trail().team.rescues,0);
    assert.equal(trail().team.incident.repaired,false);
    assert.equal(trail().host.bag.wood+trail().guest.bag.wood,4);
    await page.keyboard.press('Escape');
    await step(1200);
  },{width:800});
  await play('break',null,async({page,trail,until})=>{
    assert.equal(trail().team.incident.repaired,false);
    // A second arrival may choose another outing before resuming this mine.
    // Even after a detour its inventory and old fall must stay consistent.
    await until('different opening',()=>trail().outings?.visits[0]==='farm',16000,400);
    await until('interrupted run progresses',()=>trail().mine.depth===2,120000,700);
    assert.equal(trail().team.rescues,0);
    assert.equal(trail().host.bag.wood+trail().guest.bag.wood,4);
    assert.equal(await page.locator(residue).count(),0);
  },{again:true});

  const scarce=newTrail();
  scarce.scene='cabin';
  scarce.host.food=5;scarce.host.bag.berry=0;
  scarce.guest.food=2;scarce.guest.hp=4;scarce.guest.bag.berry=1;
  await play('scarce',scarce,async({trail,until})=>{
    await until('last berry eaten',()=>trail().guest.bag.berry===0,6000);
    assert.equal(trail().guest.hp,5);
    assert.equal(trail().guest.food,6);
    assert.equal(trail().host.food,5);
    assert.equal(trail().team.gifts,0);
  });
  const cook=newTrail();
  cook.scene='cabin';cook.host.bag.wheat=2;cook.host.bag.berry=0;cook.guest.food=11;
  await play('food',cook,async({page,root,trail,phase,step})=>{
    await phase('bake');
    assert.equal(await page.locator('.picnic-stove').count(),1);
    await page.evaluate(()=>document.querySelector('#btn-toggle-duo').click());
    await step(2900);
    assert.equal(await root.getAttribute('data-team'),null);
    assert.equal(await page.locator('.cabin-pet:visible').count(),1);
    assert.equal(await page.locator(residue).count(),0);
    assert.equal(trail().team.meals,0);
    assert.equal(trail().host.bag.wheat,2);
    assert.equal(trail().guest.bag.berry,2);
  });
  await play('quiet',mine(),async({page,root,step,trail})=>{
    await step(17000);
    assert.equal(await root.getAttribute('data-team'),null);
    assert.equal(await page.locator(residue).count(),0);
    assert.deepEqual(trail().mine.hits,mine().mine.hits);
  },{auto:false});
  const farm=newTrail();farm.zone=1;farm.farm.plots[1].age=1;
  await play('water',farm,async({page,trail,phase,step,seats})=>{
    await phase('splash');
    await phase('dodge');
    await step(680);
    const [a,b]=Object.values(await seats());
    assert.ok(Math.abs(a.bottom-b.bottom)>15);
    await step(2210);
    assert.equal(await page.locator('.farm-spray').count(),0);
    assert.ok(trail().farm.plots[1].wet);
  });
  console.log('Teamwork passed. Relay, rescue line, care, shared seam, mid-climb intervention, reload, solo cooking cancellation, pause and splash.');
}finally{
  await browser.close();
  rmSync(base,{recursive:true,force:true});
}
