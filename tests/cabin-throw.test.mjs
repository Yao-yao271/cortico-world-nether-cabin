import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CabinBlockField } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { traceThrow } from '../cortico-world-nether-cabin/web/cabin-throw.js';

function room(cellSize=36) {
  const field = new CabinBlockField({cellSize, floor:64});
  const point = (col,height) => ({x:field.colToX(col), y:field.tierTopY(-1)-height*cellSize});
  const put = (type,col,row,layer='fg') => field.add({type,col,row,layer});
  return {field,point,put};
}
const kinds = result => result.hits.map(hit=>hit.kind);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+' differs from '+b);

test('a clear handoff reaches the other hand with the same arc at all room scales', () => {
  for (const size of [29,36,48]) {
    const {field,point,put} = room(size);
    put('oak',6,3,'bg');
    const door = put('door',6,2);
    door.state.open = true;
    const from = point(3,.92), target = point(10,.92);
    const flight = traceThrow(field,from,target,{catchAtEnd:true});
    assert.equal(flight.caught,true);
    assert.equal(flight.landing,null);
    assert.deepEqual(flight.hits,[]);
    const last = flight.points.at(-1);
    near(last.x,target.x);
    near(last.y,target.y);
    assert.ok(last.ms>=480 && last.ms<=890);
    assert.ok(flight.points.length>30);
    for (const [i,p] of flight.points.entries()) {
      if (i) assert.ok(p.ms>flight.points[i-1].ms);
      const t = p.ms/last.ms;
      near(p.x,from.x+(target.x-from.x)*t);
      near((from.y-p.y)/size,4*2.55*t*(1-t));
    }
  }
});

test('a closed door stops throws from either side and blocks the catch', () => {
  const {field,point,put} = room();
  const door = put('door',6,2);
  for (const dir of [1,-1]) {
    const flight = traceThrow(field,point(6-dir*3,.92),point(6+dir*3,.92),{catchAtEnd:true});
    assert.equal(flight.caught,false);
    assert.deepEqual(kinds(flight),['wall','floor']);
    assert.equal(flight.hits[0].block,door);
    assert.equal(flight.hits[1].block,null);
    assert.deepEqual(flight.landing,{col:6-dir,row:0});
    for (const p of flight.points) assert.ok((door.x-p.x)*dir >= .80*field.cellSize-1e-6);
  }
});

test('a supported landing does not mutate the source, supply or undo stack', () => {
  const {field,point,put} = room();
  const source = put('grass',3,0), support = put('oak',10,0);
  const before = structuredClone(field);
  const run = () => traceThrow(field,point(3,.92),point(10,1.30),{ignoreId:source.id});
  const flight = run();
  assert.deepEqual(flight,run());
  assert.deepEqual(kinds(flight),['floor']);
  assert.equal(flight.hits[0].block,support);
  assert.deepEqual(flight.landing,{col:10,row:1});
  assert.deepEqual(structuredClone(field),before);
  assert.equal(field.at(3,0),source);
});

test('an overhead tile interrupts the arc and room limits keep throws inside the grid', () => {
  const {field,point,put} = room();
  const ceiling = put('log',4,2);
  const blocked = traceThrow(field,point(3,.92),point(10,.92),{catchAtEnd:true});
  assert.deepEqual(kinds(blocked),['ceiling','floor']);
  assert.equal(blocked.hits[0].block,ceiling);
  assert.equal(blocked.caught,false);
  assert.ok(blocked.landing.col<10);
  const high = traceThrow(field,point(12,10),point(19,10),{catchAtEnd:true});
  assert.deepEqual(kinds(high),['ceiling','floor']);
  assert.equal(high.hits[0].block,null);
  const edge = traceThrow(field,point(20,.92),point(field.cols+4,.30));
  assert.deepEqual(kinds(edge),['wall','floor']);
  assert.deepEqual(edge.landing,{col:field.cols-1,row:0});
});

test('slime rebounds lose energy and settle even over a continuous pad', () => {
  const {field,point,put} = room();
  for (let col=8; col<22; col++) put('slime',col,0);
  const result = traceThrow(field,point(3,.92),point(10,1.30));
  assert.deepEqual(kinds(result),['slime','slime','floor']);
  const [a,b,c] = result.hits;
  for (const {x,y,ms} of result.hits) assert.ok(result.points.some(p=>p.x===x && p.y===y && p.ms===ms));
  assert.ok(b.ms-a.ms>c.ms-b.ms && b.x-a.x>c.x-b.x);
  assert.ok(result.points.some(p=>p.ms>a.ms && p.ms<b.ms && p.y<a.y));
  assert.equal(result.landing.row,1);
  assert.ok(result.landing.col>10);
});

test('occupied landing cells and an obstructed release cannot overwrite furniture', () => {
  const {field,point,put} = room();
  const cushion = put('cushion',10,0);
  const floor = traceThrow(field,point(3,.92),point(10,.30));
  assert.equal(floor.landing,null);
  assert.equal(field.at(10,0),cushion);
  put('oak',3,0);
  const blocked = traceThrow(field,point(3,.92),point(10,.92),{catchAtEnd:true});
  assert.equal(blocked.points.length,1);
  assert.equal(blocked.caught,false);
  assert.equal(blocked.landing,null);
});
