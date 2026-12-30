import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalGame} from '../scripts/play-local.mjs';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const directory=mkdtempSync(join(tmpdir(),'windbell-journey-'));
const checks=new URL('../checks/',import.meta.url);
mkdirSync(checks,{recursive:true});
let page,game;
const errors=[];
const find=s=>page.locator(s).first();
const key=s=>page.keyboard.press(s);
const click=s=>find(s).click();
const button=id=>click('[data-trail="'+id+'"]:visible');
const scene=name=>find('#stage-root[data-scene="'+name+'"]:not(.trip-transition)').waitFor();
const data=()=>game.world.server.cabin;
const trail=()=>data().prefs.trail;
const wait=async (why,fn,ms=8500)=>{
  const end=Date.now()+ms;
  while(!await fn() && Date.now()<end)await page.waitForTimeout(75);
  assert.ok(await fn(),why);
};
async function shot(id) {
  if (['lake','crystal','copper','farm','water','ripe','ridge'].includes(id))await page.waitForTimeout(300);
  writeFileSync(new URL('journey-'+id+'.png',checks),await page.screenshot());
}
async function launch(where,start=false){
  game=await startLocalGame({directory,launch:false});
  if(start)Object.assign(data().prefs,{autoBuild:false,trail:newTrail(),
    homestead:{axe:true,pick:true,wood:21,stone:13,paused:false,complete:false}});
  page=await browser.newPage({viewport:{width:1440,height:810},locale:'zh-CN'});
  page.setDefaultTimeout(12500);
  page.on('pageerror',e=>errors.push(e.message));
  const url=game.world.server.openUrl();
  await page.route('**/*',r=>{
    if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();
    errors.push('external request');return r.abort();
  });
  page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
  await page.goto(url);
  await scene(where);
}
async function close(){
  await key('Escape');
  await wait('leave',()=>!game.world.active);
  await page.close();await game.close();
  return JSON.parse(readFileSync(join(directory,'windbell.json'),'utf8'));
}
async function walkTo(i){
  await button('go-'+i);
  await wait('arrive at '+i,async()=>trail().zone===i && await page.evaluate(index=>{
    const pets=[...document.querySelectorAll('.cabin-pet')];
    return (parseFloat(getComputedStyle(document.querySelector('#cabin-pets')).translate)||0)===-innerWidth*index &&
      pets.every(p=>{const x=p.getBoundingClientRect().x;return x>0 && x<innerWidth && !p.matches('.walking,.running');});
  },i),15000);
}
async function dig(index) {
  const hits=trail().mine.hits[index];
  await click('[data-mine="vein-0-'+index+'"]');
  await wait('strike '+index,()=>trail().mine.hits[index]>hits);
}
async function floor(index){
  await click('[data-mine="down-'+(index-1)+'"]');
  await wait('reach floor '+index,()=>trail().mine.depth===index);
  await scene('mine');
}
try {
  await launch('plain',true);
  const initial=structuredClone(trail().guest);
  const meter=find('.pack-anchor[data-role=host] .pack-vitals');
  assert.ok(!await meter.isVisible());
  await page.mouse.move(700,265);
  await page.mouse.wheel(0,120);
  await find('.pack-wheel[data-item=berry]:visible').waitFor();
  await page.mouse.wheel(0,120);
  await page.waitForTimeout(150);
  await key('i');await button('roll-berry');
  await find('.pack-in-hand[data-item=berry]:visible').waitFor();
  await shot('reel');
  await key('r');
  await wait('eat from wheel',()=>trail().host.food===20 && trail().host.bag.berry===1);
  assert.deepEqual(trail().guest,initial);
  await meter.waitFor();
  await meter.waitFor({state:'hidden'});
  const actor=find('.cabin-pet[data-role=host]');
  const box=await actor.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+80,box.y-195,{steps:8});
  await page.mouse.up();
  await wait('fall',()=>trail().host.hp<20);
  await meter.waitFor();
  const pos=await meter.boundingBox(),pet=await actor.boundingBox();
  assert.ok(Math.abs(pos.x+pos.width/2-pet.x-pet.width/2)<4 && pos.y+pos.height<=pet.y+4,'health follows head');
  assert.equal(await page.locator('.pack-vitals:visible').count(),1);
  await shot('hurt');
  console.log('Head-up health and per-seat item reel passed.');
  await key('i');await button('roll-berry');
  await find('.pack-in-hand[data-item=berry]:visible').waitFor();
  await key('q');
  const flight=find('.trip-toss[data-item=berry]');
  await flight.waitFor();
  await key('q');
  assert.equal(trail().host.bag.berry,1);
  await page.waitForTimeout(155);
  await shot('toss');
  await wait('only credit a caught berry',()=>!trail().host.bag.berry && trail().guest.bag.berry===3);
  await flight.waitFor({state:'detached'});
  await find('.pack-in-hand[data-role=guest][data-item=berry]:visible').waitFor();
  await key('2');
  await key('i');await button('roll-berry');
  await click('.pack-give:visible');
  await flight.waitFor();
  await key('i');
  await page.waitForTimeout(900);
  assert.equal(trail().guest.bag.berry,3);
  assert.equal(trail().host.bag.berry,0);
  await key('Escape');await key('1');
  console.log('Throw, catch and cancelled handoff passed.');
  const start=await actor.boundingBox();
  await page.keyboard.down('d');
  await page.waitForTimeout(510);
  await key('Space');
  await actor.evaluate(n=>n.classList.contains('airborne')).then(v=>assert.ok(v,'running jump'));
  await page.waitForTimeout(640);
  await page.keyboard.up('d');
  await page.waitForTimeout(560);
  const stopped=await actor.boundingBox();
  assert.ok(stopped.x>start.x+85,'walking while key held');
  await page.waitForTimeout(360);
  assert.ok(Math.abs((await actor.boundingBox()).x-stopped.x)<1,'keyup stops walking');
  console.log('Continuous movement and running jump passed.');
  await walkTo(1);
  await shot('farm');
  await click('[data-farm=sow-carrot]');
  await wait('sow',()=>trail().farm.plots[0].age===1);
  assert.equal(trail().host.bag.seed,2);
  await key('2');
  await click('[data-farm=water-carrot]');
  await wait('water',()=>trail().farm.plots[0].wet);
  await shot('water');
  await key('1');
  await click('[data-farm=sow-wheat]');
  await wait('sow wheat',()=>trail().farm.plots[1].age===1);
  await click('[data-farm=water-wheat]');
  await wait('water wheat',()=>trail().farm.plots[1].wet);
  await key('2');await click('[data-farm=sow-berry]');
  await wait('sow berries',()=>trail().farm.plots[2].age===1);
  await click('[data-farm=water-berry]');
  await wait('water berries',()=>trail().farm.plots[2].wet);
  await shot('growing');
  const before=await close();
  await launch('plain');
  assert.deepEqual(trail().farm,before.prefs.trail.farm);
  assert.equal(trail().zone,1);
  console.log('Two farmers and save/reload while growing passed.');
  await walkTo(2);
  await shot('ridge');
  await click('[data-horizon=mine]');
  await scene('mine');
  await shot('copper');
  for(const i of [0,1,2])await dig(i);
  assert.equal(trail().host.bag.copper,2);
  await floor(1);
  await shot('lake');
  await dig(5);
  assert.equal(trail().host.bag.crystal,0);
  const partial=await close();
  await launch('mine');
  assert.deepEqual(trail().mine,partial.prefs.trail.mine);
  await dig(5);
  assert.equal(trail().host.bag.crystal,1);
  for(const i of [3,4])await dig(i);
  await floor(2);
  await shot('crystal');
  for(const i of [6,6,7,8,8])await dig(i);
  assert.deepEqual(['stone','copper','crystal'].map(k=>trail().host.bag[k]),[4,4,3]);
  await click('[data-mine=exit]');
  await scene('plain');
  await wait('new veins',()=>trail().mine.runs===1 && trail().zone===2);
  assert.ok(trail().mine.hits.every(n=>!n));
  console.log('Three mine levels, twelve strikes, split save and lift passed.');
  await walkTo(1);
  await find('[data-farm=harvest-carrot]').waitFor();
  await shot('ripe');
  await click('[data-farm=harvest-carrot]');
  await wait('harvest',()=>trail().host.bag.carrot===3);
  assert.equal(trail().farm.plots[0].age,0);
  await walkTo(0);
  await key('h');
  await wait('completed house',()=>data().prefs.homestead.complete,33000);
  await page.waitForTimeout(850);
  await shot('built');
  const count=data().plain.blocks.length,starter=structuredClone(data().layout);
  assert.ok(count>25);
  await click('.trip-homelabel');
  await scene('home');
  const address=trail().residence;
  assert.ok(address && data().rooms[address].blocks.some(b=>b.type==='bed'));
  await button('light-house');
  await wait('forge star lamp',()=>trail().lights.includes(address));
  assert.deepEqual([trail().host.bag.copper,trail().host.bag.crystal],[3,2]);
  await page.waitForTimeout(1200);
  await shot('home');
  const first=data().rooms[address].blocks.length;
  await key('b');
  const spot=await find('#cabin-blocks').evaluate(el=>{
    const px=key=>parseFloat(el.style.getPropertyValue('--cabin-'+key));
    const y=innerHeight-px('floor')-10;
    for(const at of [12,22,14,20,11]){
      const x=px('origin-x')+px('cell')*(at+.5);
      if(!document.elementFromPoint(x,y)?.closest('.cabin-pet,.cabin-block,.cabin-ui'))return {x,y};
    }
    throw Error('No uncovered floor cell');
  });
  await page.mouse.click(spot.x,spot.y);
  await wait('personalized home',()=>data().rooms[address].blocks.length===first+1);
  await key('q');
  await key('f');await scene('plain');
  await click('.trip-meadow .trip-door');
  await scene('cabin');
  assert.deepEqual(data().layout,starter);
  await key('f');await scene('plain');
  assert.equal(await page.locator('.trip-threshold:visible').count(),2);
  await click('.trip-threshold.trip-east');await scene('home');
  assert.equal(trail().residence,address);
  assert.equal(data().rooms[address].blocks.length,first+1);
  await find('.trip-star:visible').waitFor();
  await key('f');await scene('plain');
  const east=await find('.trip-threshold.trip-east').boundingBox();
  const after=await find('.cabin-pet[data-role=host]').boundingBox();
  assert.ok(Math.abs(after.x+after.width/2-east.x-east.width/2)<east.width*4.5,'emerge at right door');
  await page.mouse.move(after.x+after.width/2,after.y+after.height/2);
  await page.mouse.down();
  await page.mouse.move(east.x+east.width/2,east.y+east.height*.6,{steps:9});
  await find('.trip-threshold.trip-east.near').waitFor();
  await page.mouse.up();await scene('home');
  assert.equal(trail().residence,address);
  assert.equal(Object.keys(data().rooms).length,1);
  const final=await close();
  await launch('home');
  assert.equal(trail().residence,address);
  assert.deepEqual(data().rooms,final.rooms);
  assert.deepEqual(data().layout,starter);
  assert.equal(data().plain.blocks.length,count);
  await find('.trip-star:visible').waitFor();
  await page.setViewportSize({width:768,height:480});
  await key('f');await scene('plain');
  await walkTo(1);
  await shot('compact');
  await close();
  assert.deepEqual(errors,[]);
  console.log('Harvest, house construction, move-in, lamp, room separation and narrow viewport passed.');
} catch (e) {
  if (page && !page.isClosed()){
    await shot('failure').catch(()=>{});
    console.error('Journey error',errors,await page.locator('#stage-root').getAttribute('data-scene'),trail());
  }
  throw e;
} finally {
  await browser.close();await game?.close();
  rmSync(directory,{recursive:true,force:true});
}
