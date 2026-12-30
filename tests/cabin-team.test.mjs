import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newTrail,readTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {workMine,readMine,nextMine,seamAt} from '../cortico-world-nether-cabin/web/cabin-mine.js';
import {rescuePlan,registerFall,finishBridge,carePlan,readTeam,newTeam,floorGivesWay} from '../cortico-world-nether-cabin/web/cabin-team.js';
import {roomSummary} from '../cortico-world-nether-cabin/dist/cabin-commands.js';
import {chatVars,cleanStatus} from '../cortico-world-nether-cabin/dist/cabin-chat.js';

const duo=['host','guest'];
const room={stone:99,copper:99,crystal:99};
function trip(run=0,depth=1){
  const s=newTrail();
  s.scene='mine';
  s.mine.runs=run;
  while(s.mine.depth<depth){
    const id=nextMine(s.mine,{room});
    assert.notEqual(id,'exit');
    assert.ok(workMine(s.mine,id,{room,pick:true}).ok);
  }
  const strikes=[];
  for(const role of duo){
    const id=nextMine(s.mine,{room});
    let result;
    do {
      result=workMine(s.mine,id,{room,pick:true});
      assert.ok(result.ok);
    }while(!result.reward);
    strikes.push({role,run,index:Number(id.split('-').at(-1))});
  }
  assert.deepEqual(readMine(s.mine),s.mine);
  return {s,strikes};
}

test('a real broken seam, a healthy miner and a present companion are all required',()=>{
  const {s,strikes}=trip();
  assert.equal(seamAt(s.mine,3).remaining,0);
  assert.equal(seamAt(s.mine,5).remaining,3);
  assert.equal(rescuePlan(s,['host'],strikes),null);
  assert.equal(rescuePlan(s,['guest'],strikes),null);
  for(const index of [0,5,7,1.4,-1,{},'__proto__']){
    assert.equal(rescuePlan(s,duo,[{index,role:'host',run:0}]),null);
  }
  assert.equal(rescuePlan(s,duo,[{...strikes[0],run:1}]),null);
  s.host.hp=3;
  assert.equal(rescuePlan(s,duo,strikes).role,'guest');
  s.guest.hp=1;
  assert.equal(rescuePlan(s,duo,strikes),null);
  const again=trip(1);
  assert.equal(floorGivesWay(again.s,duo,'host',3,()=>.9),false);
  assert.equal(floorGivesWay(again.s,duo,'host',3,()=>.02),true);
  assert.equal(floorGivesWay(again.s,['host'],'host',3,()=>0),false);
  assert.equal(floorGivesWay(again.s,duo,'host',5,()=>0),false);
  const deep=trip(2,2);
  deep.s.team.helper='guest';
  assert.equal(rescuePlan(deep.s,duo,deep.strikes).role,'guest');
});

test('landing and repair are separate, idempotent and safe on mid-event saves',()=>{
  for(const owner of ['host','guest',null]){
    const {s,strikes}=trip();
    if(owner)s[owner].bag.wood=2;
    const plan=rescuePlan(s,duo,strikes);
    assert.equal(plan.timber,owner);
    assert.equal(finishBridge(s,plan),false);
    assert.ok(registerFall(s,plan,-1));
    assert.equal(registerFall(s,plan,1),false);
    assert.equal(s.team.rescues,0);
    assert.equal(s.host.bag.wood+s.guest.bag.wood,owner?2:0);
    const safe=readTrail(JSON.parse(JSON.stringify(s)));
    assert.equal(rescuePlan(safe,duo,strikes),null);
    assert.equal(safe.team.incident.side,-1);
    assert.equal(finishBridge(s,{...plan,index:4}),false);
    assert.ok(finishBridge(s,plan));
    assert.equal(s.team.rescues,1);
    assert.equal(s.team.helper,'guest');
    assert.equal(finishBridge(s,plan),false);
    assert.equal(s.host.bag.wood+s.guest.bag.wood,owner?1:0);
    assert.deepEqual(readTrail(s),s);
    assert.equal(readTeam(s.team,{...s.mine,runs:1}).incident,null);
    assert.equal(readTeam(s.team,{...s.mine,hits:Array(9).fill(0)}).incident,null);
  }
});

test('old saves retain inventories, and no live positions or guest data enter a team record',()=>{
  const {s}=trip();
  delete s.team;
  s.host.bag.copper=17;
  assert.deepEqual(readTrail(s),{...s,team:newTeam()});
  s.team={rescues:2,helper:'guest',gifts:-1,meals:1e9,rawName:'hide',x:40,phase:'stuck',
    incident:{run:0,index:3,repaired:true,side:-1,html:'hide'}};
  const clean=readTrail(s);
  assert.deepEqual(clean.team,{rescues:2,helper:'guest',gifts:0,meals:0,
    incident:{run:0,index:3,repaired:true,side:-1}});
  assert.deepEqual(readTeam(null,s.mine),newTeam());
  assert.equal(readTeam({rescues:3,helper:'unknown'},s.mine).helper,null);
});

test('care does not conjure supplies, feed a missing seat or take the last bite from a sicker partner',()=>{
  const s=newTrail();
  assert.equal(carePlan(s,duo),null);
  s.host.hp=18;
  s.guest.bag.carrot=1;
  const before=structuredClone(s);
  assert.deepEqual(carePlan(s,duo,'host'),{from:'guest',to:'host',id:'carrot'});
  assert.deepEqual(s,before);
  assert.equal(carePlan(s,['host'],'host'),null);
  s.host.bag.carrot=99;
  assert.equal(carePlan(s,duo,'host').id,'berry');
  s.guest.bag.berry=0;
  s.host.bag.carrot=0;s.host.bag.berry=0;
  s.host.food=4;
  s.guest.hp=3;s.guest.food=2;
  assert.equal(carePlan(s,duo),null);
  s.guest.hp=20;s.guest.food=20;
  assert.equal(carePlan(s,duo).id,'carrot');
  s.guest.bag.carrot=0;
  assert.equal(carePlan(s,duo),null);
});

test('both chat relays keep real activity separate from history and reject unknown text',async()=>{
  const {s}=trip();
  s.cooperation='rescue';
  s.team={rescues:4,meals:3,gifts:5,helper:'host',incident:{run:0,index:3},label:'hide'};
  const packet={phase:'play',placed:0,total:0,duo:true,trail:s,room:'inside',live:true,
    stock:{wood:1,stone:2,axe:true,pick:true,paused:false,complete:true}};
  const status=cleanStatus(packet);
  assert.deepEqual(cleanStatus(status),status);
  assert.deepEqual(status.trail.team,{rescues:4,meals:3,gifts:5,helper:'host'});
  assert.equal(status.trail.cooperation,'rescue');
  assert.doesNotMatch(JSON.stringify(status),/incident|index|hide/);
  const owner=roomSummary({...packet,duo:false});
  assert.equal(owner.trail.guest,undefined);
  assert.equal(owner.trail.team,undefined);
  assert.equal(owner.trail.cooperation,undefined);
  const world={running:true,opts:{cfg:{}},chatPeer:{isGuest:true,request:async()=>({status})}};
  const prompt=(await chatVars(world))['cabin.state'];
  assert.match(prompt,/搭梯救援/);
  assert.match(prompt,/上次由主位/);
  status.live=false;
  assert.doesNotMatch((await chatVars(world))['cabin.state'],/正在矿洞里搭梯/);
  for(const cooperation of ['__proto__','<img>',{},'picnic','water']){
    assert.equal(roomSummary({...packet,trail:{...s,cooperation}}).trail.cooperation,undefined);
  }
});
