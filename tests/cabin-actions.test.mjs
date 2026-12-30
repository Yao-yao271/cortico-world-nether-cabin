import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CabinBlockField } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { canLift, createBlockActions, deliveryPlan } from '../cortico-world-nether-cabin/web/cabin-actions.js';
import { walkingPath } from '../cortico-world-nether-cabin/web/cabin-world.js';

function room(t) {
  const field = new CabinBlockField({cellSize:36, supplyMode:'quota'});
  const cells = {host:{col:2,row:0}, guest:{col:16,row:0}};
  const frames = new Map(), poses = [], renders = [];
  let serial = 0, now = 0;
  for (const [name,fn] of Object.entries({
    requestAnimationFrame(cb) { frames.set(++serial,cb); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value:fn,configurable:true});
    t.after(() => descriptor ? Object.defineProperty(globalThis,name,descriptor) : delete globalThis[name]);
  }
  const point = role => ({x:field.colToX(cells[role].col),y:field.tierTopY(cells[role].row-1)});
  const canReach = (role,col,row) => {
    const end = walkingPath(field,cells[role],{col,row}).at(-1) || cells[role];
    return end.col===col && end.row===row;
  };
  const r = {field,cells,poses,renders,roles:['host','guest'],edits:0};
  const noop = () => {};
  const ctx = {
    field, point, hand:point, path:walkingPath, canReach, roles:()=>r.roles, now:()=>now, blocked:()=>r.blocked, reduced:()=>false,
    sound:noop, face:noop, turn:noop, gaze:noop, spark:noop, squish:noop, fly:noop, notice:noop, free:noop, end:noop,
    begin(actors) { r.lead=actors[0]; },
    move(role,col,row,opts) {
      if (!canReach(role,col,row)) return opts.onFail('blocked');
      cells[role]={col,row};
      opts.onArrive();
    },
    view:{
      pose(role,kind) { poses.push([role,kind]); },
      projectile(block,p) {
        if (block) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        r.flying=!!block;
      },
      clear() { r.flying=false; },
      tick:noop, hit:noop,
    },
    render() { renders.push(field.exportState()); },
    hide(block,hidden) { r.hidden=hidden; },
    phase(kind) { r.phase=kind; },
    update() { r.edits++; },
  };
  const actions = createBlockActions(ctx);
  function until(done) {
    for (let i=0; !done(); i++) {
      assert.ok(i<1000 && frames.size,'activity failed to reach the requested phase');
      now+=40;
      for (const [id,frame] of [...frames]) if (frames.delete(id)) frame(now);
    }
  }
  function finish() {
    until(()=>!actions.busy);
    assert.equal(frames.size,0);
    assert.ok(!r.hidden && !r.flying && !r.phase);
    assert.ok(!field.blocks.some(b=>b.temporary || b.carriedBy));
  }
  const plan = (kind,block) => deliveryPlan(ctx,kind,'host',block,{col:10,row:0});
  return Object.assign(r,{actions,until,finish,plan});
}

for (const kind of ['carry','throw']) {
  test(kind+' saves the origin in transit, restores on interruption and commits one undoable move', t => {
    const r=room(t), {field,actions}=r;
    const block=field.place('log',5,0).block;
    const before=field.exportState(), edits=field.past.length;
    const plan=r.plan(kind,block);
    assert.ok(plan);
    assert.ok(actions.perform(block,plan,'host'));
    r.until(()=>kind==='throw' ? r.flying : r.hidden);
    assert.ok(!canLift(field,block));
    assert.deepEqual(field.exportState(),before);
    assert.equal(actions.practice(true),false);
    if (kind==='carry') actions.stop();
    else r.blocked=true;
    r.finish();
    assert.equal(field.at(5,0),block);
    assert.deepEqual(field.exportState(),before);
    assert.equal(field.past.length,edits);
    assert.equal(r.edits,0);

    r.blocked=false;
    assert.ok(actions.perform(block,plan,'host'));
    r.finish();
    assert.equal(r.edits,1);
    assert.equal(field.past.length,edits+1);
    assert.equal(field.at(plan.landing.col,plan.landing.row),block);
    assert.ok(!field.at(5,0));
    const after=field.exportState();
    assert.deepEqual(after.layout.inventory,before.layout.inventory);
    assert.equal(after.layout.blocks.length,1);
    assert.ok(field.undo());
    assert.deepEqual(field.exportState(),before);
    assert.ok(field.redo());
    assert.deepEqual(field.exportState(),after);
  });
}

test('a wall prevents practice and delivery without opening a route through the house', t => {
  const r=room(t), {field,actions}=r;
  for (let row=0; row<field.maxRows; row++) field.add({type:'oak',col:7,row});
  const block=field.place('glass',5,0).block;
  const before=field.exportState();
  assert.equal(actions.practice(true),false);
  const plan=r.plan('carry',block);
  assert.equal(plan,undefined,'a wall should prevent even the first swing');
  r.finish();
  assert.equal(field.at(5,0),block);
  assert.equal(r.edits,0);
  assert.deepEqual(field.exportState(),before);
});

test('automatic practice trades catches and leaders without saving props or crediting inventory', t => {
  const r=room(t), {field,actions}=r;
  const before=field.exportState();
  const leaders=[];
  for (let i=0; i<2; i++) {
    r.poses.length=0;
    assert.ok(actions.practice(true));
    leaders.push(r.lead);
    r.until(()=>field.blocks.some(b=>b.temporary));
    assert.deepEqual(field.exportState(),before);
    r.finish();
    const catches=r.poses.filter(([,kind])=>kind==='catch').map(([role])=>role);
    assert.deepEqual(catches,[r.roles.find(role=>role!==r.lead),r.lead]);
    assert.ok(r.poses.some(([,kind])=>kind==='chase'));
  }
  assert.notEqual(leaders[0],leaders[1]);
  for (const state of r.renders) assert.deepEqual(state,before);
  assert.deepEqual(field.exportState(),before);
  assert.equal(field.past.length,0);
});

test('a new obstacle interrupts the pass and sends a pet after the loose piece, never a phantom catch', t => {
  const r=room(t), {field,actions,cells}=r;
  assert.ok(actions.practice(true));
  r.until(()=>field.blocks.some(b=>b.temporary));
  const col=Math.round((cells.host.col+cells.guest.col)/2);
  for (let row=0; row<4; row++) field.add({type:'oak',col,row});
  const house=field.exportState();
  r.until(()=>r.flying);
  r.finish();
  assert.ok(!r.poses.some(([,kind])=>kind==='catch'));
  assert.ok(r.poses.some(([,kind])=>kind==='chase'));
  assert.deepEqual(field.exportState(),house);
  assert.equal(r.edits,0);
});

test('switching to solo cancels the relay, then the single pet retrieves a missed throw', t => {
  const r=room(t), {field,actions}=r;
  const before=field.exportState();
  assert.ok(actions.practice(true));
  r.until(()=>r.flying);
  r.roles=['host'];
  r.finish();
  assert.deepEqual(field.exportState(),before);
  r.poses.length=0;
  assert.ok(actions.practice());
  r.until(()=>r.flying);
  r.until(()=>field.blocks.some(b=>b.temporary));
  assert.deepEqual(field.exportState(),before);
  r.finish();
  assert.ok(r.poses.every(([role,kind])=>role==='host' && kind!=='catch'));
  assert.ok(r.poses.some(([,kind])=>kind==='chase'));
  assert.deepEqual(field.exportState(),before);
  assert.equal(r.edits,0);
});
