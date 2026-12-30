import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {editCabin,readCabin} from '../cortico-world-nether-cabin/dist/cabin-state.js';
import {cleanCommand,cleanStatus} from '../cortico-world-nether-cabin/dist/cabin-chat.js';
import {createParlor} from '../cortico-world-nether-cabin/web/cabin-parlor.js';
import {CabinBlockField} from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import {parlorArt} from '../cortico-world-nether-cabin/web/cabin-parlor-art.js';

const result={auto:false,host:0,guest:1,draw:0,last:{kind:'gomoku',first:'guest',winner:'guest',ply:17}};
test('game data stays typed across old saves, future fields, invalid scores and chat reports',t=>{
  const root=mkdtempSync(join(tmpdir(),'cabin-board-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const file=join(root,'nether-cabin.json');
  const layout={cols:21,blocks:[{type:'oak',col:4,row:0,layer:'fg'}]};
  const old=editCabin(readCabin(null),{op:'saveLayout',prefs:{momentMarks:['book']},layout}).next;
  const patch=parlor=>editCabin(old,{op:'updatePrefs',prefs:{parlor}});
  const extra={...result,extra:'private',last:{...result.last,name:'private',cells:[1,2]}};
  const {data,next}=patch(extra);
  assert.deepEqual(next.prefs.parlor,result);
  assert.doesNotMatch(data,/private|cells/);
  writeFileSync(file,data);
  assert.deepEqual(readCabin(file),next);
  for (const bad of [{auto:'yes'},{host:-1},{guest:0},{draw:1.5},{last:{...result.last,ply:10}},
    {last:{...result.last,winner:'__proto__'}},{last:{...result.last,kind:'tv'}}]) {
    assert.throws(()=>patch({...result,...bad}));
  }
  next.prefs.parlor.last.kind='future-game';
  writeFileSync(file,JSON.stringify(next));
  assert.deepEqual(readCabin(file),old);
  const activity={phase:'play',first:'host',kind:'four',ply:8};
  const status={phase:'play',placed:0,total:0,room:'inside',duo:true,live:true,parlor:extra,
    activity:{...activity,extra:'private'},stock:{wood:0,stone:2,axe:false,pick:false,paused:true,complete:false}};
  const report=cleanStatus(status);
  assert.deepEqual(report.activity,activity);
  assert.deepEqual(report.parlor,result);
  assert.doesNotMatch(JSON.stringify(report),/private/);
  assert.equal(cleanStatus({...status,duo:false}).activity,undefined);
  assert.equal(cleanStatus({...status,activity:{...activity,ply:43}}).activity,undefined);
});

test('the published game choices, prompt, art and both chat endpoints use the same vocabulary',()=>{
  const read=file=>readFileSync(new URL('../cortico-world-nether-cabin/'+file,import.meta.url),'utf8');
  const manifest=JSON.parse(read('describe.json'));
  assert.equal(manifest.prompts[0].content,read('ENV_PROMPT.md').replaceAll('\r\n','\n'));
  const games=manifest.tools.find(x=>x.name==='nether_cabin_play').parameters.properties.game.enum;
  assert.deepEqual(games,['ball','read','nap','gomoku','four','tv','record']);
  for (const game of games) assert.deepEqual(cleanCommand({action:'play',game}),{action:'play',game});
  for (const game of ['arcade','music','cinema','constructor','__proto__','raw',{}]) {
    assert.equal(cleanCommand({action:'play',game}),null);
  }
  for (const kind of games.slice(3)) {
    assert.equal(cleanCommand({action:'play',game:kind,url:'private'}),null);
    for (const variant of [0,1,2]) {
      const art=parlorArt(kind,null,variant);
      assert.match(art,/^<svg .*viewBox="0 0 120 100".*<\/svg>$/s);
      assert.doesNotMatch(art,/href|<script|<image|foreignObject|onload/i);
    }
  }
  assert.equal(parlorArt('constructor'),'');
});

function fixture() {
  const field=new CabinBlockField(), timers=new Map(),calls=[],pos={host:260,guest:550};
  let time=0,serial=0;
  const point=r=>({x:pos[r],y:field.tierTopY(-1)});
  const ctx={
    field:()=>field,roles:()=>['host','guest'],point,canReach:()=>true,free(){},end(){},save(){},notice(){},
    blocked:()=>false,enabled:()=>true,idle:()=>true,now:()=>time,
    later(fn,ms) {timers.set(++serial,{at:time+ms,fn});return serial;},
    cancel:id=>timers.delete(id),
    move(role,col,row,opts){pos[role]=field.colToX(col);opts.onArrive();},
    view:()=>({invite(){},sit(){},sway(){},change(){},finish(){},dispose(){},connection(){},move(){}}),
    pocketAdapter:{enabled:true,open({signal,activity}) {
      calls.push(activity);
      return {signal,release:reason=>calls.push(reason)};
    }},
  };
  async function advance(ms) {
    const end=time+ms;
    for (;;) {
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if (!next || next[1].at>end) break;
      const [id,{at,fn}]=next;
      timers.delete(id);
      time=at;
      fn();
      await Promise.resolve();
    }
    time=end;
  }
  return {field,timers,calls,ctx,advance,room:createParlor(ctx)};
}

test('a phone receives only manual media visits after seating, with bounded cleanup',async()=>{
  const {room,advance,calls,timers}=fixture();
  for (const origin of ['chat','auto']) {
    assert.equal(room.start('tv',origin),'started');
    await advance(30000);
    assert.equal(room.busy,false);
  }
  assert.equal(room.start('four'),'started');
  await advance(3000);
  room.stop();
  assert.deepEqual(calls,[]);
  assert.equal(room.start('tv'),'started');
  await advance(600);
  assert.deepEqual(calls,[]);
  await advance(2000);
  assert.deepEqual(calls,['cinema']);
  room.stop('leave');
  assert.deepEqual(calls,['cinema','leave']);
  assert.equal(room.start('record'),'started');
  await advance(32000);
  assert.deepEqual(calls,['cinema','leave','music','finish']);
  assert.equal(room.busy,false);
  assert.equal(timers.size,0);
});

test('the furniture needs stable floor, free space and reachable seats, without displacing blocks',()=>{
  const {field,ctx,room,timers}=fixture();
  ctx.canReach=role=>role==='host';
  assert.equal(room.start('gomoku'),'no_table');
  ctx.canReach=()=>true;
  for (let col=0;col<field.cols;col+=3) field.add({type:'oak',col,row:0,layer:'fg'});
  const before=field.exportState();
  assert.equal(room.start('record'),'no_table');
  assert.equal(room.start('four'),'no_table');
  assert.deepEqual(field.exportState(),before);
  assert.equal(timers.size,0);
});
