import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newFarm,readFarm,farmTargets,tickFarm,workFarm,nextFarm} from '../cortico-world-nether-cabin/web/cabin-farm.js';
import {newTrail,readTrail,share,eat} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const backpack=()=>({seed:3,carrot:0,wheat:0,berry:0});
const grow=(farm,n,rain=false)=>{for(let i=0;i<n;i++)tickFarm(farm,{rain});};

test('the garden returns clean independent save data and rejects impossible growth',()=>{
  const farm=newFarm();
  workFarm(farm,'sow-wheat',backpack());
  grow(farm,7,true);
  assert.deepEqual(farm.plots.map(p=>p.age),[0,8,0]);
  const copy=structuredClone(farm);
  copy.label='unused';
  copy.plots[2].name='unused';
  const clean=readFarm(copy);
  assert.deepEqual(clean,farm);
  clean.plots[1].age++;
  assert.equal(copy.plots[1].age,8);
  for(const plots of [null,[],Array(3),[...farm.plots,farm.plots[0]],{},false])
    assert.equal(readFarm({plots}),null);
  for(const [age,wet] of [[0,true],[1,1],[1.1,false],[2,false],[20,true],[-1,true],['1',false],[NaN,false],[Infinity,true]]){
    const bad=structuredClone(farm);
    bad.plots[0]={age,wet};
    assert.equal(readFarm(bad),null);
  }
});

test('a dry garden waits. Water once or let rain irrigate all planted rows',()=>{
  const farm=newFarm(),a=backpack(),b=backpack();
  assert.ok(!tickFarm(farm,{rain:true}));
  for(const [item,time,amount] of [['carrot',18,3],['wheat',24,4],['berry',30,4]]){
    const sow='sow-'+item,water='water-'+item,harvest='harvest-'+item;
    assert.ok(workFarm(farm,sow,a).ok);
    assert.ok(!workFarm(farm,sow,b).ok);
    assert.ok(!workFarm(farm,harvest,a).ok);
    assert.equal(tickFarm(farm),false);
    if(item==='wheat')assert.ok(tickFarm(farm,{rain:true}));
    else assert.ok(workFarm(farm,water,b).ok);
    assert.ok(!workFarm(farm,water,a).ok);
    grow(farm,time-(item==='wheat'?2:1));
    assert.ok(!workFarm(farm,harvest,a).ok);
    const resumed=readFarm(JSON.parse(JSON.stringify(farm)));
    assert.ok(tickFarm(resumed));
    grow(resumed,40,true);
    assert.equal(tickFarm(resumed),false);
    assert.ok(workFarm(resumed,harvest,b).ok);
    assert.ok(!workFarm(resumed,harvest,a).ok);
    assert.equal(b[item],amount);
    assert.equal(a[item],0);
    assert.deepEqual(resumed,newFarm());
    farm.plots=resumed.plots;
  }
  assert.equal(a.seed,0);
  assert.equal(b.seed,3);
  assert.ok(!workFarm(farm,'sow-carrot',a).ok);
  assert.ok(workFarm(farm,'seeds',a).ok);
  assert.ok(!workFarm(farm,'seeds',a).ok);
  assert.equal(a.seed,3);
  assert.ok(workFarm(farm,'sow-carrot',a).ok);
});

test('garden neither wastes a ripe harvest nor suggests blocked or stale jobs',()=>{
  const farm=newFarm(),a=backpack();
  for(const {id,x,kind} of farmTargets(farm)){
    assert.ok(x>=.1 && x<=.9);
    if(kind==='sow')assert.ok(workFarm(farm,id,a).ok);
  }
  grow(farm,30,true);
  const before=structuredClone(farm);
  const full={seed:0,carrot:99,wheat:97,berry:98};
  for(const id of ['harvest-wheat','harvest-berry','sow-carrot','__proto__','constructor',null]){
    assert.ok(!workFarm(farm,id,full).ok);
    assert.deepEqual(farm,before);
  }
  assert.equal(nextFarm(farm,full),null);
  full.wheat=95;
  assert.equal(nextFarm(farm,full),'harvest-wheat');
  assert.ok(workFarm(farm,'harvest-wheat',full).ok);
  assert.equal(full.wheat,99);
  assert.equal(nextFarm(farm,full),null);
});

test('an autonomous farmer with no seeds grows all three crops over repeated outings',()=>{
  const farm=newFarm(),bag={...backpack(),seed:0};
  assert.equal(nextFarm(farm,bag),'seeds');
  for(let i=0;i<40;i++){
    const id=nextFarm(farm,bag);
    if(id)assert.ok(workFarm(farm,id,bag).ok);
    grow(farm,12);
  }
  for(const id of ['carrot','wheat','berry'])assert.ok(bag[id]>=6,id);
});

test('a pre-garden visit gains seeds, saves half-grown crops and shares food after reopening',()=>{
  const old=newTrail();
  delete old.farm;
  for(const seat of [old.host,old.guest]){
    delete seat.bag.seed;
    delete seat.bag.carrot;
  }
  old.host.bag.wood=7;
  const trip=readTrail(old);
  assert.deepEqual(trip.farm,newFarm());
  assert.equal(trip.host.bag.wood,7);
  assert.ok(workFarm(trip.farm,'sow-carrot',trip.host.bag).ok);
  assert.ok(workFarm(trip.farm,'water-carrot',trip.guest.bag).ok);
  grow(trip.farm,9);
  const resumed=readTrail(JSON.parse(JSON.stringify(trip)));
  assert.deepEqual(resumed,trip);
  assert.deepEqual([resumed.host.bag.seed,resumed.guest.bag.seed],[2,3]);
  grow(resumed.farm,9);
  const {host,guest}=resumed;
  assert.ok(workFarm(resumed.farm,'harvest-carrot',guest.bag).ok);
  assert.ok(share(guest,host,'carrot'));
  host.food=10;
  assert.ok(eat(host,'carrot'));
  assert.equal(host.food,16);
  assert.deepEqual([host.bag.carrot,guest.bag.carrot],[0,2]);
  assert.deepEqual(readTrail(resumed),resumed);
});
