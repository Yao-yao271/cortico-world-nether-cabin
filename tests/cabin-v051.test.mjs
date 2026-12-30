import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { CabinServer } from '../cortico-world-nether-cabin/dist/cabin-server.js';
import { createCabinWorld, walkingPath } from '../cortico-world-nether-cabin/web/cabin-world.js';
import { BLUEPRINTS, centeredSite, getBlueprint, normalizeBlueprint, serializeBlueprint, findSite, planBlueprintBuild } from '../cortico-world-nether-cabin/web/cabin-blueprints.js';
import { SKITS, SKIT_CATALOG, chooseSkit, createCabinChoreo, listAvailableSkits } from '../cortico-world-nether-cabin/web/cabin-choreo.js';
import assert from 'node:assert/strict';
import { CabinBlockField, BLOCK_TYPES, BLOCK_TYPE_MAP, blockDims, matchRecipe, blockSvg } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { BLOCK_ART_SLOTS, CUSTOM_ART_SLOTS, customArtUrl } from '../cortico-world-nether-cabin/web/custom-art.js';

test('21 crisp tiles preserve every original block art key and all portal slots', () => {
  assert.equal(Object.keys(BLOCK_TYPE_MAP).length,21);
  assert.deepEqual(BLOCK_TYPES.filter(d => d.gravity).map(d => d.id),['sand']);
  for (const b of BLOCK_TYPES) {
    const {w,h} = blockDims(b.id);
    assert.match(blockSvg(b.id), new RegExp(`viewBox="0 0 ${w*16} ${h*16}".*crispEdges.*<rect`));
  }
  assert.notEqual(blockSvg('door',{open:false}), blockSvg('door',{open:true}));
  const old = 'oak grass lantern fish workbench chest cushion cakebox bookshelf crystal'.split(' ').map(id => 'block-'+id);
  assert.deepEqual(BLOCK_ART_SLOTS,old);
  for (const key of ['wallpaper','portal',...old]) {
    assert.ok(CUSTOM_ART_SLOTS.includes(key));
    assert.equal(customArtUrl({[key]:123},key),'/custom-art/'+key+'?v=123');
  }
});

test('foreground and shadow wall coexist, only sand falls after removing a beam', () => {
  const f = new CabinBlockField();
  assert.equal(f.maxRows,11);
  assert.equal(f.cellSize,48);
  assert.equal(f.maxBlocks,240);
  assert.equal(f.supplyMode,'creative');
  f.place('glass',2,2,{layer:'bg'});
  f.place('log',2,2);
  f.place('oak',2,6);
  f.place('sand',2,4);
  f.place('sand',2,5);
  const r = f.mine(2,2);
  assert.deepEqual(r.falls.map(e => [e.fromRow,e.toRow]),[[3,0],[4,1]]);
  assert.equal(f.at(2,2,'bg').type,'glass');
  assert.equal(f.at(2,6).type,'oak');
  assert.equal(f.place('lever',2,2,{layer:'bg'}).error,'invalid');
  assert.equal(f.place('__proto__',2,2).error,'invalid');
  assert.equal(f.place('log',-1,0).error,'invalid');
  assert.equal(f.place('log',2,0.4).error,'invalid');
  f.resize({width:680,height:390});
  assert.equal(f.maxRows,6);
  assert.equal(f.blocks.length,4);
});

test('limits never silently discard blocks and allow in-place replacement at capacity', () => {
  const f = new CabinBlockField({maxBlocks:5});
  assert.equal(f.maxBlocks,60);
  for (let i=0;i<60;i++) assert.ok(f.place('log',i%10,Math.floor(i/10)).block);
  assert.equal(f.place('oak',10,0).error,'limit');
  assert.ok(f.place('glass',0,0,{replace:true}).block);
  assert.equal(f.blocks.length,60);
  f.configure({maxBlocks:700});
  assert.equal(f.maxBlocks,600);
  f.place('oak',10,0);
  assert.equal(f.configure({maxBlocks:60}).error,'limit');
  assert.equal(f.blocks.length,61);
});

test('quota, delayed magnetic pickup, undo and redo conserve each item exactly once', () => {
  const f = new CabinBlockField({supplyMode:'quota',quotas:{oak:1,crystal:106,slime:-1}});
  assert.equal(f.inventory.crystal,99);
  assert.equal(f.inventory.slime,0);
  f.place('oak',1,3);
  assert.equal(f.place('oak',1,4).error,'short');
  const {drop} = f.mine(1,3);
  assert.equal(f.inventory.oak,0);
  assert.equal(f.exportState().layout.inventory.oak,1);
  assert.ok(f.collect(drop.id));
  assert.equal(f.collect(drop.id),false);
  assert.equal(f.inventory.oak,1);
  assert.ok(f.undo());
  assert.equal(f.inventory.oak,0);
  assert.ok(f.at(1,3));
  assert.ok(f.redo());
  assert.equal(f.inventory.oak,1);
  assert.equal(f.craft('crystal','oak').type,'noteblock');
  assert.equal(f.inventory.noteblock,1);
  assert.equal(f.inventory.oak,0);
  assert.equal(f.inventory.crystal,98);
  assert.equal(f.craft('crystal','oak').error,'short');
  assert.equal(f.inventory.crystal,98);
  f.configure({refill:true});
  assert.equal(f.inventory.oak,1);
  f.configure({supplyMode:'creative'});
  f.place('oak',1,3);
  assert.equal(f.inventory.oak,1);
});

test('seven shapeless recipes, physical ingredients and celebration portions', () => {
  for (const triple of ['oak crystal noteblock','oak cushion bed','oak lantern lever','slime cobble piston',
    'fish cakebox cakebox','sand lantern glass','sand crystal tnt']) {
    const [a,b,c] = triple.split(' ');
    assert.equal(matchRecipe(a,b),c);
    assert.equal(matchRecipe(b,a),c);
  }
  assert.equal(matchRecipe('log','oak'),null);
  const f = new CabinBlockField({supplyMode:'quota',quotas:{fish:1,cakebox:1}});
  const fish = f.place('fish',0,0).block;
  assert.equal(f.craft(fish,'cakebox').count,2);
  assert.equal(f.inventory.cakebox,2);
  assert.equal(f.blocks.length,0);
  assert.equal(f.craft(fish,'cakebox').error,'empty');
});

test('redstone loop stops at 12, simultaneous edges fire once and piston respects occupied destinations', () => {
  const f = new CabinBlockField();
  const lever = f.place('lever',0,0).block;
  for (let i=1;i<=13;i++) f.place('crystal',i,0);
  const lamp = f.place('lantern',0,1).block;
  const door = f.place('door',1,1).block;
  f.place('noteblock',2,1);
  f.place('tnt',3,1);
  const piston = f.place('piston',4,1).block;
  f.place('log',5,1);
  assert.deepEqual(f.toggle(lever).events.map(e => e.kind).sort(),['noteblock','piston','tnt']);
  assert.ok(door.state.open && lamp.state.lit && piston.state.extended);
  assert.equal(f.at(6,1).type,'log');
  assert.ok(f.at(12,0).state.powered);
  assert.ok(!f.at(13,0).state.powered);
  assert.deepEqual(f.solveRedstone(),[]);
  f.toggle(lamp);
  f.toggle(lever);
  assert.ok(!door.state.open && lamp.state.lit && !piston.state.extended);
  f.place('glass',5,1);
  f.toggle(lever);
  assert.equal(f.at(5,1).type,'glass');
  f.mine(0,0);
  assert.ok(!door.state.open);
});

test('safe fireworks leave both layers intact and destructive TNT restores the exact pre-blast snapshot', () => {
  const f = new CabinBlockField();
  const tnt = f.place('tnt',1,1).block;
  f.place('log',2,2);
  f.place('glass',2,2,{layer:'bg'});
  f.place('oak',8,2);
  const before = f.exportState();
  assert.equal(f.explode(tnt).removed.length,0);
  assert.deepEqual(f.exportState(),before);
  assert.equal(f.explode(tnt,false).removed.length,3);
  assert.equal(f.blocks.length,1);
  f.undo();
  assert.deepEqual(f.exportState(),before);
  f.redo();
  assert.equal(f.blocks.length,1);
});

test('houses require a continuous roof, two walls, headroom, support and furniture or 40% wall', () => {
  const f = new CabinBlockField();
  for (let x=1;x<=5;x++) f.place('oak',x,2);
  assert.deepEqual(f.detectHouses(),[]);
  for (const x of [1,5]) for (const y of [0,1]) f.place(x===1 && !y ? 'door':'log',x,y);
  assert.deepEqual(f.detectHouses(),[]);
  f.place('lantern',4,0);
  assert.deepEqual(f.detectHouses(),[{left:1,right:5,top:2,bottom:0}]);
  f.mine(4,0);
  for (let x=2;x<=4;x++) f.place('glass',x,1,{layer:'bg'});
  assert.equal(f.detectHouses().length,1);
  for (let x=2;x<=4;x++) f.place('oak',x,0);
  assert.deepEqual(f.detectHouses(),[]);
  f.mine(3,0);
  f.mine(3,2);
  assert.deepEqual(f.detectHouses(),[]);
});

test('walking climbs successive steps, hops a gap, stops at a tall solid wall, and opens a 1x2 door', () => {
  const f = new CabinBlockField();
  for (const [x,y] of [[1,0],[2,0],[2,1],[4,0],[4,1]]) f.place('oak',x,y);
  // With hopGap enabled, pet climbs to (2,2), leaps across the 1-tile gap to (4,2), and drops to (5,0).
  assert.deepEqual(walkingPath(f,{col:0,row:0},{col:5,row:0}).map(p=>({col:p.col,row:p.row})),
    [{col:1,row:1},{col:2,row:2},{col:4,row:2},{col:5,row:0}]);
  // A 3-high wall blocks both walking and gap-hopping.
  f.place('oak',4,2);
  assert.deepEqual(walkingPath(f,{col:0,row:0},{col:5,row:0}).map(p=>({col:p.col,row:p.row})),
    [{col:1,row:1},{col:2,row:2},{col:3,row:0}]);
  f.place('door',4,0,{replace:true});
  const thru = walkingPath(f,{col:3,row:0},{col:5,row:0});
  assert.equal(thru.at(-1).col,5);
  assert.equal(thru.some(p=>p.action==='openDoor'),true);
});

// Small EventTarget-backed DOM double. Count live registrations on both window and detached nodes.
function roomHarness(t) {
  let listeners=0, frames=0, stops=0, saves=0, id=0;
  const clock = new Map(), raf = new Map(), sounds=[], placements=[];
  class Node extends EventTarget {
    children=[]; dataset={}; style={setProperty(){}};
    classList={toggle(){},add(){},remove(){}};
    addEventListener(name,fn,opts) {
      super.addEventListener(name,fn,opts);
      listeners++;
      opts.signal.addEventListener('abort',()=>listeners--,{once:true});
    }
    append(n) { this.children.push(n); n.parent=this; }
    prepend(n) { n.remove(); this.children.unshift(n); n.parent=this; }
    remove() { if (this.parent) this.parent.children=this.parent.children.filter(n=>n!==this); }
    replaceChildren() { this.children=[]; }
    setAttribute() {}
    querySelector(s) { return this.children.find(n=>s==='output' ? n.tag==='output' : s.includes('action="'+n.dataset.action+'"')) || null; }
    querySelectorAll() { return []; }
  }
  const root=new Node();
  const changes = {
    window:new Node(),document:{createElement(tag){ const n=new Node(); n.tag=tag; return n; }},
    innerWidth:1100,innerHeight:670,matchMedia:()=>({matches:false}),
    setTimeout:fn=>{ clock.set(++id,fn); return id; },clearTimeout:n=>clock.delete(n),
    requestAnimationFrame:fn=>{ frames++; raf.set(++id,fn); return id; },cancelAnimationFrame:n=>raf.delete(n),
  };
  for (const [key,value] of Object.entries(changes)) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
    t.after(()=>{ if (before) Object.defineProperty(globalThis,key,before); else delete globalThis[key]; });
  }
  const room = createCabinWorld({stageRoot:root,getRoles:()=>['host'],getMotionMode:()=> 'high',
    playSound:name=>sounds.push(name),stopSound:()=>stops++,placeRole:(...a)=>placements.push(a),
    saveState:()=>saves++,loadState:()=>({layout:{blocks:[{col:2,row:0,layer:'fg',type:'slime'}]}})});
  return {room,sounds,placements,stats:()=>({timers:clock.size,raf:raf.size,listeners,nodes:root.children.length,stops,saves,frames})};
}

test('pet landing springs, reduced motion skips frames, teardown clears pending work on every entry', t => {
  const {room,stats,sounds,placements}=roomHarness(t);
  room.enter();
  const [{x,y}] = room.getBlocks();
  room.onPetDropped('host',x,y);
  const halfCell = innerHeight - 64 - y; // The block centre is half a cell above the floor.
  assert.equal(halfCell,18);
  assert.equal(placements[0][3],y-halfCell);
  assert.ok(sounds.includes('slimeBounce'));
  assert.ok(stats().raf>0 && stats().timers>0 && stats().listeners>0);
  room.prepareExit();
  room.destroy();
  room.destroy();
  assert.equal(room.isOpen(),false);
  assert.deepEqual(room.getBlocks(),[]);
  assert.deepEqual(stats(),{timers:0,raf:0,listeners:0,nodes:0,stops:1,saves:1,frames:1});
  globalThis.matchMedia=()=>({matches:true});
  room.enter();
  room.onPetDropped('host',x,y);
  assert.equal(stats().raf,0);
  room.destroy();
  assert.deepEqual(stats(),{timers:0,raf:0,listeners:0,nodes:0,stops:2,saves:2,frames:1});
});

test('four blueprints normalize without identity data, fit a standard stage and build background first', () => {
  assert.deepEqual(BLUEPRINTS.map(b=>b.id),['cozy_house','star_tower','music_stage','slime_park']);
  for (const bp of BLUEPRINTS) {
    const f=new CabinBlockField(), origin=findSite(f,bp);
    const steps=planBlueprintBuild(bp,origin);
    assert.equal(steps.length,bp.blocks.length);
    assert.ok(steps.length>15);
    assert.ok(steps.every((s,i)=>i===0 || steps[i-1].phase<=s.phase));
    assert.equal(steps[0].layer,'bg');
    for (const step of steps) {
      assert.ok(f.inside(step.col,step.row));
      assert.ok(f.place(step.type,step.col,step.row,step).block);
    }
    assert.deepEqual(serializeBlueprint(f.blocks,bp.name).blocks.sort(byCell),[...bp.blocks].sort(byCell));
    assert.ok(f.detectHouses().length>=1, bp.id+' should be recognized as a house');
    if (bp.id==='music_stage') {
      const pitches=f.blocks.filter(b=>b.type==='noteblock').map(b=>b.state.semitone);
      assert.equal(new Set(pitches).size,5);
      assert.ok(f.toggle(f.blocks.find(b=>b.type==='lever')).events.some(e=>e.kind==='noteblock'));
    }
  }
  function byCell(a,b) { return a.dx-b.dx || a.dy-b.dy || a.layer.localeCompare(b.layer); }
  for (const id of ['cozy','stairs']) assert.equal(getBlueprint(id).blocks.length,10);
  const b={col:9,row:3,type:'glass',layer:'bg',placedBy:'user',extra:'ignored'};
  assert.deepEqual(serializeBlueprint([b],'房间').blocks,[{dx:0,dy:0,type:'glass',layer:'bg',state:{}}]);
  for (const data of [[b,b],[{...b,type:'constructor'}],[{...b,row:-1}],[{...b,type:'tnt'}],[{...b,layer:'bad'}],[]]) {
    assert.equal(normalizeBlueprint({blocks:data}),null);
  }
});

function directorHarness(options={},random=()=>0) {
  const f=new CabinBlockField(options);
  const actions=[],q=new Map(),played=new Set();
  let time=0,id=0,duo=true,busy=false,preview=[];
  const roles=()=>duo?['host','guest']:['host'];
  const log=kind=>(...args)=>actions.push([kind,...args]);
  const pet=kind=>(r,...args)=>{ assert.ok(roles().includes(r),kind+' with unavailable pet '+r); log(kind)(r,...args); };
  const point=r=>({x:r==='host'?60:900,y:420});
  const ctx={field:f,roles,played,point,random,hand:point,busy:()=>busy,
    later(fn,ms) { q.set(++id,{fn,ms}); return id; },cancel:n=>q.delete(n),
    move:pet('move'),jump:pet('jump'),face:pet('face'),look:pet('look'),turn:pet('turn'),
    notice:log('notice'),fly:log('fly'),sound:log('sound'),spark:log('spark'),celebrate:log('celebrate'),
    status:log('status'),project:steps=>{preview=steps;},
    update:r=>{ if (r?.block?.temporary) log('scaffold')(r.block); },
    mine(b) { log('mine')(b); f.mine(b.col,b.row,b.layer); f.collect(b.id); },
    note:log('note'),loot:log('loot'),openBench:log('openBench'),feed:log('feed'),
    toggle(b) { log('toggle')(b); f.toggle(b,'pet'); },ignite(b) { played.add(b.id);log('ignite')(b); },
  };
  const director=createCabinChoreo(ctx);
  function step() {
    const n=q.keys().next().value;
    if (!n) return false;
    const {ms,fn}=q.get(n);
    q.delete(n); time+=ms; fn();
    return true;
  }
  function run(limit=240) {
    for (let i=0;i<limit && step();i++);
    assert.equal(q.size,0,'director must become idle');
  }
  return {f,director,actions,step,run,clock:()=>time,duo:value=>{duo=value;},busy:value=>{busy=value;},
    preview:()=>preview,events:k=>actions.filter(a=>a[0]===k)};
}

test('both pets build a real roof in 25–45 s, use and reclaim scaffolds, toss and celebrate once', () => {
  const h=directorHarness(), {director:d,f}=h;
  assert.ok(d.start(BLUEPRINTS[0]));
  h.run();
  assert.ok(h.clock()>=25000 && h.clock()<=45000,h.clock());
  assert.ok(h.events('scaffold').length>0);
  assert.ok(h.events('fly').some(([,type,a,b])=>a.x===60&&b.x===900 || a.x===900&&b.x===60));
  assert.equal(h.events('celebrate').length,1);
  assert.equal(new Set(h.events('move').map(a=>a[1])).size,2);
  assert.equal(f.detectHouses().length,1);
  assert.equal(f.blocks.length,BLUEPRINTS[0].blocks.length);
  assert.equal(f.blocks.some(b=>b.temporary),false);
  assert.equal(f.drops.size,0);
  assert.equal(h.preview().length,0);
  assert.equal(d.active(),false);
});

test('every plan completes solo and while the second pet joins, leaves or the user drags', () => {
  for (const bp of BLUEPRINTS) for (const swap of [false,true]) {
    const h=directorHarness();
    h.duo(false);
    h.director.start(bp);
    h.busy(true);
    h.step();
    assert.equal(h.f.blocks.length,0);
    h.busy(false);
    if (swap) for (let i=0;i<40;i++) { h.duo(i%4<2); h.step(); }
    h.run();
    assert.equal(h.f.blocks.length,bp.blocks.length,bp.id);
    assert.equal(h.director.active(),false);
    assert.equal(h.events('celebrate').length,1);
  }
});

test('build skips owner contributions, repairs an incorrect block and a removed door, and cancels cleanly', () => {
  const h=directorHarness(), {director:d,f}=h;
  d.start(BLUEPRINTS[0]);
  const [first,second]=d.remaining();
  d.edit(f.place(first.type,first.col,first.row,first).block);
  d.edit(f.place('glass',second.col,second.row,{layer:second.layer}).block);
  assert.ok(h.events('face').some(a=>a[2]==='love'));
  assert.ok(h.events('face').some(a=>a[2]==='surprised'));
  d.pause();
  assert.equal(h.step(),false);
  d.resume();
  for (let i=0;i<100 && !f.blocks.some(b=>b.type==='door');i++) h.step();
  const door=f.blocks.find(b=>b.type==='door');
  d.edit(f.mine(door.col,door.row).block);
  h.run();
  assert.equal(f.at(door.col,door.row).type,'door');
  assert.equal(f.at(first.col,first.row,first.layer).placedBy,'user');
  assert.equal(f.at(second.col,second.row,second.layer).type,second.type);
  assert.equal(f.blocks.length,BLUEPRINTS[0].blocks.length);
  d.start(BLUEPRINTS[3]);
  for (let i=0;i<60 && !f.blocks.some(b=>b.temporary);i++) h.step();
  const count=f.blocks.filter(b=>!b.temporary).length;
  d.stop();
  assert.ok(count>BLUEPRINTS[0].blocks.length);
  assert.equal(f.blocks.length,count);
  assert.equal(h.step(),false);
});

test('missing supplies pause construction without debt and refill resumes the same blueprint', () => {
  const h=directorHarness({supplyMode:'quota',quotas:{log:1}});
  h.director.start(BLUEPRINTS[0]);
  h.run();
  assert.equal(h.director.paused(),true);
  assert.match(h.events('notice').at(-1)[1],/缺少/);
  const quotas=Object.fromEntries(BLOCK_TYPES.map(b=>[b.id,30]));
  h.f.configure({quotas,refill:true});
  h.director.resume();
  h.run();
  assert.equal(h.f.blocks.length,BLUEPRINTS[0].blocks.length);
  assert.equal(h.f.inventory.grass,30);
  assert.ok(Object.values(h.f.inventory).every(n=>n>=0));
});

test('skit selection is conditional, never repeats, never ignites imported or pet TNT', () => {
  const f=new CabinBlockField();
  f.place('lever',1,0);
  f.place('tnt',2,0,{by:'pet'});
  f.place('tnt',3,0,{by:'init'});
  assert.equal(chooseSkit(f),null);
  const b=f.place('tnt',4,0).block;
  assert.equal(chooseSkit(f).kind,'tnt_panic');
  assert.equal(chooseSkit(f,{played:new Set([b.id])}),null);
  assert.equal(chooseSkit(f,{last:'tnt_panic'}),null);
  f.place('chest',5,0);
  assert.equal(chooseSkit(f,{last:'tnt_panic'}).kind,'chest_loot');
  assert.equal(chooseSkit(f,{roles:[]}),null);
  f.place('lantern',1,1);
  assert.notEqual(chooseSkit(f,{random:()=>0}).kind,'redstone_gag');
});

test('all eight scenes execute with a single pet or a changing pair and release the clock', () => {
  const sets=[['workbench'],['noteblock','noteblock'],['slime'],['sand'],['lever','lantern'],['chest'],['tnt'],[]];
  const events=['feed','note','sound','mine','toggle','loot','ignite','face'];
  // Force both lead selections. The lead can disappear between takeoff and impact.
  for (const [i,types] of sets.entries()) for (const who of ['solo','host','guest']) {
    const duo=who!=='solo';
    const h=directorHarness({},()=>who==='guest' ? .99 : 0);
    h.duo(duo);
    types.forEach((type,col)=>h.f.place(type,col,0));
    if (!types.length) {
      for (let x=0;x<4;x++) h.f.place('oak',x,2);
      for (const x of [0,3]) for (const y of [0,1]) h.f.place('log',x,y);
      h.f.place('bed',1,0);
    }
    const scene=chooseSkit(h.f,{roles:duo?['host','guest']:['host']});
    assert.equal(scene.kind,SKITS[i]);
    assert.equal(!!scene.mate,duo);
    assert.ok(h.director.play());
    h.step();
    h.duo(false);
    h.run();
    assert.ok(h.events(events[i]).length,scene.kind);
    if (i===4) {
      assert.ok(h.events('toggle').length>=2 && h.events('toggle').length%2===0);
      assert.equal(h.f.at(0,0).state.on,false);
    }
    if (i===1) assert.ok(h.events('note').length>=6);
    if (i===3) assert.equal(h.f.blocks.length,1);
    assert.equal(h.director.active(),false);
  }
});

function fixture(t) {
  const dir=fs.mkdtempSync(path.resolve('prefs-test-cabin-'));
  const file=path.join(dir,'stage.json');
  const servers=[];
  t.after(async()=>{
    for (const s of servers) await s.stop();
    fs.rmSync(dir,{recursive:true,force:true});
  });
  async function open(extra={}) {
    const server=new CabinServer({port:0,dataDir:dir,...extra});
    servers.push(server);
    const base='http://127.0.0.1:'+await server.start();
    const headers={authorization:'Bearer '+server.authToken};
    const get=(route,options)=>fetch(base+'/api/'+route,{headers,...options});
    const post=(route,body)=>get(route,{method:'POST',body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
    return {server,base,get,post};
  }
  return {open,dir,file};
}

test('cabin-state requires auth, normalizes prefs, persists both layers and never touches stage prefs', async t=>{
  const {dir,file,open}=fixture(t);
  const {post,get,server}=await open();
  const api='cabin-state';
  const side=path.join(path.dirname(file),'nether-cabin.json');
  const before=fs.existsSync(file) ? fs.readFileSync(file) : null;
  for (const method of ['GET','POST']) assert.equal((await get(api,{method,headers:{}})).status,401);
  assert.equal((await get(api,{headers:{origin:'https://example.invalid'}})).status,403);
  assert.equal((await (await get(api)).json()).state.layout,null);
  assert.equal((await post(api,{op:'updatePrefs',maxBlocks:4,quotas:{oak:123,glass:-3},supplyMode:'quota',safeTnt:false})).status,200);
  const first=JSON.parse(fs.readFileSync(side));
  assert.equal(first.prefs.maxBlocks,60);
  assert.equal(first.prefs.quotas.oak,99);
  assert.equal(first.prefs.quotas.glass,0);
  const b={type:'oak',col:2,row:2,layer:'fg',state:{label:'ignored'},nickname:'ignored'};
  const blocks=[b,{...b,type:'glass',layer:'bg'},{type:'noteblock',col:3,row:0,layer:'fg',state:{semitone:14}}];
  const layout={cols:9,blocks,inventory:{oak:5},chat:'ignored'};
  assert.equal((await post(api,{op:'saveLayout',layout,prefs:{maxBlocks:700}})).status,200);
  const disk=fs.readFileSync(side,'utf8');
  assert.equal(disk.includes('ignored'),false);
  assert.deepEqual(fs.existsSync(file)?fs.readFileSync(file):null,before);
  assert.equal(fs.readdirSync(dir).some(n=>n.endsWith('.tmp')),false);
  await server.stop();
  const restored=await open();
  const {state}=await (await restored.get(api)).json();
  assert.deepEqual(state,JSON.parse(disk));
  assert.equal(state.prefs.maxBlocks,600);
  assert.equal(state.prefs.safeTnt,false);
  assert.equal(state.layout.blocks.length,3);
  assert.equal(state.layout.blocks[2].state.semitone,14);
  assert.equal(state.layout.inventory.oak,5);
  await restored.post(api,{op:'resetLayout'});
  assert.deepEqual((await (await restored.get(api)).json()).state.layout.blocks,[]);
});

test('cabin-state rejects invalid cells, duplicate layers, excess bytes and overcapacity without changing disk',async t=>{
  const {open,file}=fixture(t), {get,post,server}=await open();
  const api='cabin-state';
  const side=path.join(path.dirname(file),'nether-cabin.json');
  const b={type:'oak',col:0,row:0,layer:'fg'};
  const valid={op:'saveLayout',blocks:[b],cols:10};
  assert.equal((await post(api,valid)).status,200);
  const disk=fs.readFileSync(side,'utf8');
  const bad=[{col:-1},{row:11},{col:1.2},{type:'constructor'},{type:'missing'},{type:'lever',layer:'bg'},
    {col:10},{layer:'middle'},{row:1.1},{type:['oak']}];
  for (const patch of bad) assert.equal((await post(api,{...valid,blocks:[{...b,...patch}]})).status,400);
  for (const change of [{op:'unknown'},{op:'updatePrefs',supplyMode:'invalid'},{op:'updatePrefs',quotas:{bogus:2}},
    {...valid,blocks:[b,b]},{...valid,inventory:{log:'9'}},{...valid,blocks:Array(601).fill(b)}]) {
    assert.equal((await post(api,change)).status,400);
  }
  assert.equal((await post(api,Buffer.alloc(384*1024+1))).status,413);
  const write=server.writeFileAtomic;
  server.writeFileAtomic=()=>{throw new Error('simulated failure');};
  assert.equal((await post(api,{op:'resetLayout'})).status,500);
  server.writeFileAtomic=write;
  assert.equal(fs.readFileSync(side,'utf8'),disk);
  assert.deepEqual((await (await get(api)).json()).state,JSON.parse(disk));
  await server.stop();
  fs.writeFileSync(side,'{bad');
  const fresh=await open();
  assert.deepEqual((await (await fresh.get(api)).json()).state.layout.blocks,[]);
});

test('blueprint HTTP saves, overwrites, reloads and deletes normalized plans with 8/300/24 limits',async t=>{
  const {open}=fixture(t);
  const {post,server}=await open();
  const api='cabin-state';
  const data={op:'saveBlueprint',name:'屋'.repeat(38),blocks:[{type:'glass',layer:'bg',dx:3,dy:2}]};
  const {blueprint}=await (await post(api,data)).json();
  assert.equal(blueprint.name.length,24);
  assert.equal(blueprint.blocks[0].dx,0);
  assert.equal(blueprint.width,1);
  const edit=await (await post(api,{...data,id:blueprint.id,name:'窗'})).json();
  assert.equal(edit.blueprints.length,1);
  assert.equal(edit.blueprints[0].name,'窗');
  for (const name of ['../outside','file:bad','']) assert.equal((await post(api,{...data,name})).status,400);
  assert.equal((await post(api,{...data,blocks:Array(301).fill(data.blocks[0])})).status,400);
  for (let i=0;i<7;i++) assert.equal((await post(api,{...data,name:'屋'+i})).status,200);
  assert.equal((await post(api,{...data,name:'第九套'})).status,400);
  await server.stop();
  const again=await open();
  assert.equal((await (await again.get(api)).json()).state.blueprints.length,8);
  const cmd={op:'deleteBlueprint',id:blueprint.id};
  assert.equal((await (await again.post(api,cmd)).json()).blueprints.length,7);
  assert.equal((await again.post(api,cmd)).status,400);
});

test('large cabin crosses the ordinary JSON body limit and memory mode leaves no files',async t=>{
  const {open,file}=fixture(t);
  const {post,get}=await open({cabinFile:null});
  const blocks=Array.from({length:600},(_,i)=>({col:i%60,row:Math.floor(i/60),layer:'fg',type:'oak',state:{}}));
  const cmd={op:'saveLayout',prefs:{maxBlocks:600},layout:{cols:60,blocks}};
  assert.ok(Buffer.byteLength(JSON.stringify(cmd))>32768);
  assert.equal((await post('cabin-state',cmd)).status,200);
  assert.equal((await post('cabin-state',{op:'updatePrefs',maxBlocks:60})).status,400);
  assert.equal((await (await get('cabin-state')).json()).state.layout.blocks.length,600);
  assert.equal(fs.existsSync(path.join(path.dirname(file),'nether-cabin.json')),false);
});

test('restoring powered components does not retrigger a piston or ignite saved TNT',()=>{
  const f=new CabinBlockField();
  f.add({type:'lever',col:0,row:0,state:{on:true}});
  f.add({type:'piston',col:1,row:0});
  f.add({type:'tnt',col:2,row:0});
  assert.deepEqual(f.solveRedstone({restore:true}),[]);
  assert.deepEqual(f.solveRedstone(),[]);
  assert.equal(f.at(2,0).type,'tnt');
  assert.equal(chooseSkit(f),null);
});

test('blueprint auto-clear removes only colliding blocks, conserves quota and supports Ctrl+Z undo', () => {
  const h = directorHarness({ supplyMode: 'quota', quotas: Object.fromEntries(BLOCK_TYPES.map(b => [b.id, 30])) });
  const { f, director } = h;
  const bp = BLUEPRINTS[0];
  const origin = centeredSite(f, bp);
  assert.notEqual(origin, null);
  // Fill ground across the centered footprint so findSite cannot find a clean spot
  for (let c = 0; c < f.cols; c++) f.place('cobble', c, 0);
  assert.equal(findSite(f, bp), null);
  const cobbleBefore = f.inventory.cobble;
  const blocksBefore = f.blocks.length;
  // Without allowClear it refuses; with allowClear it clears colliding cells and starts live build
  assert.equal(director.start(bp), false);
  assert.equal(director.start(bp, { allowClear: true }), true);
  assert.equal(f.inventory.cobble, cobbleBefore + bp.width);
  assert.equal(f.blocks.length, blocksBefore - bp.width);
  // Cancel and undo restores the exact pre-clear layout and quota
  director.stop();
  assert.equal(f.undo(), true);
  assert.equal(f.blocks.length, blocksBefore);
  assert.equal(f.inventory.cobble, cobbleBefore);
});

test('manual skit picker catalog, forceKind dispatch, slime squish & sand shower hooks work cleanly', () => {
  assert.equal(SKIT_CATALOG.length, 8);
  assert.deepEqual(SKIT_CATALOG.map(s => s.kind), SKITS);
  const squishCalls = [], showerCalls = [];
  const f = new CabinBlockField();
  f.place('slime', 3, 0);
  f.place('sand', 6, 0);
  f.place('tnt', 8, 0, { by: 'init' });
  const avail = listAvailableSkits(f);
  assert.equal(avail.has('slime_bounce'), true);
  assert.equal(avail.has('sand_prank'), true);
  assert.equal(avail.has('tnt_panic'), false); // non-user TNT still excluded from auto
  assert.equal(chooseSkit(f, { forceKind: 'tnt_panic' })?.kind, 'tnt_panic');
  const q = new Map();
  let id = 0;
  const point = () => ({ x: 200, y: 400 });
  const d = createCabinChoreo({
    field: f, roles: () => ['host', 'guest'], played: new Set(), point, hand: point, busy: () => false,
    later: (fn, ms) => { q.set(++id, fn); return id; }, cancel: n => q.delete(n),
    move() {}, jump() {}, face() {}, look() {}, turn() {}, notice() {}, fly() {}, sound() {}, spark() {},
    celebrate() {}, status() {}, project() {}, update() {}, mine(b) { f.mine(b.col, b.row, b.layer); f.collect(b.id); },
    note() {}, loot() {}, openBench() {}, feed() {}, toggle() {}, ignite() {},
    squishSlime: b => squishCalls.push(b.id),
    sandShower: b => showerCalls.push(b.id),
  });
  assert.equal(d.play('slime_bounce'), true);
  while (q.size) { const k = q.keys().next().value; const fn = q.get(k); q.delete(k); fn(); }
  assert.ok(squishCalls.length >= 2);
  assert.equal(d.play('sand_prank'), true);
  while (q.size) { const k = q.keys().next().value; const fn = q.get(k); q.delete(k); fn(); }
  assert.ok(showerCalls.length >= 1);
});

test('custom-art rejects malformed percent-encoding with 400', async t => {
  const { open } = fixture(t);
  const { get, base } = await open();
  assert.equal((await get('custom-art/%ZZ', { method: 'DELETE' })).status, 400);
  assert.equal((await fetch(base + '/custom-art/%ZZ')).status, 400);
});

test('bed requires floor or two solid blocks below, and settles down when support is mined', () => {
  const f = new CabinBlockField();
  assert.equal(f.place('bed', 4, 2).error, 'unsupported');
  f.place('oak', 4, 1);
  assert.equal(f.place('bed', 4, 2).error, 'unsupported');
  f.place('oak', 5, 1);
  const elevated = f.place('bed', 4, 2).block;
  assert.ok(elevated);
  assert.equal(f.move(elevated, 8, 2).error, 'unsupported');
  const res1 = f.mine(4, 1);
  assert.equal(elevated.row, 2, 'cannot fall through remaining solid block at (5,1)');
  assert.equal(res1.falls.length, 0);
  const res2 = f.mine(5, 1);
  assert.equal(elevated.row, 0, 'settles cleanly to floor once both supports are gone');
  assert.ok(res2.falls.some(fall => fall.block === elevated && fall.fromRow === 2 && fall.toRow === 0));
});

test('house_living assigns distinct beds or split slots, and switching skits wakes sleeping pets', () => {
  const buildHouse = (extraBed = false) => {
    const f = new CabinBlockField();
    for (let x = 1; x <= 7; x++) f.place('oak', x, 2);
    for (const y of [0, 1]) f.place('log', 1, y);
    for (const y of [0, 1]) f.place('log', 7, y);
    f.place('door', 2, 0);
    f.place('bed', 3, 0);
    if (extraBed) f.place('bed', 5, 0);
    f.place('lantern', 4, 1);
    f.place('noteblock', 9, 0);
    f.place('noteblock', 10, 0);
    return f;
  };
  const runChoreo = (f) => {
    const q = new Map(), sleeps = [];
    let id = 0, wakes = 0;
    const point = () => ({ x: 200, y: 400 });
    const d = createCabinChoreo({
      field: f, roles: () => ['host', 'guest'], played: new Set(), point, hand: point, busy: () => false,
      later: (fn) => { q.set(++id, fn); return id; }, cancel: n => q.delete(n),
      move() { return 0; }, jump() {}, face() {}, look() {}, turn() {}, notice() {}, fly() {}, sound() {}, spark() {},
      celebrate() {}, status() {}, project() {}, update() {}, mine() {},
      note() {}, loot() {}, openBench() {}, feed() {}, toggle() {}, ignite() {},
      sleepOnBed: (r, bed, slot) => sleeps.push({ role: r, bedId: bed.id, slot }),
      wakeAll: () => { wakes++; },
    });
    assert.equal(d.play('house_living'), true);
    while (q.size) { const k = q.keys().next().value; const fn = q.get(k); q.delete(k); fn(); }
    assert.equal(sleeps.length, 2);
    assert.equal(d.play('noteblock_jam'), true);
    assert.ok(wakes >= 2, 'switching to noteblock_jam should call wakeAll');
    return sleeps;
  };
  const shared = runChoreo(buildHouse(false));
  assert.equal(shared[0].bedId, shared[1].bedId);
  assert.notEqual(shared[0].slot, shared[1].slot);
  const separate = runChoreo(buildHouse(true));
  assert.notEqual(separate[0].bedId, separate[1].bedId);
});
