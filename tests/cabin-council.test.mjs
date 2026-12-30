import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {editCabin,readCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';
import {startPreviewCouncil} from '../scripts/preview-council.mjs';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {ARCADE} from '../cortico-world-nether-cabin/web/cabin-parlor-data.js';

const plan={place:'creek',style:'garden',priority:'stone'};
const styles=['hearth','garden','watch'];
const sample=(line='我觉得这个主意不错。')=>({...plan,line});
async function room(t,options={}) {
  const world=cabin.create({cfg:{enabled:true,port:0}});
  const duo=await startPreviewCouncil(world,{delay:4,...options});
  t.after(()=>duo.stop());
  const server=world.server;
  const call=(path,body={},visit=server.visit)=>fetch(new URL('/api/cabin/'+path,server.openUrl()),{
    method:'POST',headers:{'content-type':'application/json','x-cabin-token':server.authToken,
      ...(visit===null?{}:{'x-cabin-visit':String(visit)})},body:path==='leave'?undefined:JSON.stringify(body),
  });
  const start=async (choices=styles)=>{
    const res=await call('council',{styles:choices});
    assert.equal(res.status,200);
    return (await res.text()).trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
  };
  assert.equal((await call('enter')).status,200);
  return {...duo,world,server,start,call};
}

test('two reciprocal panels negotiate through separate persona tools, no names or free text in partner prompts',async t=>{
  const {world,guest,server,events,start}=await room(t);
  assert.equal(guest.server,null);
  assert.equal(guest.status().openUrl,null);
  const stream=await start();
  assert.deepEqual(events.map(e=>e.role),['host','guest','host']);
  assert.deepEqual(stream.slice(0,-1).map(e=>e.reply.role),['host','guest','host']);
  assert.deepEqual(stream.at(-1),{plan});
  assert.equal(new Set(events.map(e=>e.event.meta.requestId)).size,3);
  assert.ok(events.every(e=>e.options.trigger==='flush'));
  assert.match(events[1].event.text,/pine \/ wood \/ garden/);
  assert.match(events[2].event.text,/creek \/ stone \/ watch/);
  for (const {reply} of stream.slice(0,3)) {
    assert.ok(events.every(e=>!e.event.text.includes(reply.line)));
    assert.ok(!JSON.stringify(server.cabin).includes(reply.line));
  }
  assert.deepEqual(await start(),[{unavailable:true}]);
  assert.equal(events.length,3);
  assert.equal(world.council.outgoing,null);
});

test('two agreeing votes suffice and last completed building is available to both roles',async t=>{
  const {server,start,events}=await room(t,{respond:()=>sample()});
  server.cabin.prefs.homestead={wood:1,stone:5,axe:true,pick:false,lastTrip:{place:'maple',style:'watch',priority:'split'}};
  assert.deepEqual((await start(['garden'])).at(-1),{plan});
  assert.equal(events.length,2);
  for (const {event} of events) {
    assert.match(event.text,/上次建成 maple \/ split \/ watch/);
    assert.doesNotMatch(event.text,/暖灯木屋/);
    assert.match(event.text,/已交付木1石5/);
  }
});

test('off, wrong port, unpaired invitation, single visitor and stale tab cannot trigger a paid event',async t=>{
  const {world,guest,server,call,start,events}=await room(t);
  assert.equal((await call('council',{styles},null)).status,409);
  assert.equal((await call('council',{styles},server.visit-1)).status,409);
  assert.deepEqual(await start(['no-such-house']),[{unavailable:true}]);
  assert.equal((await guest.webUi().invoke('cabin','councilInvite',[{id:'a'.repeat(36)}])).ok,false);
  world.opts.cfg.councilRole='off';
  assert.equal((await call('council',{styles})).status,409);
  world.opts.cfg.councilRole='host';
  server.party={host:{name:'single'}};
  assert.deepEqual(await start(),[{unavailable:true}]);
  server.party={host:{},guest:{},origin:'http://127.0.0.1:18426'};
  assert.deepEqual(await start(),[{unavailable:true}]);
  server.party=null;
  guest.opts.cfg.guestConsolePort=guest.opts.cfg.consolePort;
  assert.deepEqual(await start(),[{unavailable:true}]);
  world.opts.cfg.guestConsolePort=world.opts.cfg.consolePort;
  assert.deepEqual(await start(),[{unavailable:true}]);
  assert.equal(events.length,0);
});

test('returning through the portal while the guest thinks cancels both sides and rejects late replies',async t=>{
  const {start,call,server,events,world,guest}=await room(t,{respond:r=>r==='host'?sample():null});
  const running=start();
  for (let i=0; i<100 && events.length<2;i++) await wait(15);
  assert.equal(events.length,2);
  assert.equal((await call('council',{styles})).status,409);
  assert.equal((await call('leave')).status,200);
  const stream=await running;
  assert.ok(!stream.some(x=>x.plan));
  for (let i=0; i<100 && guest.council.turn.pending;i++) await wait(10);
  assert.equal(guest.council.turn.pending,null);
  assert.equal(world.council.turn.pending,null);
  assert.equal(server.planning,null);
  const outcome=await guest.tools()[0].handler({requestId:events[1].event.meta.requestId,...sample()},{});
  assert.ok(outcome.failed);
});

test('a third vote may combine earlier ideas but cannot introduce a new option',async t=>{
  const {start}=await room(t,{respond:(_role,order)=>({...sample(),place:['pine','creek','maple'][order]})});
  const lines=await start();
  assert.equal(lines.length,3);
  assert.deepEqual(lines.at(-1),{unavailable:true});
});

test('unknown or duplicate session data is not a memory export',()=>{
  const stock={wood:4,stone:2,axe:true,pick:true,complete:false,paused:true};
  const save=plan=>editCabin(readCabin(),{op:'updatePrefs',homestead:{...stock,plan,lastTrip:plan}});
  const saved=save({...sample(),requestId:'test',chat:'private'});
  assert.deepEqual(saved.next.prefs.homestead,{...stock,plan,lastTrip:plan});
  assert.doesNotMatch(saved.data,/private|requestId|我觉得/);
  for (const k of ['place','style','priority']) assert.throws(()=>save({...plan,[k]:'__proto__'}));
});

const arrival={topic:'outing',options:['roam','board','mine']};
test('a cancellable arcade invitation belongs only to the next two-seat arrival, never to a renderer',async t=>{
  const {world,guest,server,call,events}=await room(t,{respond:()=>({activity:'bridge',line:'一起去点灯吧。'})});
  const reserve=(value,owner=world)=>owner.webUi().invoke('cabin','arcadeInvite',[value]);
  assert.equal((await reserve(true)).ok,false,'already inside');
  await call('leave');
  assert.equal((await reserve(true,guest)).ok,false);
  assert.equal((await reserve('fishing')).ok,false);
  assert.equal((await reserve({kind:'fishing'})).ok,false);
  server.cabin.prefs.autoBuild=false;
  assert.equal((await reserve(true)).ok,false);
  server.cabin.prefs.autoBuild=true;
  server.cabin.prefs.parlor={auto:false,host:0,guest:0,draw:0};
  assert.equal((await reserve(true)).ok,false);
  server.cabin.prefs.parlor.auto=true;
  world.opts.cfg.councilRole='chat-host';
  assert.equal((await reserve(true)).ok,false);
  assert.equal(world.outputTap(),undefined,'sharing alone does not listen');
  world.opts.cfg.councilRole='host';
  assert.equal((await reserve(true)).arcadeInvite,true);
  assert.equal((await reserve(false)).arcadeInvite,false);
  assert.equal((await reserve(true)).arcadeInvite,true);
  world.groupChoice=false;
  assert.equal((await (await call('enter')).json()).arcadeInvite,undefined);
  assert.equal(world.status().arcadeInvite,true,'solo visit keeps the invitation');
  await call('leave');
  world.groupChoice=true;
  const entry=await (await call('enter')).json();
  assert.equal(entry.arcadeInvite,true);
  assert.equal(world.status().arcadeInvite,false);
  const options=Object.keys(ARCADE);
  for (const invalid of [['bridge'],[...options.slice(1),'roam'],[...options,'roam']]){
    assert.equal((await call('council',{topic:'outing',options:invalid})).status,409);
  }
  assert.equal(events.length,0);
  const stream=await discuss(call,{topic:'outing',options});
  assert.deepEqual(stream.at(-1),{plan:{activity:'bridge'}});
  assert.equal(events.length,2);
  assert.ok(events.every(x=>x.event.text.includes('星灯游戏厅')));
  assert.equal(world.status().lastBallot,'tool');
  assert.equal(guest.status().lastBallot,'tool');
  assert.equal((await (await call('enter')).json()).arcadeInvite,undefined);
  assert.equal((await call('council',{topic:'outing',options})).status,409);
  await call('leave');
  assert.equal((await (await call('enter')).json()).arcadeInvite,undefined);
  assert.equal(server.arcadeVisit,null);
  assert.equal(events.length,2);
});

async function discuss(call,request=arrival) {
  const res=await call('council',request);
  assert.equal(res.status,200);
  return (await res.text()).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
}
test('a furnished room still gets one conversation, with two independent roles and a constrained third vote',async t=>{
  const {call,server,world,guest,events}=await room(t);
  const s=server.cabin.prefs.trail=newTrail();
  s.scene='cabin';s.guest.food=9;
  s.outings={visits:['read','私人内容'],recent:['farm','私聊记录']};
  server.cabin.prefs.homestead={complete:true,pick:true};
  const stream=await discuss(call);
  assert.deepEqual(stream.at(-1),{plan:{activity:'board'}});
  assert.deepEqual(events.map(x=>x.role),['host','guest','host']);
  assert.match(events[1].event.text,/伙伴提议探矿/);
  assert.match(events[2].event.text,/只从这两项里选一个/);
  for(const {event} of events) {
    assert.match(event.text,/伙伴生命20、饱食9/);
    assert.match(event.text,/初始小屋/);
    assert.match(event.text,/已建过家/);
    assert.match(event.text,/进门提议.*读书。最近安排过照看菜园/);
    assert.doesNotMatch(event.text,/私人内容|私聊记录|lamp|farm /);
    for(const {reply} of stream.slice(0,-1))assert.ok(!event.text.includes(reply.line));
  }
  assert.ok(!JSON.stringify(server.cabin).includes(stream[0].reply.line));
  world.council.next=guest.council.next=0;
  assert.equal((await call('council',arrival)).status,409);
  const reload=await call('enter');
  assert.equal((await reload.json()).arrival,false);
  assert.equal((await call('council',arrival)).status,409);
  assert.equal(events.length,3);
  await call('leave');
  assert.equal((await (await call('enter')).json()).arrival,true);
  assert.deepEqual((await discuss(call)).at(-1),{plan:{activity:'board'}});
  assert.equal(events.length,6);
});

test('an agreement takes two turns and a bad third choice cannot schedule another activity',async t=>{
  const a=await room(t,{respond:()=>({activity:'roam',line:'出门走走吧。'})});
  assert.deepEqual((await discuss(a.call)).at(-1),{plan:{activity:'roam'}});
  assert.equal(a.events.length,2);
  const b=await room(t,{respond:(_,i)=>({activity:['mine','board','roam'][i],line:'我有个主意。'})});
  assert.deepEqual((await discuss(b.call)).at(-1),{unavailable:true});
  assert.equal(b.events.length,3);
});

test('a building-only peer is detected before either model is billed and manual planning still works',async t=>{
  const {world,guest,events,call,start}=await room(t);
  world.opts.demoCouncil=false;
  guest.opts.demoCouncil=false;
  const panel=guest.council.panel.bind(guest.council);
  guest.council.panel=(method,data)=>panel(method,method==='councilReady'?{...data,topic:undefined}:data);
  assert.equal(world.council.mode,'live');
  assert.deepEqual(await discuss(call),[{unavailable:true}]);
  assert.equal(events.length,0);
  assert.equal((await call('council',arrival)).status,409);
  assert.deepEqual((await start()).at(-1),{plan});
  assert.deepEqual(events.map(e=>e.role),['host','guest','host']);
});

test('no invitation when paused, chat-only, single, stale, or given unknown activities or extra free text',async t=>{
  const {call,world,server,events}=await room(t);
  for(const req of [{...arrival,options:[]},{...arrival,options:['__proto__']},{...arrival,text:'私事'}])
    assert.equal((await call('council',req)).status,400);
  assert.equal((await call('council',arrival,server.visit-1)).status,409);
  server.cabin.prefs.autoBuild=false;
  assert.equal((await call('council',arrival)).status,409);
  server.cabin.prefs.autoBuild=true;
  world.opts.cfg.councilRole='chat-host';
  assert.equal((await call('council',arrival)).status,409);
  world.opts.cfg.councilRole='host';
  server.party={host:{}};
  assert.deepEqual(await discuss(call),[{unavailable:true}]);
  assert.equal(events.length,0);
});
