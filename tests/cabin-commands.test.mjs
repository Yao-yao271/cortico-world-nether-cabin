import {enterRoom} from './enter-room.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { CabinCommands, commandParams, roomSummary } from '../cortico-world-nether-cabin/dist/cabin-commands.js';
import { CabinServer } from '../cortico-world-nether-cabin/dist/cabin-server.js';
import { newTrail } from '../cortico-world-nether-cabin/web/cabin-packs.js';

const stock={wood:2,stone:3,axe:true,pick:false,paused:false,complete:false};
const status={phase:'idle',placed:0,total:0,duo:true,stock};
const gather={action:'gather',material:'wood',count:4,place:'creek'};
const plan={place:'maple',style:'watch',priority:'stone'};
const success=code=>({ok:true,code});
const failure=code=>({ok:false,code});

async function fixture(t, opts={}) {
  const server=new CabinServer({port:0,...opts});
  await server.start();
  t.after(()=>server.stop());
  const post=(route,body,headers={})=>fetch(new URL('/api/cabin/'+route,server.openUrl()),{
    method:'POST', body:JSON.stringify(body),
    headers:{'x-cabin-token':server.authToken,'content-type':'application/json',...headers},
  });
  const enter=async (headers={})=>{
    const response=await post('enter',{},headers);
    assert.equal(response.status,200);
    const {visit,page}=await response.json();
    let seq=0;
    const poll=(body={},extra={})=>post('commands',{seq:++seq,status,...body},{
      'x-cabin-visit':String(visit),'x-cabin-page':page,...headers,...extra,
    });
    return {visit,poll,send:async body=>(await poll(body)).json()};
  };
  return {server,post,enter};
}

test('chat sees the right backpacks without identities, hidden seats or raw simulation data',()=>{
  const trail=newTrail();
  trail.host.title='not for prompt';
  trail.guest.bag.note='not for prompt';
  trail.host.bag.wheat=5;
  trail.guest.hp=13;
  const duo=roomSummary({...status,trail});
  assert.equal(duo.trail.scene,'plain');
  assert.equal(duo.trail.host.bag.wheat,5);
  assert.equal(duo.trail.guest.hp,13);
  assert.doesNotMatch(JSON.stringify(duo),/not for prompt|regrow|effort/);
  const solo=roomSummary({...status,duo:false,trail});
  assert.deepEqual(solo.trail,{scene:'plain',host:duo.trail.host});
  trail.host.bag.pie=100;
  assert.equal(roomSummary({...status,trail}).trail,undefined);
  trail.host.bag.pie=1;
  trail.host.hp=0;
  assert.equal(roomSummary({...status,trail}).trail,undefined);
});

test('journey summaries survive the guest relay without raw maps or room addresses',()=>{
  const trail=newTrail();
  trail.zone=1;
  trail.farm.plots[0]={age:19,wet:true};
  trail.farm.plots[1]={age:1,wet:false};
  trail.host.bag.crystal=2;
  trail.guest.bag.carrot=3;
  trail.residence='plot-12';
  trail.lights=['plot-12'];
  for(const scene of ['plain','mine','home']) {
    trail.scene=scene;
    trail.mine.depth=1;
    const safe=roomSummary({...status,trail});
    assert.deepEqual(roomSummary(safe).trail,safe.trail);
    assert.deepEqual([safe.trail.planted,safe.trail.ripe],[2,1]);
    assert.equal(safe.trail.host.bag.crystal,2);
    assert.equal(safe.trail.guest.bag.carrot,3);
    assert.equal(safe.trail.depth,scene==='mine'?1:undefined);
    assert.equal(safe.trail.lit,scene==='home'?true:undefined);
    assert.equal(safe.trail.zone,scene==='plain'?1:undefined);
    assert.doesNotMatch(JSON.stringify(safe.trail),/plot-|hits|lights|plots|regrow/);
  }
});

test('commands and summaries never carry arbitrary text, unknown choices or invalid counts',()=>{
  for (const cmd of [gather,{action:'craft',tool:'axe'},{action:'build',...plan},
    {action:'pause'},...['ball','read','nap'].map(game=>({action:'play',game}))]) {
    assert.deepEqual(commandParams({...cmd,message:'discard',speaker:'discard'}),cmd);
  }
  for (const cmd of [{action:'other'},{...gather,material:'unknown'},{...gather,place:'toString'},
    ...[0,-2,9,1.5,'2'].map(count=>({...gather,count})),{action:'build',style:'other'},
    {action:'build',priority:'__proto__'},{action:'craft',tool:'other'},{action:'play',game:'other'}])
    assert.equal(commandParams(cmd),null);
  assert.deepEqual(roomSummary({...status,lines:['discard'],stock:{
    ...stock,owner:'discard',plan:{...plan,line:'discard'},lastTrip:{place:'unknown'},
  }}),{...status,stock:{...stock,plan}});
  for (const bad of [{phase:'arbitrary'},{duo:1},{placed:1},{total:Infinity},
    {stock:{...stock,wood:100}},{stock:{...stock,axe:'yes'}}]) assert.equal(roomSummary({...status,...bad}),null);
});

test('the first command waits for attachment and a loaded room, then needs one authenticated claim and ACK',async t=>{
  const {server,enter}=await fixture(t);
  assert.deepEqual(await server.command(gather),failure('inactive'));
  server.setActive(true);
  const pending=server.command({...gather,message:'not sent'});
  assert.deepEqual(await server.command(gather),failure('busy'));
  const page=await enter();
  assert.equal((await page.poll({}, {'x-cabin-token':'wrong'})).status,401);
  assert.equal((await page.poll({}, {'x-cabin-page':'wrong'})).status,409);
  assert.equal((await page.poll({}, {'x-cabin-visit':''})).status,409);
  assert.ok(!(await page.send({status:null})).offer);
  assert.equal(server.chatStatus(),null);
  const {offer}=await page.send();
  assert.ok(offer);
  assert.ok(!(await page.send({seq:1,claim:offer})).command);
  const {command}=await page.send({claim:offer});
  assert.deepEqual(command.cmd,gather);
  assert.ok(!(await page.send({claim:offer})).command);
  await page.send({ack:{id:'other',ok:true,code:'started'}});
  assert.deepEqual(await server.command(gather),failure('busy'));
  const started={...status,phase:'harvest'};
  await page.send({status:started,ack:{id:command.id,ok:true,code:'started',line:'discard'}});
  assert.deepEqual(await pending,success('started'));
  server.chatStatus().stock.wood=99;
  assert.deepEqual(server.chatStatus(),started);
  const pause=server.command({action:'pause'});
  const next=await page.send({ack:{id:command.id,ok:true,code:'started'}});
  await page.send({claim:next.offer});
  await page.send({ack:{id:next.offer,ok:false,code:'arbitrary error text'}});
  assert.deepEqual(await pause,failure('invalid'));
});

test('cancellation, a superseding tab, exit and shutdown release pending work',async t=>{
  const {server,enter,post}=await fixture(t);
  const old=await enter();
  const controller=new AbortController();
  const active=server.command(gather,controller.signal);
  const {offer}=await old.send();
  controller.abort();
  assert.deepEqual(await active,failure('cancelled'));
  assert.ok(!(await old.send({claim:offer})).command);
  assert.deepEqual(await server.command(gather,controller.signal),failure('cancelled'));
  const previous=server.command(gather);
  const page=await enter();
  assert.deepEqual(await previous,failure('inactive'));
  assert.equal((await old.poll()).status,409);
  assert.equal((await old.poll({},{'x-cabin-visit':String(page.visit)})).status,409);
  assert.equal(server.chatStatus(),null);
  const leaving=server.command(gather);
  await page.send();
  assert.equal((await post('leave',undefined, {'x-cabin-visit':String(page.visit)})).status,200);
  assert.deepEqual(await leaving,failure('inactive'));
  assert.equal(server.chatStatus(),null);
  const farewell=await page.poll({claim:offer});
  assert.equal(farewell.status,200);
  assert.deepEqual(await farewell.json(),{ok:true,visit:server.visit});
  assert.equal(server.chatStatus(),null);
  server.setActive(true);
  assert.equal((await page.poll()).status,409);
  const closing=server.command(gather);
  await server.stop();
  assert.deepEqual(await closing,failure('inactive'));
});

test('stale status and expired offers or receipts cannot leak into the next action',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const bridge=new CabinCommands();
  bridge.attach();
  for (const claim of [false,true]) {
    const task=bridge.request(gather);
    const {offer}=bridge.poll({seq:claim?4:1,status});
    assert.ok(offer);
    if (claim) bridge.poll({seq:5,status,claim:offer});
    t.mock.timers.tick(12001);
    assert.equal(bridge.status(),null);
    assert.deepEqual(await task,failure('timeout'));
    assert.deepEqual(bridge.poll({seq:claim?6:2,status,claim:offer,ack:{id:offer,...success('started')}}),{});
  }
});

test('fullscreen uses its own authorization and closes even with an unclaimed command',async t=>{
  let session;
  const {server,enter}=await fixture(t,{fullscreen:()=>session});
  server.setActive(true);
  session={server,visit:server.visit,authToken:randomUUID()};
  const visit={'x-cabin-visit':String(server.visit),'x-cabin-token':session.authToken};
  const page=await enter(visit);
  assert.equal((await page.poll({}, {'x-cabin-token':server.authToken})).status,409);
  const pending=server.command(gather);
  const {offer}=await page.send();
  session.closing=true;
  const result=await page.send({claim:offer});
  assert.ok(result.closing && !result.command);
  assert.equal(server.chatStatus(),null);
  assert.deepEqual(await server.command(gather),failure('inactive'));
  assert.deepEqual(await pending,failure('inactive'));
  server.setActive(false);
});

test('onAttach can dispatch immediately and status updates cannot change saved blueprints',async t=>{
  let task;
  const {server,enter}=await fixture(t,{onAttach:()=>{ task=server.command({action:'enter'}); }});
  const page=await enter();
  await page.send();
  assert.deepEqual(await task,success('ready'));
  const blueprint={op:'saveBlueprint',name:'书柜',blocks:[{type:'glass',layer:'bg',dx:3,dy:2}]};
  const saved=await fetch(new URL('/api/cabin-state',server.openUrl()),{
    method:'POST',headers:{'x-cabin-token':server.authToken,'x-cabin-visit':String(page.visit)},
    body:JSON.stringify(blueprint),
  });
  assert.equal(saved.status,200);
  const before=structuredClone(server.cabin);
  assert.equal(before.blueprints.length,1);
  for (const phase of ['idle','collect','harvest','craft','build','plan','council','play','paused','complete']) {
    await page.send({status:{...status,phase,blueprints:[],layout:null}});
    assert.deepEqual(server.chatStatus(),{...status,phase});
  }
  assert.deepEqual(server.cabin,before);
});

test('Edge: ordinary, stage frame and fullscreen use one live room and preserve edits', {
  skip:!process.env.DUO_UI_LIB && 'Set DUO_UI_LIB to Playwright',
}, async t=>{
  const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try {
    for (const mode of ['cabin','stage-room','cabin-fullscreen']) {
      let session;
      const visitNonce=randomUUID();
      const {server}=await fixture(t,{stageReceipt:()=>visitNonce,fullscreen:()=>session});
      server.cabin.prefs.autoBuild=false;
      const origin=new URL(server.openUrl()).origin;
      const stage=mode==='stage-room';
      const target=origin+'/'+mode;
      let host;
      if (stage) {
        // Edge checks the parent connection before allowing loopback iframes.
        const parent=createServer((req,res)=>{
          res.writeHead(200,{'content-type':'text/html'});
          res.end('<iframe width="1250" height="690" src="'+target+'"></iframe>');
        });
        parent.listen(0,'127.0.0.1');
        await once(parent,'listening');
        t.after(()=>{ parent.closeAllConnections(); parent.close(); });
        host='http://127.0.0.1:'+parent.address().port;
      }
      server.setActive(true,stage ? {source:'duo-stage',origin:host,visitNonce,host:{name:'甲'},guest:{name:'乙'}} : null);
      if (mode==='cabin-fullscreen') session={server,visit:server.visit,authToken:randomUUID()};
      const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
      page.setDefaultTimeout(6000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.name));
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        return url.origin===origin || url.origin===host ? route.continue() : route.abort();
      });
      const ready=server.command({action:'enter'});
      await page.goto(stage ? host+'/host' : target);
      assert.deepEqual(await ready,success('ready'),mode);
      assert.equal(server.chatStatus().duo,true);
      const room=stage ? page.frameLocator('iframe') : page;
      assert.deepEqual(await server.command(gather),success('started'),mode);
      assert.deepEqual(await server.command({action:'pause'}),success('paused'),mode);
      if (mode==='cabin') {
        for (const key of ['b','x']) {
          await page.keyboard.press(key);
          assert.deepEqual(await server.command(gather),failure('busy'));
        }
        await page.keyboard.press('q');
        await enterRoom(page);
        await room.locator('[data-action=plans]').click();
        await room.locator('input[name=blueprint]').fill('测试木屋');
        assert.deepEqual(await server.command(gather),failure('busy'));
        await room.locator('[data-action=save-bp]').click();
        await room.locator('.cabin-saved').first().waitFor();
        assert.equal(server.cabin.blueprints.length,1);
        await page.keyboard.press('Escape');
      }
      const leave=page.waitForResponse(response=>response.url()===origin+'/api/cabin/leave');
      await room.locator('.cabin-return-portal').click();
      assert.equal((await leave).status(),200);
      assert.equal(server.chatStatus(),null);
      if (mode==='cabin') assert.equal(server.cabin.blueprints.length,1);
      await page.close();
      assert.deepEqual(errors,[]);
    }
  } finally { await browser.close(); }
});
