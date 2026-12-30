import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { CabinChatPeer } from '../cortico-world-nether-cabin/dist/cabin-chat-peer.js';
import { originFor, SELF } from '../cortico-world-nether-cabin/dist/cabin-link.js';

const summary={room:'inside',mode:'linked',duo:true,phase:'idle',placed:0,total:0,
  stock:{wood:4,stone:7,axe:false,pick:false,paused:false,complete:false}};

// Only the cabin POST panel exists on these two disposable consoles. No model,
// native pets, persistent storage or actual deployment is involved.
async function consoleFor(t,role) {
  const cfg={councilRole:role,displayName:'private-name',guestName:'private-guest'};
  const world={
    opts:{cfg}, running:true, desktop:{pair:{}},
    council:{get role(){return cfg.councilRole;}},
    async runCabinChat(command) {
      assert.equal(role,'host');
      if (command.action==='status') return {ok:true,code:'status',status:summary};
      return {ok:true,code:'started'};
    },
  };
  const peer=new CabinChatPeer(world);
  const side={cfg,world,peer,wire:[],calls:[]};
  const run=world.runCabinChat;
  world.runCabinChat=(cmd,signal)=>{side.calls.push(cmd);return run(cmd,signal);};
  const prefix='/api/webui/providers/world:'+SELF;
  const server=http.createServer(async(req,res)=>{
    if (!req.url.startsWith(prefix) || req.method!=='POST') return res.writeHead(404).end();
    const method=req.url.slice(prefix.length);
    let body='';
    for await (const chunk of req) body+=chunk;
    const [arg]=JSON.parse(body).args;
    const entry={method,arg};
    side.wire.push(entry);
    if (side.hang===method) return;
    if (side.coldStart && method==='chatReady') await delay(600);
    const reply=await peer.panel(method,arg);
    entry.result=side.respond?.(method,reply) ?? reply;
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify({ok:true,result:entry.result}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  cfg.consolePort=server.address().port;
  t.after(()=>{peer.stop();server.closeAllConnections();server.close();});
  return side;
}

async function pair(t) {
  const host=await consoleFor(t,'host'), guest=await consoleFor(t,'guest');
  host.cfg.guestConsolePort=guest.cfg.consolePort;
  guest.cfg.guestConsolePort=host.cfg.consolePort;
  return {host,guest};
}

test('guest sees host stock and sends one action through a single-use callback without a model',async t=>{
  const {host,guest}=await pair(t);
  assert.ok(guest.peer.isGuest && !host.peer.isGuest);
  const info=await guest.peer.request({action:'status'});
  assert.equal(info.code,'status');
  assert.equal(info.status.room,'inside');
  assert.equal(info.status.stock.stone,7);
  const task={action:'gather',material:'wood',count:2};
  assert.equal((await guest.peer.request(task)).code,'started');
  const envelope=host.wire.filter(item=>item.method==='chatRun').at(-1);
  const claim=guest.wire.filter(item=>item.method==='chatClaim').at(-1);
  assert.ok(!('command' in envelope.arg));
  assert.equal((await guest.peer.panel('chatClaim',claim.arg)).ok,false);
  assert.equal((await host.peer.panel('chatRun',envelope.arg)).ok,false);
  assert.deepEqual(host.calls,[{action:'status'},task]);
  assert.deepEqual(guest.calls,[]);
  assert.doesNotMatch(JSON.stringify([...host.wire,...guest.wire]),/private-|https?:|127\.0\.0\.1/);
});

test('invalid, unpaired, wrong-role and misdirected requests never run or bounce',async t=>{
  const {host,guest}=await pair(t);
  const command={action:'enter'};
  assert.equal((await guest.peer.request({action:'private-line'})).code,'invalid');
  assert.equal((await guest.peer.request({action:'pause',dialogue:'private-line'})).code,'invalid');
  assert.equal((await host.peer.request(command)).ok,false);
  assert.equal(guest.wire.length+host.wire.length,0);
  host.cfg.councilRole='off';
  assert.equal((await guest.peer.request(command)).ok,false);
  host.cfg.councilRole='guest';
  assert.equal((await guest.peer.request(command)).ok,false);
  host.cfg.councilRole='host';
  const other=await consoleFor(t,'guest');
  host.cfg.guestConsolePort=other.cfg.consolePort;
  assert.equal((await guest.peer.request(command)).ok,false);
  guest.cfg.consolePort=other.cfg.consolePort;
  other.cfg.guestConsolePort=host.cfg.consolePort;
  assert.equal((await guest.peer.request(command)).ok,false);
  guest.cfg.consolePort=guest.cfg.guestConsolePort;
  assert.equal((await guest.peer.request(command)).ok,false);
  other.world.desktop.pair.loan={owner:originFor(guest.cfg.consolePort)};
  other.cfg.councilRole='off';
  assert.equal(other.peer.isGuest,false);
  assert.equal((await other.peer.request(command)).ok,false);
  assert.deepEqual([...host.calls,...guest.calls,...other.calls],[]);
});

test('old receipts and untrusted command or result fields do not cross the boundary',async t=>{
  const {host,guest}=await pair(t);
  const request=()=>guest.peer.request({action:'status'});
  assert.ok((await request()).ok);
  const previous=host.wire.find(item=>item.method==='chatRun').result;
  const oldClaim=guest.wire.find(item=>item.method==='chatClaim').result;
  guest.respond=(method,reply)=>method==='chatClaim'?oldClaim:reply;
  assert.equal((await request()).ok,false);
  assert.equal(host.calls.length,1);
  guest.respond=null;
  host.respond=(method,reply)=>method==='chatRun'?previous:reply;
  assert.equal((await request()).ok,false);
  host.respond=null;
  guest.respond=(method,reply)=>method==='chatClaim'?{...reply,command:{action:'private-line'}}:reply;
  assert.equal((await request()).ok,false);
  assert.equal(host.calls.length,2);
  guest.respond=null;
  host.world.runCabinChat=async()=>({ok:true,code:'status',name:'private-name',
    status:{...summary,dialogue:'private-line',path:'private-path',token:'private-token'}});
  const received=await request();
  assert.ok(received.ok);
  assert.doesNotMatch(JSON.stringify(received),/private-/);
  assert.doesNotMatch(JSON.stringify(host.wire),/private-/);
});

test('cancellation reaches the host, allowing a parallel status but no duplicate action',{timeout:5000},async t=>{
  const {host,guest}=await pair(t);
  const start=Promise.withResolvers();
  const run=host.world.runCabinChat;
  host.world.runCabinChat=(command,signal)=>{
    if (command.action==='status') return run(command,signal);
    start.resolve(signal);
    return new Promise(()=>{});
  };
  const controller=new AbortController();
  const waiting=guest.peer.request({action:'enter'},controller.signal);
  const signal=await start.promise;
  const ticket=host.wire.find(item=>item.method==='chatRun').arg;
  const claim=guest.wire.find(item=>item.method==='chatClaim').arg;
  assert.equal((await host.peer.panel('chatRun',ticket)).code,'busy');
  assert.equal((await guest.peer.panel('chatClaim',claim)).ok,false);
  assert.equal((await host.peer.panel('chatCancel',{...ticket,guest:ticket.id})).ok,false);
  assert.equal(signal.aborted,false);
  assert.equal((await guest.peer.request({action:'pause'})).code,'busy');
  assert.ok((await guest.peer.request({action:'status'})).ok);
  const aborted=once(signal,'abort',{signal:AbortSignal.timeout(2000)});
  controller.abort();
  assert.equal((await waiting).code,'cancelled');
  await aborted;
  assert.ok(signal.aborted);
  assert.equal((await guest.peer.request({action:'enter'},controller.signal)).code,'cancelled');
});

test('two consoles starting together can take 600 ms before the first status comes back',async t=>{
  const {host,guest}=await pair(t);
  host.coldStart=guest.coldStart=true;
  assert.equal((await guest.peer.request({action:'status'})).code,'status');
  assert.equal(host.calls.length,1);
});

test('summary timeout and shutdown do not leave a pending guest operation',async t=>{
  const {host,guest}=await pair(t);
  host.hang='chatReady';
  const started=Date.now();
  assert.equal((await guest.peer.request({action:'status'})).code,'timeout');
  assert.ok(Date.now()-started<1600);
  const pending=guest.peer.request({action:'enter'});
  guest.peer.stop();
  assert.equal((await pending).code,'cancelled');
  assert.deepEqual(host.calls,[]);
});
