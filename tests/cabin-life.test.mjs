import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CabinBlockField,
  BLOCK_TYPES,
  bedBlanketSvg,
  blockCells,
  blockDims,
  blockSvg,
  footprintCells,
} from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { BLUEPRINTS, findSite, planBlueprintBuild } from '../cortico-world-nether-cabin/web/cabin-blueprints.js';
import { readCabin, editCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';
import { createCabinWorld, walkingPath } from '../cortico-world-nether-cabin/web/cabin-world.js';
import { createCabinLife } from '../cortico-world-nether-cabin/web/cabin-life.js';

test('multi-tile door (1x2) and bed (2x1) enforce atomic footprint, quota conservation, undo/redo, and facing', () => {
  assert.deepEqual(blockDims('door'), { w: 1, h: 2 });
  assert.deepEqual(blockDims('bed'), { w: 2, h: 1 });
  assert.deepEqual(blockCells('door', 3, 0), [{ col: 3, row: 0 }, { col: 3, row: 1 }]);
  assert.deepEqual(blockCells('bed', 4, 0), [{ col: 4, row: 0 }, { col: 5, row: 0 }]);
  assert.match(blockSvg('door', { open: false }), /viewBox="0 0 16 32"/);
  assert.match(blockSvg('door', { open: true }), /viewBox="0 0 16 32"/);
  assert.notEqual(blockSvg('door', { open: false }), blockSvg('door', { open: true }));
  assert.match(blockSvg('bed'), /viewBox="0 0 32 16"/);
  assert.match(bedBlanketSvg(), /viewBox="0 0 32 16"/);

  const f = new CabinBlockField({ supplyMode: 'quota', quotas: { door: 1, bed: 1, oak: 4 } });
  const door = f.place('door', 2, 0).block;
  assert.ok(door);
  assert.equal(f.blocks.length, 1);
  assert.equal(f.inventory.door, 0);
  assert.equal(f.at(2, 0), door);
  assert.equal(f.at(2, 1), door);
  assert.equal(f.place('oak', 2, 1).error, 'occupied');

  // Mine from the upper half -> whole door disappears, single credit drop
  const mined = f.mine(2, 1);
  assert.equal(mined.block, door);
  assert.equal(f.blocks.length, 0);
  assert.equal(f.at(2, 0), undefined);
  assert.equal(f.at(2, 1), undefined);
  assert.equal(f.collect(mined.drop.id), true);
  assert.equal(f.inventory.door, 1);

  assert.equal(f.undo(), true);
  assert.equal(f.inventory.door, 0);
  assert.equal(f.at(2, 1)?.type, 'door');
  assert.equal(f.redo(), true);
  assert.equal(f.inventory.door, 1);

  // Bed 2x1: edge snap at rightmost column, 1-col slide, facing flip
  const snapped = f.resolvePlaceAnchor('bed', f.cols - 1, 0, 'fg', false);
  assert.equal(snapped?.col, f.cols - 2);
  const bed = f.place('bed', f.cols - 1, 0, { snap: true, state: { facing: 'left' } }).block;
  assert.ok(bed);
  assert.equal(bed.col, f.cols - 2);
  assert.equal(f.inventory.bed, 0);
  assert.equal(f.at(f.cols - 1, 0), bed);
  assert.equal(f.move(bed, f.cols - 3, 0).block, bed);
  assert.equal(f.at(f.cols - 1, 0), undefined);
  assert.equal(f.at(f.cols - 3, 0), bed);
  assert.equal(f.at(f.cols - 2, 0), bed);
  f.toggle(bed, 'user');
  assert.equal(bed.state.facing, 'right');
  assert.equal(f.exportState().layout.blocks[0].state.facing, 'right');

  // Shift-replace 2x1 bed over two oak blocks refunds both oak blocks cleanly
  f.place('oak', 0, 0);
  f.place('oak', 1, 0);
  assert.equal(f.inventory.oak, 2);
  assert.equal(f.place('bed', 0, 0, { replace: true }).error, 'short');
  f.configure({ supplyMode: 'creative' });
  const replaced = f.place('bed', 0, 0, { replace: true }).block;
  assert.ok(replaced);
  assert.equal(f.at(0, 0), replaced);
  assert.equal(f.at(1, 0), replaced);
  assert.equal(f.blocks.filter(b => b.type === 'oak').length, 0);

  // Shift-replace 1x1 oak onto the right half of bed removes entire bed (no half-block left)
  const oak = f.place('oak', 1, 0, { replace: true }).block;
  assert.ok(oak);
  assert.equal(f.at(0, 0), undefined);
  assert.equal(f.at(1, 0), oak);
});

test('multi-tile redstone powers 1x2 door from top cell, pistons refuse multi-tile blocks, houses detect open/closed 1x2 doors', () => {
  const f = new CabinBlockField();
  const door = f.place('door', 3, 0).block;
  const topLever = f.place('lever', 4, 1).block;
  f.toggle(topLever);
  assert.equal(door.state.powered, true);
  assert.equal(door.state.open, true);
  f.toggle(topLever);
  assert.equal(door.state.open, false);

  // Piston refuses to push bed (2x1) or door (1x2)
  const bed = f.place('bed', 7, 0).block;
  const pLever = f.place('lever', 5, 0).block;
  f.place('piston', 6, 0, { state: { dir: 'right' } });
  f.toggle(pLever);
  assert.equal(bed.col, 7);
  assert.equal(f.at(8, 0), bed);

  // House detection works with both closed and open 1x2 door
  const h = new CabinBlockField();
  for (let x = 1; x <= 5; x++) h.place('oak', x, 2);
  h.place('door', 1, 0);
  h.place('log', 5, 0);
  h.place('log', 5, 1);
  h.place('lantern', 4, 0);
  assert.equal(h.detectHouses().length, 1);
  h.toggle(h.at(1, 0));
  assert.equal(h.at(1, 0).state.open, true);
  assert.equal(h.detectHouses().length, 1);
});

test('legacy v0.5.1/v0.5.2 cabin save migrates overlapping cells gently while strict editCabin rejects overlaps', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-migrate-'));
  const file = path.join(dir, 'stage.json.cabin.json');
  try {
    const legacy = {
      version: 1,
      prefs: {
        safeTnt: true,
        autoBuild: true,
        maxBlocks: 240,
        supplyMode: 'quota',
        quotas: Object.fromEntries(BLOCK_TYPES.map(b => [b.id, 10])),
      },
      layout: {
        cols: 10,
        inventory: Object.fromEntries(BLOCK_TYPES.map(b => [b.id, 5])),
        blocks: [
          { col: 1, row: 0, layer: 'fg', type: 'door', state: {} },
          { col: 1, row: 1, layer: 'fg', type: 'oak', state: {} }, // legacy block directly above door
          { col: 4, row: 0, layer: 'fg', type: 'bed', state: {} },
          { col: 5, row: 0, layer: 'fg', type: 'chest', state: {} }, // legacy block directly right of bed
          { col: 8, row: 0, layer: 'fg', type: 'lantern', state: { manual: true } },
        ],
      },
      blueprints: [],
    };
    fs.writeFileSync(file, JSON.stringify(legacy), 'utf8');
    const migrated = readCabin(file);
    assert.equal(migrated.layout.blocks.some(b => b.type === 'door'), true);
    assert.equal(migrated.layout.blocks.some(b => b.type === 'bed'), true);
    assert.equal(migrated.layout.blocks.some(b => b.type === 'lantern'), true);
    assert.equal(migrated.layout.blocks.length, 3);
    assert.equal(migrated.layout.inventory.oak, 6);
    assert.equal(migrated.layout.inventory.chest, 6);

    // Strict POST editCabin still rejects overlapping multi-tile footprints
    assert.throws(() => editCabin(migrated, {
      op: 'saveLayout',
      layout: legacy.layout,
    }), /同层格子重复/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy edge blueprints preserve the room, other plans and preferences after a save and reload', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-edge-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'stage.json.cabin.json');
  const origin = { type: 'oak', dx: 0, dy: 0 };
  const saved = {
    version: 1, prefs: { autoBuild: false },
    layout: { cols: 4096, blocks: [
      { col: 2, row: 0, layer: 'fg', type: 'oak' },
      { col: 4095, row: 0, layer: 'fg', type: 'bed' },
    ] },
    blueprints: [
      { id: 'bp-a', name: '顶层门', createdAt: 1, blocks: [origin, { type: 'door', dx: 1, dy: 10 }] },
      { id: 'bp-b', name: '靠边床', createdAt: 2, blocks: [origin, { type: 'bed', dx: 299, dy: 0 }] },
      { id: 'bp-c', name: '保留', createdAt: 3, blocks: [origin] },
      { id: 'bp-d', name: '损坏', createdAt: 4, blocks: [] },
    ],
  };
  fs.writeFileSync(file, JSON.stringify(saved));
  const room = readCabin(file);
  assert.equal(room.prefs.autoBuild, false);
  assert.equal(room.layout.blocks.length, 2);
  assert.equal(room.layout.blocks.find(block => block.type === 'bed').col, 4094);
  assert.deepEqual(room.blueprints.map(plan => plan.id), ['bp-a', 'bp-b', 'bp-c']);
  const [door, bed] = room.blueprints;
  assert.equal(door.height, 11);
  assert.equal(door.blocks.find(block => block.type === 'door').dy, 9);
  assert.equal(bed.width, 300);
  assert.equal(bed.blocks.find(block => block.type === 'bed').dx, 298);
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(saved));
  assert.throws(() => editCabin(room, { ...saved.blueprints[0], op: 'saveBlueprint' }), /请检查蓝图/);
  const edit = editCabin(room, { op: 'updatePrefs', safeTnt: false });
  fs.writeFileSync(file, edit.data);
  assert.deepEqual(readCabin(file), edit.next);
});

test('walkingPath handles 1x2 door traversal, 1-tile gap hop, maxDrop detour, and duo avoidance', () => {
  // 1-tile gap at col 2, row 1 elevated bridge
  const f = new CabinBlockField();
  for (const c of [0, 1, 3, 4]) f.place('oak', c, 0);
  const hop = walkingPath(f, { col: 1, row: 1 }, { col: 3, row: 1 });
  assert.deepEqual(hop, [{ col: 3, row: 1, action: 'hopGap' }]);

  // Steep cliff > 4 rows is refused without safe stairs
  const cliff = new CabinBlockField();
  for (let r = 0; r < 6; r++) cliff.place('oak', 2, r);
  const noDive = walkingPath(cliff, { col: 2, row: 6 }, { col: 5, row: 0 }, { maxDrop: 4 });
  assert.equal(noDive.some(step => step.col >= 3 && step.row === 0), false);

  // 1x2 door marks openDoor when closed
  const house = new CabinBlockField();
  house.place('door', 3, 0);
  house.place('oak', 3, 2);
  const enter = walkingPath(house, { col: 2, row: 0 }, { col: 4, row: 0 });
  assert.equal(enter.at(-1).col, 4);
  assert.equal(enter.some(s => s.action === 'openDoor'), true);
});

test('cabin-life keeps pets alive over 30s (solo & duo), respects autoPlay=false, reacts to owner, and never ignites TNT', () => {
  const f = new CabinBlockField();
  const bp = BLUEPRINTS[0];
  const origin = findSite(f, bp);
  for (const s of planBlueprintBuild(bp, origin)) f.place(s.type, s.col, s.row, s);
  f.place('tnt', 1, 0, { by: 'user' });
  f.place('lantern', 2, 0, { state: { manual: false } });
  f.place('noteblock', 4, 0);

  let clock = 0;
  let autoPlay = true;
  const events = [];
  const positions = { host: { x: f.colToX(2), y: f.tierTopY(-1) }, guest: { x: f.colToX(6), y: f.tierTopY(-1) } };
  let active = ['host', 'guest'];
  const life = createCabinLife({
    field: () => f,
    roles: () => active,
    autoPlay: () => autoPlay,
    busy: () => false,
    now: () => clock,
    random: () => 0.25,
    point: r => positions[r],
    drops: () => [],
    pointer: () => null,
    move: (r, col, row, opts) => {
      events.push(['move', r, col, row]);
      positions[r] = { x: f.colToX(col), y: f.tierTopY(row - 1) };
      opts?.onArrive?.();
      return 300;
    },
    jump: (r) => events.push(['jump', r]),
    face: (r, e) => events.push(['face', r, e]),
    gaze: () => {},
    turn: () => {},
    spark: () => {},
    fly: () => {},
    sound: () => {},
    toggle: (b) => {
      events.push(['toggle', b.type]);
      if (b.type === 'tnt') throw new Error('cabin-life must NEVER ignite TNT');
      f.toggle(b, 'pet');
    },
    note: (b) => events.push(['note', b.type]),
    squishSlime: () => {},
    sleepOnBed: (r) => events.push(['sleep', r]),
    wakeFromBed: (r) => events.push(['wake', r]),
    sitOnCushion: (r) => events.push(['sit', r]),
    bubble: (r, text) => events.push(['bubble', r, text]),
    isDragging: () => false,
  });

  // Simulate 30 seconds in duo mode
  for (let i = 0; i < 60; i++) {
    clock += 500;
    life.step();
  }
  assert.ok(events.filter(e => e[0] === 'move').length >= 3, 'duo pets should actively move/explore');
  assert.equal(events.some(e => e[0] === 'toggle' && e[1] === 'tnt'), false);

  // Solo mode anti-idle
  life.reset();
  events.length = 0;
  active = ['host'];
  for (let i = 0; i < 60; i++) {
    clock += 500;
    life.step();
  }
  assert.ok(events.filter(e => e[0] === 'move').length >= 2, 'solo pet should actively move/explore');

  // Focus-build mode (autoPlay = false) suppresses autonomous antics
  life.reset();
  events.length = 0;
  autoPlay = false;
  for (let i = 0; i < 20; i++) {
    clock += 500;
    life.step();
  }
  assert.equal(events.filter(e => e[0] === 'move').length, 0);

  // Owner rapid build makes nearby pet step aside politely
  positions.host = { x: f.colToX(2), y: f.tierTopY(-1) };
  const oak1 = f.place('oak', 2, 0, { replace: true }).block;
  life.onUserPlace(oak1);
  const oak2 = f.place('oak', 2, 1, { replace: true }).block;
  life.onUserPlace(oak2);
  assert.ok(events.some(e => e[0] === 'move' && e[1] === 'host'), 'pet should step aside on rapid build');
});

test('10x enter/sleep/exit cycles leak zero timers, rAFs, listeners, or DOM nodes', t => {
  let listeners = 0, id = 0;
  const clock = new Map(), raf = new Map();
  class Node extends EventTarget {
    children = []; dataset = {}; style = { setProperty() {} };
    classList = { toggle() {}, add() {}, remove() {} };
    addEventListener(name, fn, opts) {
      super.addEventListener(name, fn, opts);
      listeners++;
      opts.signal.addEventListener('abort', () => listeners--, { once: true });
    }
    append(n) { this.children.push(n); n.parent = this; }
    prepend(n) { n.remove(); this.children.unshift(n); n.parent = this; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); }
    replaceChildren() { this.children = []; }
    setAttribute() {}
    querySelector(s) { return this.children.find(n => s === 'output' ? n.tag === 'output' : s.includes('action="' + n.dataset.action + '"')) || null; }
    querySelectorAll() { return []; }
  }
  const root = new Node();
  const changes = {
    window: new Node(),
    document: { createElement(tag) { const n = new Node(); n.tag = tag; return n; } },
    innerWidth: 1100, innerHeight: 670, matchMedia: () => ({ matches: false }),
    setTimeout: fn => { clock.set(++id, fn); return id; }, clearTimeout: n => clock.delete(n),
    requestAnimationFrame: fn => { raf.set(++id, fn); return id; }, cancelAnimationFrame: n => raf.delete(n),
  };
  for (const [key, value] of Object.entries(changes)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    t.after(() => { if (before) Object.defineProperty(globalThis, key, before); else delete globalThis[key]; });
  }
  const room = createCabinWorld({
    stageRoot: root,
    getRoles: () => ['host', 'guest'],
    getMotionMode: () => 'high',
    playSound() {}, stopSound() {}, placeRole() {}, showBubble() {},
    saveState() {},
    loadState: () => ({
      layout: {
        blocks: [
          { col: 2, row: 0, layer: 'fg', type: 'bed', state: { facing: 'left' } },
          { col: 5, row: 0, layer: 'fg', type: 'door', state: { open: false } },
          { col: 6, row: 0, layer: 'fg', type: 'lantern', state: { manual: true } },
        ],
      },
    }),
  });
  for (let i = 0; i < 10; i++) {
    room.enter();
    const bed = room.getBlocks().find(b => b.type === 'bed');
    room.onPetDropped('host', bed.x, bed.y);
    room.prepareExit();
    room.destroy();
    assert.equal(clock.size, 0, `timers leaked on cycle ${i}`);
    assert.equal(raf.size, 0, `rAF leaked on cycle ${i}`);
    assert.equal(listeners, 0, `listeners leaked on cycle ${i}`);
    assert.equal(root.children.length, 0, `DOM nodes leaked on cycle ${i}`);
  }
});

function cabinMotionHarness(t, overrides = {}) {
  let id = 0;
  const clock = new Map(), raf = new Map(), poses = [];
  class Node extends EventTarget {
    children = []; dataset = {}; style = { setProperty() {} };
    className = '';
    classList = { toggle() {}, add() {}, remove() {} };
    addEventListener(name, fn, opts) { super.addEventListener(name, fn, opts); }
    append(n) { this.children.push(n); n.parent = this; }
    prepend(n) { n.remove(); this.children.unshift(n); n.parent = this; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); }
    replaceChildren() { this.children = []; }
    setAttribute() {}
    querySelector(s) { return this.children.find(n => s === 'output' ? n.tag === 'output' : s.includes('action="' + n.dataset.action + '"')) || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = n => {
        if (sel === '.cabin-bed-blanket' && n.className === 'cabin-bed-blanket') out.push(n);
        for (const c of n.children || []) walk(c);
      };
      walk(this);
      return out;
    }
  }
  const root = new Node();
  const changes = {
    window: new Node(),
    document: { createElement(tag) { const n = new Node(); n.tag = tag; return n; } },
    innerWidth: 1100, innerHeight: 670, matchMedia: () => ({ matches: false }),
    setTimeout: fn => { clock.set(++id, fn); return id; }, clearTimeout: n => clock.delete(n),
    requestAnimationFrame: fn => { raf.set(++id, fn); return id; }, cancelAnimationFrame: n => raf.delete(n),
  };
  for (const [key, value] of Object.entries(changes)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    t.after(() => { if (before) Object.defineProperty(globalThis, key, before); else delete globalThis[key]; });
  }
  const room = createCabinWorld({
    stageRoot: root,
    getRoles: () => ['host', 'guest'],
    getMotionMode: () => 'high',
    playSound() {}, stopSound() {}, placeRole() {}, showBubble() {},
    setPetPose: (role, pose) => poses.push([role, pose]),
    saveState() {},
    loadState: () => ({
      layout: {
        blocks: [
          { col: 2, row: 0, layer: 'fg', type: 'bed', state: { facing: 'left' } },
          { col: 6, row: 0, layer: 'fg', type: 'noteblock', state: { pitch: 0 } },
        ],
      },
    }),
    ...overrides,
  });
  room.enter();
  return {room, root, poses, raf, clock};
}

test('two pets sleeping on the same bed share a single deduplicated blanket DOM node', t => {
  const {room, root, poses} = cabinMotionHarness(t);
  const bed = room.getBlocks().find(b => b.type === 'bed');
  room.onPetDropped('host', bed.x - 10, bed.y);
  const [quilt] = root.querySelectorAll('.cabin-bed-blanket');
  const single = quilt.innerHTML;
  assert.equal(single, bedBlanketSvg(false));
  room.onPetDropped('guest', bed.x + 10, bed.y);
  assert.equal(root.querySelectorAll('.cabin-bed-blanket').length, 1, 'one shared blanket per bed');
  assert.equal(quilt.innerHTML, bedBlanketSvg(true));
  assert.notEqual(quilt.innerHTML, single);
  assert.deepEqual(poses, [['host','cabinSleep'],['guest','cabinSleep']]);
  room.moveRoleToCell('host', 6, 0);
  assert.equal(quilt.innerHTML, single);
  assert.equal(quilt.dataset.shared,'false');
  assert.equal(quilt.dataset.facing,'right');
  room.moveRoleToCell('guest', 6, 0);
  assert.equal(root.querySelectorAll('.cabin-bed-blanket').length, 0, 'blanket cleared once both pets wake');
  assert.ok(poses.some(p => p[0] === 'host' && p[1] === 'stand'));
  assert.ok(poses.some(p => p[0] === 'guest' && p[1] === 'stand'));
  room.prepareExit();
  room.destroy();
});

test('unreachable paths, interrupted and false walk receipts never run the next step or interaction', async t => {
  const field = new CabinBlockField({width:1100,height:670,floor:64});
  const layout = {x:field.colToX(1),box:{y:546,h:60}};
  const results = [], placements = [], walks = [];
  const {room, raf} = cabinMotionHarness(t,{
    getRoles:()=>['host'], getBodies:()=>({host:{layout}}),
    placeRole:(...args)=>placements.push(args),
    walkRole:()=>new Promise(resolve=>walks.push(resolve)),
    loadState:()=>({layout:{blocks:[
      {col:6,row:0,layer:'fg',type:'oak'},
      {col:9,row:0,layer:'fg',type:'oak'},
      {col:9,row:1,layer:'fg',type:'oak'},
      {col:10,row:0,layer:'fg',type:'bed'},
    ]}}),
  });
  const go = col => room.moveRoleToCell('host',col,0,{onArrive:()=>results.push('arrived'),onFail:reason=>results.push(reason)});
  go(10);
  assert.deepEqual(results,['blocked']);
  assert.equal(walks.length,0);
  for (const outcome of ['timeout','arrived','cancelled']) {
    go(8);
    walks.shift()(outcome);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(raf.size,0);
  }
  go(8);
  room.onPetPressed('host');
  walks.shift()('arrived');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(results,['blocked','interrupted','interrupted','interrupted','cancelled']);
  assert.deepEqual(placements,[]);
  assert.equal(raf.size,0);
  room.destroy();
});

test('an interrupted step settles at the current column without finishing the cancelled route', async context => {
  const field = new CabinBlockField({width:1100,height:670,floor:64});
  const layout = {x:field.colToX(4)};
  const floor = field.tierTopY(-1);
  let ground = floor;
  const results = [];
  const {room, raf, clock} = cabinMotionHarness(context, {
    getRoles:()=>['host'], getBodies:()=>({host:{layout}}), getPetGroundY:()=>ground,
    placeRole(role, x, face, y) { layout.x = x; ground = y; },
    loadState:()=>({prefs:{autoBuild:false},layout:{blocks:[{type:'oak',col:5,row:0,layer:'fg'}]}}),
  });
  const frame = time => {
    const [id, step] = raf.entries().next().value;
    raf.delete(id);
    step(time);
  };
  room.moveRoleToCell('host',5,1,{onArrive:()=>results.push('arrived'),onFail:reason=>results.push(reason)});
  frame(performance.now()+45);
  assert.ok(ground < floor && ground > floor-field.cellSize/2);
  const interruptedX = layout.x;
  room.onPetPressed('host');
  assert.equal(raf.size,0);
  clock.values().next().value();
  let time = performance.now();
  for (let count=0;raf.size && count<20;count++) frame(time+=40);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ground,floor);
  assert.equal(layout.x,interruptedX);
  assert.deepEqual(results,['cancelled']);
  room.destroy();
});

test('rest starts on actual arrival at the mirrored pillow and ignores stale callbacks after waking', () => {
  const field = new CabinBlockField();
  const bed = field.place('bed',4,0,{state:{facing:'right'}}).block;
  let clock = 0, sleeping = 0;
  const pending = [];
  const life = createCabinLife({
    roles:()=>['host'],field:()=>field,now:()=>clock,random:()=>0,
    move(role,col,row,opts) { pending.push({role,col,row,opts}); return 1; },
    sleepOnBed() { sleeping++; },
  });
  life.triggerNow('host');
  assert.equal(pending[0].col,bed.col+1);
  clock += 30000;
  life.step();
  assert.equal(life.isAnySleeping(),false);
  assert.equal(pending.length,1);
  life.wake('host');
  pending[0].opts.onArrive();
  assert.equal(sleeping,0);
  life.reset();
  life.triggerNow('host');
  pending[1].opts.onFail('blocked');
  assert.equal(life.getState('host').phase,'idle');
  life.reset();
  life.triggerNow('host');
  pending[2].opts.onArrive();
  assert.equal(sleeping,1);
  assert.equal(life.isSleeping('host'),true);
  assert.ok(life.getState('host').until>=clock+10000);
});
