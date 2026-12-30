import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newTrail, readTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {newMine,workMine,nextMine} from '../cortico-world-nether-cabin/web/cabin-mine.js';
import {floorGivesWay} from '../cortico-world-nether-cabin/web/cabin-team.js';
import {OUTINGS, remember, localTalk, optionsFor, nextAction} from '../cortico-world-nether-cabin/web/cabin-outings.js';
import {createAgenda} from '../cortico-world-nether-cabin/web/cabin-agenda.js';
import {roomSummary} from '../cortico-world-nether-cabin/dist/cabin-commands.js';
const seats=['host','guest'];
const env={parlor:true,build:true,farm:true,home:'cabin'};
function dice(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

test('the host tool exposes exactly the known intentions, without asking for route dependencies',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../cortico-world-nether-cabin/describe.json',import.meta.url)));
  const reply=manifest.tools.find(t=>t.name==='nether_cabin_reply').parameters;
  assert.deepEqual(reply.properties.activity.enum,Object.keys(OUTINGS));
  assert.deepEqual(reply.required,['requestId','line']);
  assert.equal(reply.additionalProperties,false);
  for(const id of ['rescue','fall','teleport','force','__proto__'])assert.ok(!Object.hasOwn(OUTINGS,id));
});

test('repeated offline arrivals vary, both seats lead, replies can change the plan, and a save only keeps bounded IDs',()=>{
  const rng=dice(72),seen=new Map(),leaders=new Set(),pairs=new Set();
  let s=newTrail(),counters=0;
  const options=optionsFor(s,seats,env);
  for(let i=0;i<1500;i++) {
    const {activity,lines}=localTalk(s,seats,options,env,true,rng);
    const prior=s.outings?.visits[0];
    assert.ok(options.includes(activity));
    assert.notEqual(activity,prior);
    assert.notEqual(lines[0].role,lines[1].role);
    if(lines.length===3){assert.equal(lines[2].role,lines[0].role);counters++;}
    leaders.add(lines[0].role);
    seen.set(activity,(seen.get(activity) || 0)+1);
    if(prior)pairs.add(prior+'/'+activity);
    remember(s,activity,true);
    s=readTrail(JSON.parse(JSON.stringify(s)));
    assert.ok(s.outings.visits.length<=3 && s.outings.recent.length<=3);
    assert.ok(!JSON.stringify(s).includes(lines[0].line));
  }
  assert.deepEqual([...seen.keys()].sort(),options.sort());
  assert.equal(leaders.size,2);
  assert.ok(pairs.size>55 && counters>250);
  assert.ok(Math.max(...seen.values())<460);
  const opening=s.outings.visits[0];
  const later=localTalk(s,seats,options,env,false,rng);
  assert.notEqual(later.activity,opening);
  remember(s,later.activity,false);
  assert.equal(s.outings.visits[0],opening);
  assert.equal(s.outings.recent[0],later.activity);
});

test('availability respects solo hands, health, full packs, automatic invitations, construction and wet fields',()=>{
  const s=newTrail();
  s.guest.bag.copper=1;
  s.host.bag.crystal=1;
  const home={farm:false,build:false,parlor:false,lamp:'home'};
  const solo=optionsFor(s,['host'],home);
  assert.deepEqual(solo,['mine','roam','read','ball']);
  assert.deepEqual(localTalk(s,['host'],solo,home,true).lines,[]);
  assert.ok(optionsFor(s,seats,home).includes('lamp'));
  assert.ok(!optionsFor(s,seats,home).includes('board'));
  s.host.hp=2;
  assert.ok(!optionsFor(s,seats,env).includes('mine'));
  for(const r of seats) {
    s[r].hp=s[r].food=20;
    Object.assign(s[r].bag,{stone:99,crystal:99,copper:99});
  }
  const can=optionsFor(s,seats,env);
  assert.ok(!can.includes('picnic') && !can.includes('mine'));
  assert.ok(can.includes('build') && can.includes('board'));
});

test('intentions derive only currently missing actions, with no unconditional farm or mine prerequisite',()=>{
  const s=newTrail();
  const act=id=>nextAction(id,s,seats,env);
  assert.deepEqual(act('board'),{kind:'door',target:'cabin'});
  assert.deepEqual(act('mine'),{kind:'travel',zone:2});
  assert.equal(act('farm').zone,1);
  assert.equal(act('build').kind,'build');
  assert.deepEqual(act('picnic'),{kind:'harvest',item:'wheat',role:'host'});
  s.regrow.wheat=21;
  assert.equal(act('picnic').kind,'wait');
  s.host.bag.wheat=s.guest.bag.wheat=1;
  assert.deepEqual(act('picnic'),{kind:'door',target:'cabin'});
  s.scene='cabin';
  assert.equal(act('picnic').kind,'picnic');
  s.host.bag.berry=s.guest.bag.berry=0;
  assert.deepEqual(act('picnic'),{kind:'door',target:'plain'});
  s.scene='plain';
  assert.equal(act('picnic').item,'berry');
  s.scene='mine';
  assert.deepEqual(act('read'),{kind:'door',target:'plain'});
  assert.equal(act('mine').kind,'dig');
  s.host.food=4;
  assert.equal(act('mine').target,'plain');
  s.scene='plain';
  assert.equal(act('mine').item,'berry');
  s.host.bag.berry=1;
  assert.equal(act('mine').zone,2);
});

test('a lamp requires a real address and material transfer, unlike a board game in the starter cabin',()=>{
  const s=newTrail();
  const house={...env,lamp:'one',home:'two'};
  const lamp=()=>nextAction('lamp',s,seats,house);
  s.host.bag.crystal=1;s.guest.bag.copper=1;
  assert.equal(lamp().target,'one');
  s.scene='home';s.residence='two';
  assert.equal(lamp().target,'plain');
  s.residence='one';
  assert.deepEqual(lamp(),{kind:'pass',role:'guest',item:'copper'});
  s.guest.bag.copper=0;s.host.bag.copper=1;
  assert.deepEqual(lamp(),{kind:'lamp',role:'host'});
  assert.equal(nextAction('lamp',s,seats,env).kind,'done');
  assert.equal(nextAction('board',s,seats,env).kind,'play');
});

test('mining can be calm or dangerous on every expedition number, with no idle-frame rerolls',()=>{
  const rng=dice(4891);
  const room={stone:99,copper:99,crystal:99};
  const outcomes=[new Set(),new Set()],totals=[0,0,0];
  for(let n=0;n<1000;n++) {
    const s=newTrail();s.scene='mine';
    s.mine={...newMine(),runs:n};
    let risk=0,calls=0;
    for(;;){
      const id=nextMine(s.mine,{room});
      if(id==='exit')break;
      const hit=workMine(s.mine,id,{room,pick:true});
      if(!hit.reward)continue;
      const index=Number(id.split('-').at(-1));
      if(floorGivesWay(s,seats,'host',index,()=>{calls++;return rng();})){
        risk=s.mine.depth;
        s.team.incident={run:n,index,side:1,repaired:true};
      }
    }
    assert.ok(calls>=1 && calls<=6);
    if(!risk)assert.equal(calls,6);
    totals[risk]++;
    outcomes[n%2].add(risk);
  }
  assert.ok(totals[0]>350 && totals[0]<650);
  for(const kinds of outcomes)assert.deepEqual([...kinds].sort(),[0,1,2]);
});

test('old saves retain supplies and both chat relays only see confirmed activity IDs',()=>{
  const old=newTrail();
  assert.deepEqual(readTrail(old),old);
  const injected={...old,outings:{visits:['mine','url','board','ball'],recent:['__proto__','lamp','read'],line:'private'}};
  const s=readTrail(injected);
  assert.deepEqual(s.outings,{visits:['mine','board'],recent:['lamp','read']});
  const packet={phase:'play',placed:0,total:0,duo:true,stock:{wood:0,stone:0,axe:true,pick:true,paused:false,complete:true},
    trail:{...s,intention:'mine',line:'private'}};
  const status=roomSummary(packet);
  assert.equal(status.trail.intention,'mine');
  assert.deepEqual(roomSummary(status),status);
  assert.ok(!JSON.stringify(status).includes('private'));
  packet.trail.intention='constructor';
  assert.equal(roomSummary(packet).trail.intention,undefined);
  packet.trail.choosing=true;
  assert.equal(roomSummary(packet).trail.choosing,true);
});

test('no reissued consultation on subsequent activities, dropped roles, pause or a superseded document',async()=>{
  let time=0,active=true,roles=seats;
  const deferred=[],accepted=[];
  const ctx={arrival:true,autoplay:()=>active,roles:()=>roles,panelOpen:()=>false,canRoll:()=>true,
    dragging:()=>false,now:()=>time,councilMode:()=>'live',turn(){},say(){},nod(){},point:()=>({x:0}),
    consult:(options,signal,reply)=>new Promise(resolve=>deferred.push({signal,reply,resolve}))};
  const s=newTrail();
  const view={discuss(){}};
  const agenda=createAgenda(ctx,s,view,id=>accepted.push(id));
  agenda.begin(roles,env);
  const [first]=deferred;
  first.reply({role:'host',line:'出发吧。',activity:'mine'});
  agenda.advance();
  active=false;
  agenda.advance();
  assert.ok(first.signal.aborted);
  first.resolve({activity:'mine'});
  await Promise.resolve();
  assert.equal(agenda.pending,false);
  assert.deepEqual(accepted,[]);
  active=true;
  agenda.begin(roles,env);
  for(let i=0;i<6;i++){time+=3000;agenda.advance();}
  assert.equal(accepted.length,1);
  assert.equal(deferred.length,1);
  assert.deepEqual(s.outings.visits,[]);
  const another=createAgenda(ctx,s,view,id=>accepted.push(id));
  another.begin(roles,env);
  roles=['host'];
  another.advance();
  assert.ok(deferred[1].signal.aborted);
  assert.ok(!another.pending);
  const replaced=createAgenda({...ctx,arrival:false},s,view,()=>{});
  roles=seats;
  replaced.begin(roles,env);
  assert.equal(deferred.length,2);
  replaced.cancel();
});

test('a stalled deciding turn uses only the two proposals and ignores a late response',async()=>{
  const s=newTrail();
  let now=0,resolve,signal,requests=0;
  const accepted=[],frames=[];
  const ctx={arrival:true,autoplay:()=>true,roles:()=>seats,panelOpen:()=>false,canRoll:()=>true,
    dragging:()=>false,now:()=>now,councilMode:()=>'live',turn(){},say(){},nod(){},point:()=>({x:0}),
    consult:(_,abort,reply)=>{
      requests++;
      signal=abort;
      reply({role:'host',line:'去挖矿？',activity:'mine'});
      reply({role:'guest',line:'我想下棋！',activity:'board'});
      return new Promise(done=>{resolve=done;});
    }};
  const agenda=createAgenda(ctx,s,{discuss:m=>frames.push(m)},id=>accepted.push(id));
  agenda.begin(seats,env);
  now=3000;agenda.advance();
  assert.equal(accepted.length,0);
  assert.equal(s.outings,undefined);
  now=146000;agenda.advance();
  assert.ok(signal.aborted);
  assert.ok(frames.some(f=>f?.fallback && f.mode==='local'));
  resolve({activity:'roam'});
  await Promise.resolve();
  for(let i=0;i<4;i++){now+=3000;agenda.advance();}
  assert.equal(requests,1);
  assert.equal(accepted.length,1);
  assert.ok(['mine','board'].includes(accepted[0]));
  assert.deepEqual(s.outings.visits,accepted);
  assert.equal(agenda.pending,false);
});
