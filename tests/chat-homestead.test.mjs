import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCabinWorld } from '../cortico-world-nether-cabin/web/cabin-world.js';
import { houseSteps } from '../cortico-world-nether-cabin/web/cabin-homestead-plan.js';
import { PARLOR } from '../cortico-world-nether-cabin/web/cabin-parlor-data.js';

// Run the same room and travel callbacks as the cabin page without a real
// browser, saved data, or live council. Time advances one scheduled event at a time.
function setup(t,{stock={},roles=['host','guest'],blocks=[],autoBuild=false,parlor,
  width=1152,height=720,roomScale=75,guestX=width*.60,roll=.5}={}) {
  t.mock.method(Math,'random',()=>roll);
  class Element extends EventTarget {
    children=[]; dataset={}; style={setProperty(){}};
    classList={toggle(){},add(){},remove(){},contains(){return false;}};
    firstElementChild={style:{}};
    append(...children) { for (const n of children) {this.children.push(n);n.parentNode=this;} }
    prepend(n) { n.remove();this.children.unshift(n);n.parentNode=this; }
    remove() { if (this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this); }
    replaceChildren(...nodes) { this.children=[];this.append(...nodes); }
    setAttribute() {}
    querySelector(s) {
      return this.children.find(n=>s==='output'?n.tag==='output':s.includes('action="'+n.dataset.action+'"')) || null;
    }
    querySelectorAll() { return []; }
  }
  const timers=new Map(),moves=[],sounds=[],saves=[],calls=[],sleepers=new Map(),scores=[];
  let time=0,id=0;
  function later(fn,ms) { timers.set(++id,{at:time+ms,fn});return id; }
  const overrides={
    document:{createElement:tag=>Object.assign(new Element(),{tag})},window:new Element(),
    innerWidth:width,innerHeight:height,performance:{now:()=>time},
    setTimeout:later,clearTimeout:key=>timers.delete(key),
    requestAnimationFrame:fn=>later(()=>fn(time),32),cancelAnimationFrame:key=>timers.delete(key),
  };
  let room;
  t.after(()=>room?.destroy());
  for (const [k,value] of Object.entries(overrides)) {
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value,writable:true,configurable:true});
    t.after(()=>{if(old) Object.defineProperty(globalThis,k,old);else delete globalThis[k];});
  }
  const bodies={host:{layout:{x:width*.36}},guest:{layout:{x:guestX}}};
  room=createCabinWorld({
    stageRoot:new Element(),getRoles:()=>roles,getBodies:()=>bodies,getMotionMode:()=>'low',
    placeRole(r,x){bodies[r].layout.x=x;},
    setBedPose(r,pose){if(pose) sleepers.set(r,pose);else sleepers.delete(r);},
    walkRole(r,x){moves.push(r);bodies[r].layout.x=x;return 'arrived';},
    playSound:name=>sounds.push(name),councilMode:()=>'live',consult:()=>calls.push('model'),
    pocketAdapter:{enabled:true,open:()=>calls.push('phone')},
    saveState:data=>{ saves.push(data.prefs.homestead);scores.push(data.prefs.parlor); },
    loadState:()=>({layout:{blocks},prefs:{autoBuild,roomScale,homestead:stock,parlor}}),
  });
  async function until(test) {
    for(let count=0;count<3000;count++) {
      await Promise.resolve();await Promise.resolve();
      if(test()) return;
      const [key,event]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0] || [];
      assert.ok(event,'expected another scheduled action');
      timers.delete(key);
      time=event.at;
      event.fn();
    }
    assert.fail('room did not reach target, phase '+room.chatStatus()?.phase);
  }
  assert.equal(room.chatStatus(),null);
  room.enter();
  return {room,until,moves,sounds,saves,calls,sleepers,scores,status:room.chatStatus,act:room.chatAction,
    tick:ms=>{const end=time+ms;return until(()=>time>=end);}};
}

const started={ok:true,code:'started'};
const paused={ok:true,code:'paused'};

test('two visitors invite each other without chat and alternate first move after a completed game',async t=>{
  // The fallback lounge now draws from all seven activities. Ask its
  // random source for a four-in-a-row invitation to test first moves.
  const choices=Object.keys(PARLOR),roll=(choices.indexOf('four')+.5)/choices.length;
  const {act,status,room,until,tick,scores,calls}=setup(t,{blocks:null,stock:{complete:true},autoBuild:true,roll});
  const original=room.getBlocks().map(b=>[b.type,b.col,b.row]);
  await until(()=>status().activity?.ply>=2);
  assert.equal(status().activity.first,'host');
  assert.equal(status().activity.kind,'four');
  assert.equal(act({action:'gather',material:'wood',count:1}).code,'busy');
  await until(()=>status().activity?.phase==='finish');
  const result=status().parlor;
  assert.equal(result.host+result.guest+result.draw,1);
  assert.equal(result.last.ply,status().activity.ply);
  assert.deepEqual(scores.at(-1),result);
  assert.deepEqual(act({action:'pause'}),paused);
  assert.deepEqual(act({action:'play',game:'gomoku'}),started);
  assert.equal(status().activity.first,'guest');
  await until(()=>status().activity.ply>0);
  room.onPetPressed('guest');
  await tick(1500);
  assert.equal(status().activity,null);
  assert.deepEqual(status().parlor,result);
  assert.deepEqual(room.getBlocks().map(b=>[b.type,b.col,b.row]),original);
  assert.deepEqual(calls,[]);
});

test('local television and records can be requested solo, with no phone, game or model side effects',async t=>{
  const {act,status,until,calls,room}=setup(t,{roles:['host']});
  for(const game of ['four','volley','bridge','berries','snowball','fishing','bakery','paint'])assert.equal(act({action:'play',game}).code,'need_pair');
  for (const game of ['record','tv']) {
    assert.deepEqual(act({action:'play',game}),started);
    await until(()=>status().activity?.phase==='play');
    assert.equal(status().activity.kind,game);
    await until(()=>!status().activity);
  }
  assert.equal(status().parlor.last,undefined);
  assert.deepEqual(calls,[]);
  assert.deepEqual(room.getBlocks(),[]);
});

test('closing a room mid-game leaves no scores or delayed saves and respects the opt-out',async t=>{
  const parlor={auto:false,host:0,guest:0,draw:0};
  const {act,status,room,until,tick,scores,calls}=setup(t,{parlor,autoBuild:true,stock:{complete:true}});
  await tick(125000);
  assert.ok(scores.every(s=>s.last===undefined));
  assert.equal(status().activity,null);
  await until(()=>status().phase==='complete');
  assert.deepEqual(act({action:'play',game:'four'}),started);
  await until(()=>status().activity?.ply>=1);
  room.prepareExit();
  assert.deepEqual(scores.at(-1),parlor);
  assert.equal(status(),null);
  assert.deepEqual(calls,[]);
});

test('gather waits for a return trip, stops at the requested amount and never orders a house',async t=>{
  const {act,status,room,until,tick,moves,saves,calls,sounds}=setup(t,{autoBuild:true});
  assert.equal(status().duo,true);
  assert.deepEqual(act({action:'gather',material:'wood',count:6,place:'maple'}),started);
  assert.equal(status().phase,'plan');
  assert.equal(act({action:'build'}).code,'busy');
  await until(()=>sounds.includes('blockPickup'));
  assert.equal(status().stock.wood,0);
  await until(()=>status().phase==='paused');
  assert.equal(status().stock.wood,6);
  assert.equal(status().stock.stone,0);
  assert.equal(saves.at(-1).wood,6);
  assert.deepEqual(new Set(moves),new Set(['host','guest']));
  await tick(18000);
  assert.equal(status().stock.wood,6);
  assert.equal(room.getBlocks().length,0);
  assert.deepEqual(calls,[]);
  room.prepareExit();
  assert.equal(status(),null);
  assert.equal(act({action:'build'}).code,'unavailable');
});

test('craft gathers only missing ingredients and pays for exactly one requested tool at the bench',async t=>{
  const {act,status,until,saves,calls,sounds}=setup(t,{stock:{wood:1}});
  assert.deepEqual(act({action:'craft',tool:'pick',place:'creek'}),started);
  await until(()=>status().phase==='craft');
  assert.deepEqual([status().stock.wood,status().stock.stone,status().stock.pick],[2,2,false]);
  assert.ok(saves.some(s=>s.wood===2 && s.stone===2));
  await until(()=>status().phase==='paused');
  assert.deepEqual([status().stock.wood,status().stock.stone,status().stock.pick,status().stock.axe],[0,0,true,false]);
  assert.equal(act({action:'craft',tool:'pick'}).code,'done');
  assert.equal(sounds.filter(n=>n==='craftSuccess').length,1);
  assert.deepEqual(calls,[]);
});

test('pausing a harvest credits only delivered loads and cancelling a stocked craft spends nothing',async t=>{
  const {act,status,until,tick,saves}=setup(t,{roles:['host'],stock:{axe:true,stone:2}});
  assert.equal(status().duo,false);
  assert.deepEqual(act({action:'gather',material:'wood',count:8}),started);
  await until(()=>status().phase==='harvest' && status().stock.wood===4);
  assert.deepEqual(act({action:'pause'}),paused);
  await tick(3000);
  assert.equal(status().stock.wood,4);
  assert.deepEqual(act({action:'craft',tool:'pick'}),started);
  assert.equal(status().stock.pick,false);
  assert.deepEqual(act({action:'pause'}),paused);
  await tick(3000);
  assert.deepEqual([saves.at(-1).wood,saves.at(-1).stone,saves.at(-1).pick],[4,2,false]);
});

test('chat build uses real steps and the requested route with no additional model turn',async t=>{
  const {act,status,room,until,calls,saves}=setup(t);
  const plan={place:'creek',style:'watch',priority:'stone'};
  assert.deepEqual(act({action:'build',...plan}),started);
  await until(()=>status().phase==='build' && status().placed>0);
  const total=houseSteps(0,plan.style).length;
  assert.equal(status().total,total);
  assert.ok(status().placed<total);
  await until(()=>status().phase==='complete');
  assert.equal(status().placed,total);
  assert.equal(room.getBlocks().length,total);
  assert.deepEqual(saves.at(-1).lastTrip,plan);
  assert.deepEqual(calls,[]);
});

test('manual intervention cancels pickups and rolls back provisional tiles while keeping paid-in stock',async t=>{
  const {act,status,room,until,tick,sounds,saves,calls}=setup(t);
  assert.deepEqual(act({action:'gather',material:'stone',count:3}),started);
  await until(()=>sounds.includes('blockPickup'));
  room.onPetPressed('guest');
  await tick(3000);
  assert.equal(status().stock.stone,0);
  assert.equal(status().phase,'paused');
  assert.deepEqual(act({action:'build'}),started);
  await until(()=>status().phase==='build' && status().placed>0);
  room.onPetPressed('host');
  assert.equal(room.getBlocks().length,0);
  assert.equal(status().phase,'paused');
  assert.deepEqual([saves.at(-1).wood,saves.at(-1).stone],[21,13]);
  assert.deepEqual(act({action:'build'}),started);
  await until(()=>status().phase==='complete');
  assert.equal(room.getBlocks().length,34);
  assert.deepEqual([status().stock.wood,status().stock.stone],[0,0]);
  assert.deepEqual(calls,[]);
});

test('play reuses cabin interactions and malformed commands leave stock alone',t=>{
  const {act,status}=setup(t,{stock:{stone:99}});
  const initial=status();
  for(const cmd of [null,{action:'craft',tool:'constructor'},{action:'gather',material:'wood',count:9},
    {action:'build',style:'other'},{action:'play',game:'other'}]) assert.equal(act(cmd).code,'invalid');
  assert.equal(act({action:'gather',material:'stone',count:1}).code,'stock_full');
  assert.equal(act({action:'play',game:'nap'}).code,'unreachable');
  assert.deepEqual(status(),initial);
  for(const game of ['read','ball']) {
    assert.deepEqual(act({action:'play',game}),started);
    assert.equal(status().phase,'play');
    assert.equal(act({action:'build'}).code,'busy');
    assert.deepEqual(act({action:'pause'}),paused);
  }
});

test('the furnished starter room supports a real trip, shared reading and a reachable bed',async t=>{
  const {act,status,room,until,sleepers}=setup(t,{blocks:null,guestX:730});
  assert.ok(room.getBlocks().some(b=>b.type==='bed'));
  assert.deepEqual(act({action:'gather',material:'stone',count:1}),started);
  await until(()=>status().phase==='paused');
  assert.equal(status().stock.stone,1);
  assert.deepEqual(act({action:'play',game:'read'}),started);
  assert.deepEqual(act({action:'pause'}),paused);
  assert.deepEqual(act({action:'play',game:'nap'}),started);
  await until(()=>status().phase!=='play');
  assert.equal(sleepers.size,2);
  assert.ok([...sleepers.values()].every(pose=>pose.shared));
  assert.equal(status().stock.stone,1);
});

for (const [width,height,roomScale] of [[640,360,75],[768,480,100],[1280,720,60]]) {
  test(`starter room supports collecting and building at ${width}×${height}, scale ${roomScale}%`,async t=>{
    const {act,status,room,until,calls}=setup(t,{width,height,roomScale,blocks:null});
    const original=room.getBlocks().length;
    assert.deepEqual(act({action:'gather',material:'wood',count:2}),started);
    await until(()=>status().phase==='paused');
    assert.equal(status().stock.wood,2);
    assert.deepEqual(act({action:'build'}),started);
    await until(()=>status().phase==='complete');
    assert.equal(room.getBlocks().length,original+34);
    assert.deepEqual(calls,[]);
  });
}
