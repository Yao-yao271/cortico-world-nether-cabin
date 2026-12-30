import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {editCabin,readCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';
import {startPreviewCouncil} from '../scripts/preview-council.mjs';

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
