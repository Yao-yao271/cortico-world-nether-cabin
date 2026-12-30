import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { editCabin, readCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';
import { CabinBlockField } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { createCabinMoments, MOMENTS } from '../cortico-world-nether-cabin/web/cabin-moments.js';
import { momentArt } from '../cortico-world-nether-cabin/web/cabin-moment-art.js';
import { walkingPath } from '../cortico-world-nether-cabin/web/cabin-world.js';

test('fitted rooms gain cells while a narrow resize preserves sparse layouts and undo positions', () => {
  const f=new CabinBlockField({width:1280,height:720,floor:64});
  assert.equal(f.cols,22);
  f.fixedSize=36;
  f.resize();
  assert.equal(f.cols,30);
  f.place('bed',28,0);
  f.place('oak',27,0);
  f.fixedSize=10;
  f.resize({width:460,height:490});
  assert.equal(f.at(29,0)?.type,'bed');
  assert.ok(f.undo());
  assert.equal(f.at(28,0)?.type,'bed');
  assert.ok(f.redo());
  f.resize({width:1280,height:720});
  assert.equal(f.at(27,0)?.type,'oak');
});

test('stamp save data only accepts known IDs, tolerates a future stamp on read and retains the old layout', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cabin-stamp-'));
  const file=path.join(dir,'nether-cabin.json');
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const layout={cols:22,blocks:[{type:'bed',layer:'fg',col:10,row:0}]};
  const old=editCabin(readCabin(null),{op:'saveLayout',layout}).next;
  const patch=prefs=>editCabin(old,{op:'updatePrefs',prefs});
  for (const prefs of [{momentMarks:['bad']},{momentMarks:['rain']},{momentMarks:'plane'},{roomScale:0},{roomScale:'60'},
    {momentMarks:[{role:'guest'}]},{momentMarks:Array(8).fill('book')}]) assert.throws(()=>patch(prefs));
  const {data,next}=patch({roomScale:60,sky:'rain',momentMarks:['stars','stars','book']});
  fs.writeFileSync(file,data);
  const saved=readCabin(file);
  assert.deepEqual(saved.prefs.momentMarks,['stars','book']);
  assert.equal(saved.prefs.roomScale,60);
  next.prefs.momentMarks=['plane','mirror','book','cake','stars','rain','snow','guard'];
  fs.writeFileSync(file,JSON.stringify(next));
  const migrated=readCabin(file);
  const marks=['plane','mirror','book','cake','stars','snow','guard'];
  assert.equal(MOMENTS.length,7);
  assert.equal(migrated.prefs.sky,'rain');
  assert.deepEqual(migrated.prefs.momentMarks,marks);
  assert.deepEqual(migrated.layout,old.layout);
  assert.deepEqual(editCabin(migrated,{op:'saveLayout',layout:migrated.layout,prefs:migrated.prefs}).next,migrated);
  next.prefs.momentMarks.push('unknown');
  next.prefs.roomScale=1234;
  fs.writeFileSync(file,JSON.stringify(next));
  const loaded=readCabin(file);
  assert.deepEqual(loaded.prefs.momentMarks,marks);
  assert.equal(loaded.prefs.roomScale,undefined);
  assert.deepEqual(loaded.layout,old.layout);
});

test('all built-in stamp and prop drawings are self-contained, with no fallback to user markup', () => {
  for (const id of [...MOMENTS.map(item=>item.id),'slice','star','flake','snowball']) {
    const svg=momentArt(id);
    assert.match(svg,/^<svg .*viewBox=.*<\/svg>$/s);
    assert.doesNotMatch(svg,/href|<script|<image|foreignObject|onload/i);
  }
  assert.equal(momentArt('rain'),'');
  assert.equal(momentArt('<g>'),'');
  assert.equal(momentArt('__proto__'),'');
});

// Deliver walk receipts independently of the clock so a late or lost arrival is reproducible.
function room() {
  const field = new CabinBlockField({cellSize:36, supplyMode:'quota'});
  const pets = { host:{phase:'idle',col:4,row:0}, guest:{phase:'idle',col:11,row:0} };
  const input = { roles:['host','guest'], enabled:true, sky:'clear' };
  const timers = new Map(), walks = new Map();
  const trips = [], events = [], collected = [], freed = [];
  let time = 0, serial = 0;
  function advance(ms) {
    const end = time + ms;
    while (timers.size) {
      const [id, job] = [...timers].sort((a,b) => a[1].at-b[1].at)[0];
      if (job.at > end) break;
      timers.delete(id);
      time = job.at;
      job.fn();
    }
    time = end;
  }
  const moments = createCabinMoments({
    field: () => field, roles: () => input.roles, state: role => pets[role],
    enabled: () => input.enabled, busy: () => input.busy, sky: () => input.sky, dim: () => input.dim,
    dragging: role => input.drag === role, moving: role => walks.has(role) || input.walker === role,
    now: () => time, random: () => .25,
    later(fn, ms) { timers.set(++serial, {at:time+ms,fn}); return serial; },
    cancel: id => timers.delete(id),
    point: role => ({x:field.colToX(pets[role].col),y:field.tierTopY(pets[role].row-1)}),
    canReach(role, col, row) {
      const end = walkingPath(field,pets[role],{col,row}).at(-1) || pets[role];
      return end.col === col && end.row === row;
    },
    move(role, col, row, options) { walks.set(role,{role,col,row,...options}); },
    free(role) {
      freed.push(role);
      const walk = walks.get(role);
      walks.delete(role);
      walk?.onFail('cancelled');
    },
    // All discoveries are unlocked so the recent-game penalty alone prevents repeats.
    seen: () => true, collect: id => collected.push(id),
    view(trip) {
      trips.push(trip);
      return {
        invite() { events.push('invite'); },
        approach() { events.push('approach'); },
        play(after) { events.push('play'); after(300, () => events.push('reply')); return 800; },
        dispose() { events.push('dispose'); },
      };
    },
  });
  function arrive(role, offset = 0) {
    const walk = walks.get(role);
    walks.delete(role);
    Object.assign(pets[role],{col:walk.col+offset,row:walk.row});
    walk.onArrive();
  }
  function tick(ms = 0) { advance(ms); moments.step(); }
  function finish() {
    advance(1600);
    for (const role of [...walks.keys()]) arrive(role);
    advance(1000);
  }
  function released() {
    assert.equal(moments.busy,false);
    assert.ok(!moments.held('host') && !moments.held('guest'));
    assert.equal(walks.size,0);
    assert.equal(timers.size,0);
  }
  return { field, pets, input, moments, trips, events, collected, freed, walks, tick, advance, arrive, finish, released };
}

test('an empty cabin supports natural invitations, alternating leads and a break between different games', () => {
  const r = room();
  const before = r.field.exportState();
  r.input.walker = 'guest';
  r.tick(4000);
  assert.equal(r.trips.length,0);
  assert.ok(r.moments.held('host'));
  r.input.walker = null;
  for (let i=0; i<3; i++) {
    r.tick(i ? 24000 : 500);
    assert.equal(r.trips.length,i+1);
    assert.ok(r.trips[i].auto && r.moments.held('host') && r.moments.held('guest'));
    assert.ok(r.moments.request('mirror'), 'a manual request cannot stack on the invitation');
    r.finish();
    r.released();
    assert.equal(r.collected.length,i+1);
    r.tick(2000);
    assert.equal(r.trips.length,i+1);
    assert.ok(r.moments.peaceful);
  }
  assert.notEqual(r.trips[0].lead,r.trips[1].lead);
  assert.equal(r.trips[0].lead,r.trips[2].lead);
  assert.equal(new Set(r.collected).size,3);
  assert.deepEqual(r.field.exportState(),before);
});

test('both walkers must arrive at the actual targets, and stale or duplicate callbacks cannot advance a new scene', () => {
  const r = room();
  assert.equal(r.moments.request('plane'),'');
  r.advance(1600);
  const stale = r.walks.get('guest');
  r.arrive('host');
  r.advance(20000);
  r.released();
  assert.equal(r.moments.request('mirror'),'');
  r.advance(1600);
  stale.onArrive();
  stale.onFail('cancelled');
  const first = r.walks.get('guest');
  r.arrive('guest');
  first.onArrive();
  assert.ok(r.moments.busy);
  assert.ok(!r.events.includes('play'));
  r.arrive('host',1);
  r.released();
  assert.ok(!r.events.includes('play'));
  assert.deepEqual(r.collected,[]);
});

test('manual play works with autonomy off, without spending real supplies or modifying furniture', () => {
  const r = room();
  r.input.enabled = false;
  r.tick(30000);
  assert.equal(r.trips.length,0);
  assert.ok(r.moments.request('cake'));
  r.field.place('cakebox',1,0);
  const before = r.field.exportState();
  assert.equal(r.moments.request('cake'),'');
  r.finish();
  assert.deepEqual(r.events,['invite','approach','play','reply','dispose']);
  assert.deepEqual(r.collected,['cake']);
  assert.deepEqual(r.field.exportState(),before);
  r.released();
});

test('unavailable pairs never invite, and one failed walk releases both partners', () => {
  const r = room();
  for (const patch of [{busy:true},{busy:false,drag:'host'},{drag:null,roles:['host']}]) {
    Object.assign(r.input,patch);
    r.tick(5000);
    assert.ok(r.moments.request('mirror'));
    r.released();
  }
  assert.deepEqual(r.events,[]);
  r.input.roles = ['host','guest'];
  assert.equal(r.moments.request('mirror'),'');
  r.advance(1600);
  r.walks.get('guest').onFail('blocked');
  r.advance(20000);
  r.released();
  assert.deepEqual(r.events,['invite','approach','dispose']);
  assert.deepEqual(r.collected,[]);
});

test('busy, dragging, solo, sleeping, stopping autoplay and direct interruption cancel pending replies', () => {
  for (const stop of [
    r => { r.input.busy = true; },
    r => { r.input.drag = 'guest'; },
    r => { r.input.roles = ['host']; },
    r => { r.pets.host.phase = 'sleeping'; },
    r => { r.input.enabled = false; },
    r => r.moments.interrupt(),
  ]) {
    const r = room();
    r.tick(4500);
    r.advance(1600);
    r.arrive('guest');
    r.arrive('host');
    assert.equal(r.events.at(-1),'play');
    stop(r);
    r.tick();
    r.advance(20000);
    r.released();
    assert.equal(r.events.at(-1),'dispose');
    assert.ok(!r.events.includes('reply'));
    assert.deepEqual(r.collected,[]);
  }
});

test('a solid partition, wrong weather and missing or removed props cannot produce a finished activity', () => {
  const blocked = room();
  for (let row=0; row<blocked.field.maxRows; row++) blocked.field.add({type:'oak',col:7,row});
  assert.ok(blocked.moments.request('plane'));
  blocked.tick(4500);
  assert.equal(blocked.trips.length,0);
  blocked.released();

  const r = room();
  r.input.sky = 'rain';
  assert.ok(r.moments.request('rain'));
  assert.ok(r.moments.request('snow'));
  r.input.sky = 'snow';
  assert.equal(r.moments.request('snow'),'');
  r.moments.interrupt();
  r.field.place('bookshelf',2,0,{layer:'bg'});
  assert.ok(r.moments.request('book'));
  r.field.place('bookshelf',2,0);
  assert.equal(r.moments.request('book'),'');
  r.advance(1600);
  r.field.mine(2,0);
  r.tick();
  r.released();
  assert.deepEqual(r.collected,[]);
});

test('a watcher can reach a chest top or cushion beside the bed and stops when the sleeper wakes', () => {
  for (const [type,row] of [['chest',1],['cushion',0]]) {
    const r = room();
    const bed = r.field.place('bed',9,0).block;
    for (const col of [7,8,11,12]) r.field.place(type,col,0);
    Object.assign(r.pets.guest,{phase:'sleeping',bedId:bed.id,col:bed.col,until:18000});
    r.input.dim = true;
    assert.ok(r.moments.request('mirror'));
    r.tick(4000);
    assert.equal(r.trips[0].item.id,'guard');
    r.advance(1600);
    assert.deepEqual([...r.walks.keys()],['host']);
    const watcher = r.walks.get('host');
    assert.equal(r.field.at(watcher.col,0).type,type);
    assert.equal(watcher.row,row);
    r.arrive('host');
    r.pets.guest.phase = 'idle';
    r.tick();
    r.advance(1000);
    r.released();
    assert.ok(!r.freed.includes('guest'));
    assert.ok(!r.events.includes('reply'));
    assert.deepEqual(r.collected,[]);
  }
});
