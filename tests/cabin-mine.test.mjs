import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  newMine,readMine,mineTargets,mineName,workMine,nextMine,
} from '../cortico-world-nether-cabin/web/cabin-mine.js';

const room={stone:99,copper:99,crystal:99};
const find=(s,kind,name)=>mineTargets(s).find(t=>t.kind===kind && (!name || t.name===name))?.id;
const strike=(s,id,pick=false)=>workMine(s,id,{room,pick});

test('only strike counts and reachable floors survive a save',()=>{
  const s=newMine();
  assert.deepEqual(readMine(s),s);
  assert.deepEqual(readMine({...s,prompt:'x',items:['crystal']}),s);
  for(const bad of [null,[],{}, {...s,runs:1e6},{...s,runs:'1'},{...s,depth:1},{...s,depth:-1},
    {...s,hits:[]},{...s,hits:new Array(9)},{...s,hits:Array(10).fill(0)}]) assert.equal(readMine(bad),null);
  for(const [slot,n] of [[0,2],[1,3],[1,-1],[2,'2'],[2,0.5],[2,Infinity],[3,1],[8,1]]){
    const malformed=structuredClone(s);
    malformed.hits[slot]=n;
    assert.equal(readMine(malformed),null);
  }
  const copper=find(s,'dig','铜矿');
  assert.ok(!strike(s,copper).reward);
  const saved=readMine(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(saved,s);
  assert.equal(workMine(s,copper,{room:{...room,copper:0}}).ok,false);
  assert.deepEqual(saved,s,'a full backpack preserves the first strike');
  assert.deepEqual(strike(saved,copper).reward,{copper:1});
  assert.notDeepEqual(saved,s);
  assert.equal(strike(saved,copper).ok,false,'late second visitor');
  assert.equal(strike(s,'exit').exit,true);
  assert.deepEqual(strike(s,copper).reward,{copper:1});
  assert.equal(strike(s,'down-0').ok,false);
});

test('full bags, wrong ids and early descents cannot consume a vein',()=>{
  const s=newMine(),original=newMine();
  const stone=find(s,'dig','石料'),copper=find(s,'dig','铜矿');
  for(const bad of [undefined,null,1,0,-1,100,NaN,'2',false]){
    assert.equal(workMine(s,stone,{room:{stone:bad}}).ok,false);
  }
  for(const id of ['down-0','up-0','__proto__','vein-0-7',28,{},null]) assert.equal(strike(s,id).ok,false);
  assert.equal(nextMine(s,{room:{...room,stone:1}}),copper);
  assert.equal(nextMine(s,{room:{}}),'exit');
  assert.deepEqual(s,original);
  assert.deepEqual(workMine(s,stone,{room:{stone:2}}).reward,{stone:2});
  assert.equal(strike(s,stone).ok,false);
  assert.deepEqual(strike(s,copper,true).reward,{copper:1});
  assert.equal(strike(s,copper,true).ok,false,'another miner already collected this vein');
});

test('three floors, lift, tools, return visits and rotating ore',()=>{
  for(const pick of [false,true]){
    const s=newMine();
    for(let trip=0;trip<4;trip++){
      const first=nextMine(s,{pick,room});
      const depths=new Set(),names=new Set(),loot={stone:0,copper:0,crystal:0};
      let strikes=0;
      for(let action=0;action<40;action++){
        assert.deepEqual(readMine(s),s);
        names.add(mineName(s));
        depths.add(s.depth);
        const targets=mineTargets(s);
        assert.equal(new Set(targets.map(t=>t.id)).size,targets.length);
        for(const t of targets){
          assert.ok(t.x>=.1 && t.x<=.84);
          assert.match(t.id,/^[a-z0-9-]+$/);
        }
        const id=nextMine(s,{room,pick}),target=targets.find(t=>t.id===id);
        const result=strike(s,id,pick);
        assert.ok(result.ok);
        if(result.exit)break;
        assert.ok(result.effort>=1 && result.effort<=60);
        if(target.kind==='dig') strikes++;
        if(target.kind==='down'){
          assert.equal(strike(s,id).ok,false);
          const before=structuredClone(s);
          assert.ok(strike(s,'exit').exit);
          assert.deepEqual(s,before);
          assert.ok(strike(s,find(s,'up')).ok);
          assert.equal(s.depth,before.depth-1);
          assert.ok(strike(s,find(s,'down')).ok);
          assert.deepEqual(s,before);
        }
        for(const [key,n] of Object.entries(result.reward??{}))loot[key]+=n;
      }
      assert.equal(s.runs,trip+1);
      assert.equal(s.depth,0);
      assert.equal(strike(s,first,pick).ok,false);
      assert.deepEqual([...depths],[0,1,2]);
      assert.equal(names.size,3);
      assert.equal(strikes,pick?12:19);
      assert.deepEqual(loot,{stone:4,copper:4,crystal:3});
    }
  }
});
