import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CabinBlockField, ROOM_SCALES } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { furnishRoom } from '../cortico-world-nether-cabin/web/cabin-company.js';
import { materialCost } from '../cortico-world-nether-cabin/web/cabin-homestead.js';
import { walkingPath } from '../cortico-world-nether-cabin/web/cabin-world.js';
import {
  HOUSE_WIDTH, HOUSE_HEIGHT, HOUSE_STYLES, DEFAULT_HOUSE_STYLE,
  houseSteps, findHomestead, siteProblem, buildPiece, discardBuild, finishBuild,
} from '../cortico-world-nether-cabin/web/cabin-homestead-plan.js';

const roles=['host','guest'];
const point=role=>({x:1280*(role==='host' ? .36 : .60),y:656});
function reachable(field,role,col,row) {
  const from={col:field.xToCol(point(role).x),row:0};
  const end=walkingPath(field,from,{col,row}).at(-1) || from;
  return end.col===col && end.row===row;
}

test('the original plan remains the default, each price matches its materials and mixed plans are rejected', () => {
  assert.equal(DEFAULT_HOUSE_STYLE,'hearth');
  assert.deepEqual(houseSteps(2),houseSteps(2,'hearth'));
  assert.deepEqual(HOUSE_STYLES.map(({id,wood,stone})=>[id,wood,stone]),[
    ['hearth',21,13],['garden',18,11],['watch',9,23],
  ]);
  for (const {id,wood,stone} of HOUSE_STYLES) {
    assert.deepEqual(materialCost(houseSteps(2,id)),{wood,stone});
  }
  const field=new CabinBlockField();
  assert.deepEqual(houseSteps(2,'__proto__'),[]);
  assert.equal(findHomestead(field,roles,point,()=>true,'unknown'),null);
  const mixed=houseSteps(2,'hearth');
  mixed[0]=houseSteps(2,'watch')[0];
  assert.ok(siteProblem(field,mixed));
});

for (const {id} of HOUSE_STYLES) test(id+' fits a furnished room at each scale, with two usable doors and a clear interior', () => {
  for (const scale of ROOM_SCALES) {
    const field=new CabinBlockField({floor:64});
    furnishRoom(field);
    field.fixedSize=Math.round(48*scale/100);
    field.resize();
    const before=field.exportState();
    const canReach=(...args)=>reachable(field,...args);
    const site=findHomestead(field,roles,point,canReach,id);
    assert.ok(site,'missing site at '+scale+'%');
    const {left,steps}=site, right=left+HOUSE_WIDTH-1;
    assert.deepEqual(steps,houseSteps(left,id));
    assert.ok(canReach('host',left+1,0) && canReach('guest',right-1,0));
    assert.equal(siteProblem(field,steps),'');
    const temporary=steps.map(s=>buildPiece(field,s));
    assert.ok(temporary.every(Boolean));
    assert.deepEqual(field.exportState(),before);
    assert.deepEqual(finishBuild(field,steps,temporary),{ok:true});
    assert.ok(field.detectHouses().some(h=>h.left===left && h.right===right && h.bottom===0 && h.top===3));
    if (id==='hearth') assert.ok(field.at(left+3,3).state.lit);
    if (id==='garden') assert.equal(field.at(right-1,5).type,'cobble');
    if (id==='watch') assert.equal(field.at(left+3,3).type,'glass');
    assert.equal(temporary.filter(b=>b.type==='lantern' && b.state.lit).length,id==='watch' ? 2 : 1);
    for (let col=left+1; col<right; col++) for (let row=0; row<3; row++) {
      assert.ok(!field.at(col,row));
      if (id==='hearth') assert.ok(field.at(col,row,'bg'));
    }
    for (const [from,to] of [[left+1,left-1],[right-1,right+1]]) {
      const path=walkingPath(field,{col:from,row:0},{col:to,row:0});
      assert.equal(path.at(-1)?.col,to);
      assert.equal(field.at((from+to)/2,1).type,'door');
    }
    assert.deepEqual(field.exportState().layout.blocks.slice(0,before.layout.blocks.length),before.layout.blocks);
  }
});

test('rejects blocked visitors, occupied gaps in both layers, blocked exits, overlapping plans and a full room', () => {
  const field=new CabinBlockField(), left=6, steps=houseSteps(left);
  assert.equal(findHomestead(field,roles,point,role=>role==='host'),null);
  assert.ok(siteProblem(field,houseSteps(-1)));
  assert.ok(siteProblem(field,houseSteps(field.cols-HOUSE_WIDTH)));
  assert.ok(siteProblem(field,[...steps,steps[0]]));
  for (const [col,row,layer] of [[left,HOUSE_HEIGHT-1,'bg'],[left+2,0,'fg'],[left-1,1,'fg']]) {
    const obstacle=field.add({type:'oak',col,row,layer});
    assert.ok(siteProblem(field,steps));
    assert.equal(field.at(col,row,layer),obstacle);
    field.erase(obstacle);
  }
  for (let col=0; col<field.cols; col++) field.add({type:'oak',col,row:0});
  const before=field.exportState();
  assert.equal(findHomestead(field,roles,point,()=>true),null);
  assert.deepEqual(field.exportState(),before);
});

for (const {id} of HOUSE_STYLES) test(id+' charges quota once, is one undoable edit and does not fire a nearby circuit', () => {
  const field=new CabinBlockField({supplyMode:'quota'});
  field.add({type:'lever',col:0,row:0,state:{on:true}});
  field.add({type:'piston',col:1,row:0});
  const original=field.add({type:'oak',col:2,row:0});
  const before=field.exportState(), steps=houseSteps(7,id);
  const inventory={...field.inventory};
  const temporary=[];
  for (const step of steps) {
    const piece=buildPiece(field,step);
    assert.ok(piece?.temporary && !piece.paid);
    temporary.push(piece);
    inventory[step.type]--;
  }
  assert.equal(siteProblem(field,steps,temporary),'');
  assert.equal(field.past.length,0);
  assert.deepEqual(field.exportState(),before);
  assert.deepEqual(finishBuild(field,steps,temporary),{ok:true});
  assert.equal(field.at(2,0),original);
  assert.equal(field.past.length,1);
  assert.deepEqual(field.inventory,inventory);
  const after=field.exportState();
  assert.ok(finishBuild(field,steps,temporary).error);
  discardBuild(field,temporary);
  assert.deepEqual(field.exportState(),after);
  assert.ok(field.undo());
  assert.deepEqual(field.exportState(),before);
  assert.ok(field.redo());
  assert.deepEqual(field.exportState(),after);
});

test('failed final validation spends nothing and cancelling only removes the staged pieces', () => {
  const field=new CabinBlockField({supplyMode:'quota'});
  const steps=houseSteps(6);
  const old=field.add({type:'glass',col:1,row:0});
  const temporary=steps.map(step=>buildPiece(field,step));
  assert.equal(buildPiece(field,steps[0]),null);
  assert.ok(finishBuild(field,steps,temporary.slice(1)).error);
  const user=field.add({type:'oak',col:9,row:0});
  assert.ok(finishBuild(field,steps,temporary).error);
  field.erase(user);
  field.inventory.door=1;
  const before=field.exportState();
  assert.ok(finishBuild(field,steps,temporary).error);
  assert.deepEqual(field.exportState(),before);
  assert.equal(field.past.length,0);
  discardBuild(field,[...temporary,old]);
  assert.deepEqual(field.blocks,[old]);
  assert.deepEqual(field.exportState(),before);
  assert.ok(siteProblem(field,steps));
  field.inventory.door=2;
  field.maxBlocks=steps.length;
  assert.ok(siteProblem(field,steps));
  field.maxBlocks++;
  assert.equal(siteProblem(field,steps),'');
});
