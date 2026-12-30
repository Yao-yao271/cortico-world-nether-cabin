import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readCabin,editCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';
import {CabinBlockField} from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import {houseSteps} from '../cortico-world-nether-cabin/web/cabin-homestead-plan.js';
import {newTrail,readTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {MAX_ROOMS,findResidences,furnishResidence,lightResidence,roomKey} from '../cortico-world-nether-cabin/web/cabin-residence.js';

const field=options=>new CabinBlockField({width:1800,height:720,cellSize:32,...options});
const build=(plot,left,style)=>houseSteps(left,style).forEach(step=>plot.add(step));

test('addresses stay canonical and homes require a finished ground floor with a door',()=>{
  for(const id of ['plot-0','plot-17','plot-4095']) assert.ok(roomKey(id));
  for(const id of [null,7,{},'constructor','__proto__','plot-00','plot-1.5','plot-4096','plot--1','plot-2/../x']) {
    assert.equal(roomKey(id),false);
  }
  const plot=field();
  build(plot,2,'hearth');build(plot,12,'garden');build(plot,22,'watch');
  const homes=findResidences(plot);
  assert.deepEqual(homes.map(h=>[h.key,h.style]),[
    ['plot-2','hearth'],['plot-12','garden'],['plot-22','watch'],
  ]);
  assert.equal(homes[1].x,plot.colToX(12));
  plot.at(2,0).state.open=true;
  assert.equal(findResidences(plot)[0].key,'plot-2');
  // Replacing the near door with a solid wall leaves the far door usable.
  for(const col of [2,8]){
    plot.erase(plot.at(col,0));
    for(const row of [0,1])plot.add({col,row,type:'log',layer:'fg'});
    const h=findResidences(plot).find(home=>home.left===2);
    if(col===2)assert.equal(h.entry,8);
    else assert.equal(h,undefined);
  }
  const incomplete=field();
  build(incomplete,4,'hearth');
  incomplete.at(4,0).temporary=true;
  assert.deepEqual(findResidences(incomplete),[]);
  const upper=field();
  for(const step of houseSteps(2,'watch'))upper.add({...step,row:step.row+1});
  assert.deepEqual(findResidences(upper),[]);
});

test('new houses furnish by style, with no free items in stock-limited mode',()=>{
  for(const [style,accent] of [['hearth','bookshelf'],['garden','grass'],['watch','crystal']]){
    const home=field();
    furnishResidence(home,style);
    const keys=home.blocks.map(b=>b.type);
    for(const type of ['bed','chest','workbench','lantern',accent])assert.ok(keys.includes(type));
    assert.equal(home.at(1,0),home.at(2,0),'the two-cell bed stays intact');
  }
  const quota=field({supplyMode:'quota'}),initial=quota.exportState();
  furnishResidence(quota,'watch');
  assert.deepEqual(quota.exportState(),initial);
});

test('star lamps take one copper and one crystal from exactly one visitor once per home',()=>{
  const trail=newTrail();
  Object.assign(trail.host.bag,{copper:2,crystal:2});
  trail.guest.bag.copper=1;
  trail.residence='plot-2';
  assert.equal(lightResidence(trail,'host'),false);
  trail.scene='home';
  assert.equal(lightResidence(trail,'guest'),false);
  assert.equal(trail.guest.bag.copper,1);
  assert.ok(lightResidence(trail,'host'));
  assert.equal(lightResidence(trail,'host'),false);
  assert.deepEqual([trail.host.bag.copper,trail.host.bag.crystal],[1,1]);
  const restored=readTrail(JSON.parse(JSON.stringify(trail)));
  restored.guest.bag.crystal=1;
  assert.equal(lightResidence(restored,'guest'),false,'same address cannot charge the other visitor');
  restored.residence='plot-12';
  assert.ok(lightResidence(restored,'guest'));
  assert.deepEqual([restored.guest.bag.copper,restored.guest.bag.crystal],[0,0]);
  assert.deepEqual(restored.lights,['plot-2','plot-12']);
  restored.lights=Array.from({length:MAX_ROOMS},(_,i)=>'plot-'+i);
  assert.equal(lightResidence(restored,'host'),false);
  assert.deepEqual([restored.host.bag.copper,restored.host.bag.crystal],[1,1]);
});

test('independent rooms survive a selective save, a dismantled exterior and a later return',t=>{
  const directory=mkdtempSync(join(tmpdir(),'windbell-home-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const file=join(directory,'windbell.json');
  const starter=field(),outside=field(),a=field(),b=field();
  starter.add({type:'slime',col:6,row:0,layer:'fg'});
  build(outside,2,'hearth');build(outside,12,'garden');
  furnishResidence(a,'hearth');furnishResidence(b,'garden');
  const layout=starter.exportState().layout,plain=outside.exportState().layout;
  const rooms={'plot-2':a.exportState().layout,'plot-12':b.exportState().layout};
  const trail=newTrail();
  Object.assign(trail,{scene:'home',residence:'plot-2',lights:['plot-2']});
  const state=editCabin(readCabin(null),{op:'saveLayout',prefs:{trail},layout,plain,rooms}).next;
  const edit=editCabin(state,{op:'saveLayout',layout,rooms:{'plot-2':{blocks:[]}}});
  writeFileSync(file,edit.data);
  const reloaded=readCabin(file,{strict:true});
  assert.deepEqual(reloaded,edit.next);
  assert.deepEqual(reloaded.layout,layout);
  assert.equal(reloaded.rooms['plot-2'].blocks.length,0);
  assert.deepEqual(reloaded.rooms['plot-12'],rooms['plot-12']);
  assert.notEqual(state.rooms['plot-2'].blocks.length,0);
  assert.deepEqual(reloaded.prefs.trail.lights,['plot-2']);
  assert.throws(()=>editCabin(state,{op:'saveLayout',layout,rooms:{'../plot-1':{blocks:[]}}}));
  assert.throws(()=>editCabin(state,{op:'saveLayout',layout,rooms:
    Object.fromEntries(Array.from({length:MAX_ROOMS+1},(_,i)=>['plot-'+i,{blocks:[]}]))}));

  const outsideOnly=editCabin(reloaded,{op:'saveLayout',layout,plain:{blocks:[]},
    prefs:{trail:{...trail,scene:'plain'}}});
  writeFileSync(file,outsideOnly.data);
  assert.deepEqual(readCabin(file,{strict:true}).rooms,reloaded.rooms);
  const noDoor={...outsideOnly.next,prefs:{...outsideOnly.next.prefs,trail}};
  writeFileSync(file,JSON.stringify(noDoor));
  assert.throws(()=>readCabin(file,{strict:true}),{code:'INVALID_SAVE'});
  const rebuilt=editCabin(outsideOnly.next,{op:'saveLayout',layout,plain,prefs:{trail}});
  writeFileSync(file,rebuilt.data);
  assert.deepEqual(readCabin(file,{strict:true}).rooms,reloaded.rooms);
  // Non-strict extension recovery still salvages the other homes and starter room.
  const damaged=structuredClone(rebuilt.next);
  damaged.rooms['plot-12'].blocks[0].type='unknown';
  writeFileSync(file,JSON.stringify(damaged));
  assert.throws(()=>readCabin(file,{strict:true}),{code:'INVALID_SAVE'});
  const partial=readCabin(file);
  assert.deepEqual(partial.layout,layout);
  assert.deepEqual(partial.rooms,{'plot-2':reloaded.rooms['plot-2']});
});
