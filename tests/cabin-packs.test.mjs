import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readTrail,newTrail,exert,land,eat,bake,share,tend,deposit,harvest} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {readCabin,editCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';

test('two backpacks, constrained transfers, meals and shared warehouse never double spend',()=>{
  const s=newTrail(),{host:a,guest:b}=s;
  assert.equal(harvest(s,'host','wood',{axe:true}),5);
  assert.equal(harvest(s,'guest','wood'),0);
  assert.equal(b.bag.wood,0);
  assert.equal(harvest(s,'guest','wheat'),2);
  assert.equal(bake(a),false);
  assert.ok(bake(b));
  assert.equal(b.bag.wheat,0);
  assert.ok(share(b,a,'pie'));
  assert.equal(share(b,a,'pie'),false);
  assert.equal(land(a,2.95),0);
  assert.equal(land(a,10),6);
  assert.ok(eat(a,'pie'));
  assert.equal(a.hp,20);
  assert.equal(a.food,20);
  assert.equal(eat(a,'berry'),false);
  const stock={wood:98,stone:3};
  assert.deepEqual(deposit(a,stock),{wood:1,stone:0});
  assert.equal(stock.wood,99);
  assert.equal(a.bag.wood,4);
  assert.equal(deposit(a,stock).wood,0);
  assert.deepEqual(s,readTrail(s));
});

test('hunger, exhaustion, rescue and solo trips have bounded effects',()=>{
  const {host:a,guest:b}=newTrail();
  for(let i=0;i<42;i++)exert(a,60);
  assert.deepEqual([a.hp,a.food],[1,0]);
  a.bag.berry=0;
  assert.equal(tend(a),null);
  assert.deepEqual(tend(a,b),{id:'berry',gift:true});
  assert.equal(b.bag.berry,1);
  assert.equal(a.hp,2);
  assert.equal(a.food,4);
  assert.equal(b.hp,20);
  assert.equal(share(a,b,'__proto__'),false);
  assert.equal(land(b,NaN),0);
  b.food=5;
  b.bag.wheat=3;
  assert.deepEqual(tend(b,a),{id:'pie',gift:false,cooked:true});
  assert.deepEqual([b.bag.wheat,b.bag.berry,b.bag.pie,b.food],[1,0,0,15]);
});

test('legacy cabin survives a round trip, outdoor plot is distinct, bad new fields are isolated',t=>{
  const root=mkdtempSync(join(tmpdir(),'cabin-trail-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const file=join(root,'test.json');
  const bedroom={cols:12,blocks:[{type:'bed',col:2,row:0,layer:'fg'}]};
  const plain={cols:22,blocks:[{type:'log',col:5,row:0,layer:'fg'}]};
  const old=editCabin(readCabin(null),{op:'saveLayout',layout:bedroom}).next;
  assert.equal(old.prefs.trail,undefined);
  const trail=newTrail();
  trail.guest.bag.wood=8;
  const patch={op:'saveLayout',layout:old.layout,plain,prefs:{trail}};
  const {data,next}=editCabin(old,patch);
  writeFileSync(file,data);
  assert.deepEqual(readCabin(file),next);
  assert.deepEqual(next.layout,old.layout);
  assert.equal(next.plain.blocks[0].type,'log');
  assert.throws(()=>editCabin(old,{...patch,plain:{cols:7,blocks:[{type:'bad'}]}}));
  const dirty=structuredClone(next);
  dirty.plain.blocks[0].type='bogus';
  dirty.prefs.trail.host.hp=200;
  writeFileSync(file,JSON.stringify(dirty));
  const recovered=readCabin(file);
  assert.equal(recovered.prefs.trail,undefined);
  assert.equal(recovered.plain,undefined);
  assert.deepEqual(recovered.layout,old.layout);
  for (const bad of [null,-1,0,1.4,21,'20',Infinity]) {
    const corrupt=structuredClone(patch);
    corrupt.prefs.trail.guest.hp=bad;
    assert.throws(()=>editCabin(old,corrupt),/背包/);
  }
  trail.private='discard';
  trail.guest.bag.private=1;
  assert.doesNotMatch(editCabin(old,patch).data,/private/);
});
