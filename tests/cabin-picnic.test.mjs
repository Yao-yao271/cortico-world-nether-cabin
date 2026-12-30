import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newTrail, readTrail, ITEMS } from '../cortico-world-nether-cabin/web/cabin-packs.js';
import { planPicnic, servePicnic } from '../cortico-world-nether-cabin/web/cabin-picnic.js';

function pantry() {
  const s=newTrail();
  s.host.bag.wheat=s.guest.bag.wheat=1;
  return s;
}

test('a picnic pools both backpacks, rotates equal bakers and never charges for an interrupted bake',()=>{
  const s=pantry();
  const before=structuredClone(s);
  assert.deepEqual(planPicnic(s),{baker:'host',helper:'guest',
    ingredients:{host:{wheat:1,berry:0},guest:{wheat:1,berry:1}}});
  assert.deepEqual(s,before);
  s.team.meals++;
  const other=planPicnic(s);
  assert.equal(other.baker,'guest');
  assert.equal(other.helper,'host');
  assert.equal(other.ingredients.host.berry,1);
  s.guest.bag.wheat=0;
  assert.equal(planPicnic(s),null);
  s.host.bag.wheat=2;
  s.host.bag.berry=0;
  const plan=planPicnic(s);
  assert.deepEqual(plan.ingredients,{host:{wheat:2,berry:0},guest:{wheat:0,berry:1}});
  assert.equal(plan.baker,'host');
  assert.ok(servePicnic(s,plan));
  assert.deepEqual([s.host.bag.wheat,s.guest.bag.berry,s.host.food,s.guest.food],[0,1,20,20]);
  assert.deepEqual(readTrail(s),s);
});

test('one pie restores each need independently and never exceeds its budget, even with full pie stacks',()=>{
  for(let a=0;a<=20;a++)for(let b=0;b<=20;b++) {
    const s=pantry();
    s.host.bag.pie=s.guest.bag.pie=99;
    s.host.food=a;s.guest.food=b;
    s.host.hp=Math.max(1,20-a);s.guest.hp=Math.max(1,20-b);
    const old=structuredClone(s);
    assert.ok(servePicnic(s,planPicnic(s)));
    for(const [key,gain] of [['hp',ITEMS.pie.heal],['food',ITEMS.pie.food]]){
      const [left,right]=['host','guest'].map(r=>s[r][key]-old[r][key]);
      assert.equal(left+right,Math.min(gain,40-old.host[key]-old.guest[key]));
      for(const r of ['host','guest']) {
        assert.ok(s[r][key]<=20 && (old[r][key]===20 || s[r][key]>old[r][key]));
        assert.equal(s[r].bag.pie,99);
      }
      if(old.host[key]<old.guest[key])assert.ok(left>=right);
      if(old.host[key]>old.guest[key])assert.ok(right>=left);
    }
  }
});

test('only the original live tray can be served once; walking and injuries change the split',()=>{
  const s=pantry();
  s.host.bag.wheat=s.guest.bag.wheat=8;
  const plan=planPicnic(s);
  s.guest.food=0;
  s.host.hp=5;
  const before=structuredClone(s);
  for(const forged of [null,{},structuredClone(plan),{...plan,baker:'__proto__'}]){
    assert.equal(servePicnic(s,forged),false);
    assert.deepEqual(s,before);
  }
  assert.ok(servePicnic(s,plan));
  assert.equal(s.host.hp,11);
  assert.ok(s.guest.food>s.host.food-before.host.food);
  const served=structuredClone(s);
  assert.equal(servePicnic(s,plan),false);
  assert.deepEqual(s,served);
});

test('no side effects on stale ingredients, changed seats, invalid counts or a pair with no appetite',()=>{
  for(const stale of [
    s=>s.guest.bag.berry--,
    s=>s.guest.bag.wheat++,
    s=>s.host=structuredClone(s.host),
    s=>s.guest.bag=structuredClone(s.guest.bag),
    s=>Object.freeze(s.guest.bag),
    s=>s.host.food=s.guest.food=20,
  ]){
    const s=pantry(),plan=planPicnic(s);
    stale(s);
    const before=structuredClone(s);
    assert.equal(servePicnic(s,plan),false);
    assert.deepEqual(s,before);
  }
  for(const invalid of [null,{},newTrail(),{...pantry(),guest:null}])assert.equal(planPicnic(invalid),null);
  for(const bad of [-1,1.25,100,Infinity,NaN,'1']){
    const s=pantry();
    s.host.bag.berry=bad;
    assert.equal(planPicnic(s),null);
  }
  const s=pantry();
  s.host.food=s.guest.food=20;
  assert.equal(planPicnic(s),null);
  s.host.hp=19;s.host.bag.berry=s.guest.bag.berry=0;
  assert.equal(planPicnic(s),null);
  s.guest=s.host;
  assert.equal(planPicnic(s),null);
});
