import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCabin, editCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';
import { CabinBlockField } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { createHomestead, materialCost, nextJob } from '../cortico-world-nether-cabin/web/cabin-homestead.js';
import { houseSteps } from '../cortico-world-nether-cabin/web/cabin-homestead-plan.js';

const empty={wood:0,stone:0,axe:false,pick:false,paused:false,complete:false};
const cost=materialCost(houseSteps(1));
const noop=()=>{};
function setup(saved={},actors=['host','guest']) {
  const field=new CabinBlockField({floor:64});
  const pos={host:{x:410,y:656}, guest:{x:800,y:656}};
  const clock=new Map(),log=[],deliveries=[],craft=[],strokes=[],moves=[];
  let id=0,now=0;
  globalThis.requestAnimationFrame=()=>-1;
  globalThis.cancelAnimationFrame=noop;
  const ctx={
    field,point:r=>pos[r],hand:r=>pos[r],name:r=>r,roles:()=>actors,canReach:()=>true,
    dragging:()=>false,blocked:()=>false,face:noop,turn:noop,gaze:noop,begin:noop,end:noop,
    sound:noop,project:noop,fly:noop,nod:noop,render:noop,spark:noop,notice:noop,release:noop,
    view:()=>({scout:noop,reveal:noop,bench:noop,collect:noop,drop:noop,build:noop,
      clear:noop,spent:noop,swing:(role,kind)=>strokes.push([role,kind]),craft:k=>craft.push(k)}),
    move(role,col,row,cb) {
      moves.push(role);
      pos[role]={x:field.colToX(col),y:field.tierTopY(-1)};
      cb.onArrive();
    },
    later(fn,ms) {clock.set(++id,{at:now+ms,fn});return id;},
    cancel(timer) {clock.delete(timer);},
    status:info=>{if (info) log.push(info.phase);},
    save:()=>deliveries.push(home.snapshot()),
    finish:()=>log.push('done'),
  };
  const home=createHomestead(ctx,saved);
  function until(ok) {
    for (let n=0;n<300 && !ok();n++) {
      assert.ok(clock.size,'expected another timer');
      const [timer,{at,fn}]=[...clock].sort((a,b)=>a[1].at-b[1].at)[0];
      clock.delete(timer);
      now=at;
      fn();
    }
    assert.ok(ok());
  }
  return {ctx,field,home,until,log,deliveries,craft,strokes,moves,clock};
}

test('real arrival, delivery and tools gate each stage of the job',()=>{
  const {home,until,log,deliveries,craft,strokes,field,clock}=setup();
  assert.deepEqual(cost,{wood:21,stone:13});
  assert.equal(home.start(true),'');
  assert.ok(home.start(true));
  until(()=>!home.busy);
  assert.deepEqual([...new Set(log)],['explore','collect','craft','harvest','build','done']);
  assert.deepEqual(craft,['axe','pick']);
  assert.deepEqual(deliveries.map(s=>[s.wood,s.stone]),[[4,3],[2,2],[0,0],[11,7],[21,13]]);
  for (const [role,kind] of [['host','wood'],['guest','stone']]) {
    assert.equal(strokes.filter(([r,k])=>role===r && kind===k).length,6);
  }
  assert.deepEqual(home.snapshot(),{...empty,axe:true,pick:true,complete:true});
  assert.equal(clock.size,0);
  assert.equal(field.detectHouses().length,1);
  assert.ok(field.undo());
  assert.equal(field.blocks.length,0);
  assert.ok(field.redo());
  assert.equal(field.blocks.length,34);
});

test('a paused job keeps deposited materials, removes incomplete walls and never charges twice',()=>{
  const first=setup();
  first.home.start();
  first.until(()=>first.home.snapshot().axe);
  first.home.stop();
  const saved=first.home.snapshot();
  assert.deepEqual(saved,{...empty,wood:2,stone:2,axe:true,paused:true});
  assert.deepEqual(nextJob(saved,cost),{type:'craft',tool:'pick'});
  const second=setup(saved);
  second.home.start();
  second.until(()=>second.field.blocks.length>=4);
  assert.deepEqual(second.craft,['pick']);
  assert.equal(second.field.exportState().layout.blocks.length,0);
  second.home.stop();
  assert.equal(second.field.blocks.length,0);
  assert.equal(second.clock.size,0);
  const third=setup(second.home.snapshot());
  third.home.start();
  third.until(()=>!third.home.busy);
  assert.deepEqual([...new Set(third.log)],['build','done']);
  assert.equal(third.field.blocks.length,34);
  assert.ok(third.home.complete);
});

test('a single visiting pet can do both jobs without inventing a helper',()=>{
  const {home,until,strokes,moves}=setup({},['guest']);
  home.start();
  until(()=>!home.busy);
  assert.ok(home.complete);
  assert.deepEqual([...new Set(moves)],['guest']);
  assert.deepEqual([...new Set(strokes.map(([,k])=>k))],['wood','stone']);
});

test('failed or stale movement cannot award resources or disturb a new job',()=>{
  const {home,ctx,until,field,clock}=setup();
  const delayed=[];
  ctx.move=(_r,_c,_y,cb)=>delayed.push(cb);
  home.start();
  until(()=>delayed.length===2);
  delayed[0].onFail();
  assert.deepEqual(home.snapshot(),{...empty,paused:true});
  home.start();
  delayed[1].onArrive();
  delayed[0].onFail();
  assert.ok(home.busy);
  until(()=>delayed.length===4);
  delayed[2].onArrive(); // the body has not reached the target
  assert.ok(!home.busy);
  assert.equal(clock.size,0);
  home.start();
  until(()=>!home.busy); // lost callback
  assert.equal(field.blocks.length,0);
  assert.deepEqual(home.snapshot(),{...empty,paused:true});
});

test('room saves whitelist only counters and switches and reject invalid stocks',()=>{
  const state=readCabin();
  const update=homestead=>editCabin(state,{op:'updatePrefs',prefs:{homestead}}).next.prefs;
  assert.deepEqual(update({...empty,name:'visitor',route:[1]}).homestead,empty);
  for (const patch of [{wood:100},{stone:-1},{axe:'yes'},{complete:1},{pick:null},{paused:0},{wood:1.1}]) {
    assert.throws(()=>update({...empty,...patch}),TypeError);
  }
  assert.equal(state.prefs.homestead,undefined);
});
