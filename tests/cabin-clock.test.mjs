import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCabinClock } from '../cortico-world-nether-cabin/web/cabin-clock.js';

function room(mode='fullscreen', focused=true) {
  const window=new EventTarget(), document=new EventTarget();
  const frames=new Map(), timers=new Map();
  let id=0, now=0;
  Object.assign(document,{documentElement:{dataset:{view:mode}},hidden:false,hasFocus:()=>focused});
  Object.assign(window,{
    document,performance:{now:()=>now},
    requestAnimationFrame(fn) { frames.set(++id,fn); return id; },
    cancelAnimationFrame(key) { frames.delete(key); },
    setTimeout(fn,ms) { timers.set(++id,{fn,ms}); return id; },
    clearTimeout(key) { timers.delete(key); },
  });
  const clock=createCabinClock(window);
  return {
    clock,frames,timers,
    focus(value) { focused=value; window.dispatchEvent(new Event(value?'focus':'blur')); },
    hide(value) { document.hidden=value; document.dispatchEvent(new Event('visibilitychange')); },
    tick() {
      assert.equal(frames.size+timers.size,1,'one shared wakeup');
      if (timers.size) {
        const [key,{fn,ms}]=timers.entries().next().value;
        timers.delete(key);
        now+=ms;
        fn();
      } else {
        const [key,fn]=frames.entries().next().value;
        frames.delete(key);
        now+=16;
        fn(now);
      }
    },
  };
}

test('ordinary pages keep native frame handles and pause only on document hide',()=>{
  for (const mode of ['','desktop','stage-room','Fullscreen']) {
    const r=room(mode);
    assert.equal(r.clock.fullscreen,false);
    const key=r.clock.request(()=>assert.fail('cancelled frame ran'));
    r.focus(false);
    assert.equal(r.clock.paused,false);
    r.hide(true);
    assert.equal(r.clock.paused,true);
    assert.equal(r.clock.background,false);
    assert.ok(r.frames.has(key));
    assert.equal(r.timers.size,0);
    r.clock.cancel(key);
    assert.equal(r.frames.size,0);
    r.hide(false);
    assert.equal(r.clock.paused,false);
  }
});

test('Alt+Tab moves a pending walk to a shared slow timer and resumes it once',()=>{
  const r=room(), {clock}=r;
  const muted=[];
  const unwatch=clock.watch(value=>muted.push(value));
  let elapsed=0, last=0, steps=0, walk;
  function advance(time) {
    elapsed+=clock.delta(time-last);
    last=time;
    steps++;
    walk=clock.request(advance);
  }
  walk=clock.request(advance);
  const parked=r.frames.values().next().value;
  r.focus(false);
  assert.equal(r.frames.size,0);
  assert.equal(r.timers.size,1);
  r.hide(true);
  assert.equal(clock.paused,false);
  parked(40);
  assert.equal(steps,0);
  for (let i=0;i<12;i++) r.tick();
  assert.ok(elapsed>=900 && elapsed<=1200,'low frame rate must not slow the walk');
  assert.equal(clock.delta(60000),160);
  const stale=r.timers.values().next().value.fn;
  r.hide(false);
  assert.equal(clock.background,true,'a visible but unfocused window stays quiet');
  r.focus(true);
  stale();
  assert.equal(r.timers.size,0);
  r.tick();
  assert.equal(steps,13);
  assert.equal(clock.delta(60000),42);
  assert.equal(clock.delta(60000,55),55);
  assert.equal(clock.delta(-1),0);
  clock.cancel(walk);
  unwatch();
  r.focus(false);
  assert.deepEqual(muted,[false,true,false]);
  assert.equal(r.frames.size+r.timers.size,0);
});

test('hidden and initially unfocused rooms keep one cancellable batch for both actors',()=>{
  const r=room('fullscreen',false), {clock}=r;
  assert.equal(clock.background,true);
  const calls=[];
  let second;
  clock.request(time=>{
    calls.push(time);
    clock.cancel(second);
    clock.request(next=>calls.push(next));
  });
  second=clock.request(()=>calls.push('cancelled'));
  clock.request(time=>calls.push(time));
  r.tick();
  assert.deepEqual(calls,[80,80]);
  r.hide(true);
  r.focus(true);
  assert.equal(clock.background,true,'focus alone cannot resume a hidden window');
  r.tick();
  assert.deepEqual(calls,[80,80,160]);
  assert.equal(r.timers.size,0);
  r.hide(false);
  assert.equal(clock.background,false);
  r.hide(true);
  assert.equal(clock.background,true);
  const key=clock.request(()=>assert.fail('cancelled timer ran'));
  clock.cancel(key);
  assert.equal(r.timers.size,0);
});
