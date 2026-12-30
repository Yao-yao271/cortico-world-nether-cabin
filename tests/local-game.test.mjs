import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalGame} from '../scripts/play-local.mjs';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {readCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'windbell-local-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'config.json'),'{invalid parent config');
  return join(root,'风铃 平原');
}

function beforeRidge() {
  const seat=berry=>({hp:17,food:9,effort:3,bag:{berry,wheat:1,pie:2,wood:5,stone:7}});
  return {
    version:1,prefs:{autoBuild:false,trail:{
      scene:'cabin',regrow:{wood:9,stone:2,berry:6,wheat:0},host:seat(3),guest:seat(6),
    }},
    layout:{cols:15,blocks:[{col:3,row:0,type:'bed',layer:'fg'}]},
    plain:{cols:32,blocks:[{col:21,row:0,type:'log',layer:'fg'}]},
    blueprints:[],
  };
}

test('independent game has one writer, ignores parent host config and persists across sessions',async t=>{
  const directory=fixture(t);
  const original=await startLocalGame({directory,launch:false});
  try {
    const server=original.world.server;
    assert.equal(server.dataDir,null);
    assert.equal(server.cabinFile,join(directory,'windbell.json'));
    assert.equal(original.world.link.mode,'standalone');
    assert.equal(original.world.council.mode,'off');
    await assert.rejects(startLocalGame({directory,launch:false}),{code:'EADDRINUSE'});
    const trail=newTrail();
    trail.scene='cabin';trail.guest.bag.stone=6;
    const response=await fetch(new URL('/api/cabin-state',server.openUrl()),{
      method:'POST',headers:{'x-cabin-token':server.authToken,'content-type':'application/json'},
      body:JSON.stringify({op:'saveLayout',prefs:{trail},layout:{cols:24,blocks:[]},plain:{cols:26,blocks:[]}}),
    });
    assert.equal(response.status,200);
    assert.ok(existsSync(server.cabinFile));
  } finally { await original.close(); }
  const next=await startLocalGame({directory,launch:false});
  try {
    assert.equal(next.world.server.cabin.prefs.trail.guest.bag.stone,6);
    assert.equal(next.world.server.cabin.prefs.trail.scene,'cabin');
    assert.equal(existsSync(join(directory,'windbell.before-ridge.json')),false);
  } finally { await next.close(); }
});

test('broken local game file is retained on disk and releases the lock on failed startup',async t=>{
  const directory=fixture(t);
  const first=await startLocalGame({directory,launch:false});
  const file=first.world.server.cabinFile;
  first.world.server.writeFileAtomic(file,'{broken');
  await first.close();
  for (let i=0;i<2;i++) await assert.rejects(startLocalGame({directory,launch:false}),{code:'INVALID_SAVE'});
  assert.equal(readFileSync(file,'utf8'),'{broken');
});

test('local game starts only the requested app window, with one isolated visit',async t=>{
  const directory=fixture(t);
  for(const fullscreen of [false,true]){
    const calls=[];
    const launch=async url=>{
      calls.push(new URL(url).pathname);
      const child=new EventEmitter();
      child.kill=()=>{child.killed=true;child.emit('exit');};
      return child;
    };
    const game=await startLocalGame({directory,fullscreen,launchWindow:launch,launchFullscreen:launch});
    try {
      const {world,child}=game;
      assert.equal(world.active,true);
      assert.deepEqual(calls,[fullscreen?'/cabin-fullscreen':'/cabin']);
      assert.equal((fullscreen?world.fullscreen.session:world.appWindow).child,child);
      assert.equal(world.server.dataDir,null);
      assert.equal(world.desktop.owns,false);
      child.kill();
      world.leave();
    } finally { await game.close(); }
  }
});

test('an old save is copied under lock before launch and migrated only on the first real save',async t=>{
  const directory=fixture(t),file=join(directory,'windbell.json');
  const backup=join(directory,'windbell.before-ridge.json');
  const old=beforeRidge(),bytes=JSON.stringify(old,null,2)+'\n';
  const writer=await startLocalGame({directory,launch:false});
  try {
    writer.world.server.writeFileAtomic(file,bytes);
    await assert.rejects(startLocalGame({directory,launch:false}),{code:'EADDRINUSE'});
    assert.equal(existsSync(backup),false,'a blocked second process must not run migration');
  } finally { await writer.close(); }
  assert.equal(readCabin(file).prefs.trail.guest.bag.berry,6);
  assert.equal(existsSync(backup),false,'a normal extension read has no backup side effect');

  let checked=false;
  const game=await startLocalGame({directory,launchWindow:async()=>{
    assert.equal(readFileSync(backup,'utf8'),bytes);
    assert.equal(readFileSync(file,'utf8'),bytes);
    checked=true;
    const child=new EventEmitter();
    child.kill=()=>{child.killed=true;child.emit('exit');};
    return child;
  }});
  try {
    assert.ok(checked);
    const {server}=game.world;
    const {layout,plain,prefs}=server.cabin;
    assert.equal(layout.blocks[0].type,'bed');
    assert.equal(plain.blocks[0].col,21);
    assert.deepEqual(prefs.trail.guest.bag,{...newTrail().guest.bag,...old.prefs.trail.guest.bag});
    assert.deepEqual(prefs.trail.regrow,old.prefs.trail.regrow);
    assert.deepEqual(prefs.trail.mine,newTrail().mine);
    assert.deepEqual(prefs.trail.farm,newTrail().farm);
    assert.equal(prefs.trail.scene,'cabin');
    const response=await fetch(new URL('/api/cabin-state',server.openUrl()),{
      method:'POST',headers:{'x-cabin-token':server.authToken,'content-type':'application/json'},
      body:JSON.stringify({op:'saveLayout',layout,plain,prefs}),
    });
    assert.equal(response.status,200);
    assert.deepEqual(JSON.parse(readFileSync(file,'utf8')).prefs.trail,prefs.trail);
    assert.equal(readFileSync(backup,'utf8'),bytes);
  } finally {game.child.kill();game.world.leave();await game.close();}
  old.prefs.trail.host.bag.berry=1;
  writeFileSync(file,JSON.stringify(old));
  const replay=await startLocalGame({directory,launch:false});
  try {
    assert.equal(replay.world.server.cabin.prefs.trail.host.bag.berry,1);
    assert.equal(readFileSync(backup,'utf8'),bytes,'never replace the first backup');
  } finally {await replay.close();}
});

test('an unavailable backup destination prevents writes and releases the writer lock',async t=>{
  const directory=fixture(t),file=join(directory,'windbell.json');
  mkdirSync(join(directory,'windbell.before-ridge.json'),{recursive:true});
  const original=JSON.stringify(beforeRidge());
  writeFileSync(file,original);
  for(let i=0;i<2;i++)await assert.rejects(startLocalGame({directory,launch:false}),{code:'BACKUP_FAILED'});
  assert.equal(readFileSync(file,'utf8'),original);
});

test('a damaged local save never falls through to automatic first-visit defaults',async t=>{
  const directory=fixture(t),file=join(directory,'windbell.json');
  mkdirSync(directory);
  const legacy=beforeRidge(),modern={...beforeRidge(),prefs:{trail:newTrail()}};
  for(const [source,corrupt] of [
    [legacy,s=>{s.prefs.trail.host.hp=0;}],
    [legacy,s=>{delete s.prefs.trail;}],
    [legacy,s=>{s.prefs.trail.scene='mine';}],
    [legacy,s=>{s.plain.blocks[0].type='missing';}],
    [legacy,s=>{s.layout.blocks.push({...s.layout.blocks[0],col:4});}],
    [legacy,s=>{s.blueprints=[{}];}],
    [modern,s=>{delete s.prefs.trail.mine;}],
    [modern,s=>{delete s.prefs.trail.farm;}],
    [modern,s=>{delete s.prefs.trail.guest.bag.copper;}],
    [modern,s=>{s.prefs.trail.farm.plots[0].age=99;}],
    [modern,s=>{s.prefs.trail.mine.depth=2;}],
    [modern,s=>{s.prefs.trail.scene='elsewhere';}],
    [modern,s=>{s.prefs.trail.scene='home';s.prefs.trail.residence='plot-3';}],
    [modern,s=>{s.rooms=[];}],
    [modern,s=>{s.rooms={'plot-01':s.layout};}],
    [modern,s=>{s.rooms={'plot-2':{blocks:[null]}};}],
    [modern,s=>{s.prefs.trail.lights=['plot-3'];}],
    [modern,s=>{s.rooms=Object.fromEntries(Array.from({length:7},(_,i)=>['plot-'+i,s.layout]));}],
  ]){
    const data=structuredClone(source);
    corrupt(data);
    const original=JSON.stringify(data);
    writeFileSync(file,original);
    await assert.rejects(startLocalGame({directory,launch:false}),{code:'INVALID_SAVE'},String(corrupt));
    assert.equal(readFileSync(file,'utf8'),original);
    assert.equal(existsSync(join(directory,'windbell.before-ridge.json')),false);
  }
});
