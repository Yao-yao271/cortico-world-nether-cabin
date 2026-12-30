import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createArcade, advanceArcade, arcadeResult, arcadeOutcome} from '../cortico-world-nether-cabin/web/cabin-arcade.js';
import {ARCADE, BERRY_GOAL, BRIDGE_GOAL, VOLLEY_GOAL, isVersus, pickArcade, parlorPrefs, arcadeScore, parlorStatus} from '../cortico-world-nether-cabin/web/cabin-parlor-data.js';
import {bins,ovens,flight,bakeWindow,paintSeparation} from '../cortico-world-nether-cabin/web/cabin-arcade-games.js';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {nextAction, optionsFor, localTalk} from '../cortico-world-nether-cabin/web/cabin-outings.js';
import {cleanStatus} from '../cortico-world-nether-cabin/dist/cabin-chat.js';

function seed(s){
  return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
}
const games=Object.keys(ARCADE);
const play=(g,step=.1)=>{
  for(let t=0;t<=55 && !g.done;t+=step)advanceArcade(g,step);
  assert.ok(g.done);
  const result=arcadeResult(g);
  assert.deepEqual(arcadeScore(result),result);
  advanceArcade(g,1);
  assert.deepEqual(arcadeResult(g),result);
  return result;
};
test('two local seats complete varied, bounded rounds at both foreground and background tick rates',()=>{
  for(const game of games){
    const outcomes=new Set();
    for(let i=1;i<=56;i++){
      const r=play(createArcade(game,seed(57683*i)),.08);
      outcomes.add(arcadeOutcome(r));
      if(i<4)assert.deepEqual(r,play(createArcade(game,seed(57683*i)),1/60));
    }
    for(const key of isVersus(game)?['host','guest']:['team','retry'])assert.ok(outcomes.has(key),game+' '+key);
  }
  assert.throws(()=>createArcade('constructor'),RangeError);
});
test('a volley has a real serve, head contact, a net rebound and a final ground point',()=>{
  const g=createArcade('volley',seed(42));
  advanceArcade(g,Number.NaN);
  advanceArcade(g,-100);
  assert.equal(g.elapsed,0);
  advanceArcade(g,1000);
  assert.ok(g.elapsed<=.21 && g.time===0);
  g.delay=0;
  const b=g.ball, manual=[{},{}];
  Object.assign(b,{rest:0,x:g.players[0].x,y:222,vx:4,vy:120});
  advanceArcade(g,.01,manual);
  assert.ok(b.hits===1 && b.vx>0 && b.vy<0);
  Object.assign(b,{x:342,y:241,vx:220,vy:7});
  advanceArcade(g,.02,manual);
  assert.ok(b.vx<0);
  g.score[0]=VOLLEY_GOAL-1;
  Object.assign(b,{x:449,y:286,vx:0,vy:155});
  advanceArcade(g,.02,manual);
  assert.ok(g.done);
  assert.equal(arcadeOutcome(arcadeResult(g)),'host');
});
test('a jump must be rearmed on release and does not steal the other seat',()=>{
  const g=createArcade('bridge',seed(94));
  g.delay=0;
  for(let i=0;i<10;i++){
    advanceArcade(g,.1,[{right:true,action:true}]);
    if(i===2)assert.ok(g.players[0].jumped);
  }
  assert.equal(g.players[0].jumped,false);
  assert.ok(g.players[0].x>260);
  assert.equal(g.players[1].x,244);
  advanceArcade(g,.02,[{}]);
  advanceArcade(g,.02,[{action:true}]);
  assert.ok(g.players[0].jumped);
});
test('a missed light cannot be paired with the next wave, even with enough individual points',()=>{
  const g=createArcade('bridge',seed(505));
  g.delay=0;
  for(let i=0;i<7;i++){
    g.objects.forEach((o,j)=>{
      const p=g.players[j];
      Object.assign(o,{x:p.x-(j===i%2?48:0),y:p.y-34});
    });
    advanceArcade(g,.012,[{},{}]);
  }
  assert.equal(g.done,true);
  assert.deepEqual(g.score,[3,4]);
  assert.equal(g.pairs,0);
  assert.equal(arcadeOutcome(arcadeResult(g)),'retry');
  assert.equal(arcadeOutcome({kind:'bridge',pairs:BRIDGE_GOAL}),'team');
});
test('baskets score only once, dodge by moving, and cannot spend negative points or spam a dash',()=>{
  const g=createArcade('berries',seed(91));
  g.delay=0;g.nextDrop=10;
  const fruit=(type,owner=0,dx=0)=>({type,owner,x:g.players[owner].x+dx,y:219,speed:200});
  g.objects.push(fruit('thorn'),fruit('berry'),fruit('gold',1),fruit('thorn',1,87));
  advanceArcade(g,.15,[{action:true,right:true},{}]);
  assert.deepEqual(g.score,[1,2]);
  assert.equal(g.objects.length,1);
  const p=g.players[0];
  assert.ok(p.dash>0 && p.vx>0 && p.y===p.ground);
  g.objects.push(fruit('thorn',1));
  advanceArcade(g,.15,[{},{}]);
  advanceArcade(g,.03,[{action:true},{}]);
  assert.equal(p.dash,0);
  assert.deepEqual(g.score,[1,1]);
  assert.equal(arcadeOutcome({kind:'berries',host:5,guest:BERRY_GOAL-5}),'team');
});
test('only feasible pairs can propose a game, travel and play without scripted follow-ups',()=>{
  const s=newTrail(),env={parlor:true,home:'cabin'},seats=['host','guest'];
  for(const id of games){
    assert.ok(optionsFor(s,seats,env).includes(id));
    assert.ok(!optionsFor(s,['host'],env).includes(id));
    assert.ok(!optionsFor(s,seats,{...env,parlor:false}).includes(id));
    const talk=localTalk(s,seats,[id],env,true,seed(33));
    assert.equal(talk.activity,id);
    assert.equal(talk.lines.length,2);
    assert.ok(talk.lines.every(l=>l.line.length>1));
    assert.deepEqual(nextAction(id,s,seats,env),{kind:'door',target:'cabin'});
    assert.deepEqual(nextAction(id,{...s,scene:'home'},seats,env),{kind:'play',game:id});
    assert.deepEqual(nextAction(id,s,['host'],env),{kind:'done'});
  }
});
test('more cartridges change which game is proposed without displacing work outside',()=>{
  const s=newTrail(),seats=['host','guest'];
  function picks(ids,env){
    const results=[];
    for(let i=0;i<200;i++){
      const talk=localTalk(s,seats,['mine',...ids,'farm'],env,true,()=>(i+.5)/200);
      results.push(games.includes(talk.activity)?'game':talk.activity);
    }
    return results;
  }
  const dry=picks(games,{});
  assert.deepEqual(dry,picks(['volley'],{}));
  const count=list=>list.filter(k=>k==='game').length;
  assert.ok(count(picks(games,{rain:true}))>count(dry));
  s.outings={visits:['fishing'],recent:['fishing']};
  assert.ok(count(picks(games,{}))<count(dry));
});
test('old board scores survive. Invalid scores, private fields and solo live reports cannot cross the chat relay',()=>{
  const old={host:1,guest:0,draw:0,auto:false,last:{kind:'four',first:'host',winner:'host',ply:7}};
  assert.deepEqual(parlorPrefs(old),old);
  const last={kind:'bridge',host:6,guest:6,pairs:5};
  const value={...old,arcade:{rounds:3,last:{...last,names:['private'],url:'private'},taps:'private'}};
  assert.deepEqual(parlorPrefs(value),{...old,arcade:{rounds:3,last}});
  for(const invalid of [{...last,pairs:4},{...last,host:8},{...last,guest:-1},{...last,host:5.5},
    {kind:'volley',host:3,guest:3},{kind:'berries',host:999,guest:4},{kind:'__proto__',host:0,guest:0}]) {
    assert.equal(arcadeScore(invalid),null);
    assert.equal(parlorStatus({...invalid,phase:'play'}),null);
  }
  const activity={...last,phase:'play'};
  const status={phase:'play',placed:0,total:0,room:'inside',duo:true,live:true,parlor:value,
    activity:{...activity,keys:'private'},stock:{wood:0,stone:2,axe:false,pick:false,paused:true,complete:false}};
  assert.deepEqual(cleanStatus(status).activity,activity);
  assert.doesNotMatch(JSON.stringify(cleanStatus(status)),/private/);
  assert.equal(cleanStatus({...status,duo:false}).activity,undefined);
});

function manualGame(kind) {
  const g=createArcade(kind,seed(9103));
  g.delay=0;
  for(const p of g.players)p.cool=0;
  const step=(seconds,a={},b={})=>{
    while(seconds>0){
      const delta=Math.min(.125,seconds);
      advanceArcade(g,delta,[a,b]);
      seconds-=delta;
    }
  };
  return {g,step};
}
test('both snow throws can cancel in midair and a launched arc keeps the original wind',()=>{
  const {g,step}=manualGame('snowball');
  g.wind=0;
  const press={action:true};
  step(.39,press,press);
  assert.equal(g.objects.length,0);
  assert.ok(g.players.every(p=>p.charge && p.power>.38));
  step(.02);
  assert.equal(g.objects.length,2);
  const shot=g.objects[0];
  assert.ok(shot.power>.39 && shot.power<.46);
  g.wind=90;
  step(.21);
  assert.equal(shot.wind,0);
  assert.ok(shot.x>220 && shot.y<194);
  step(.4);
  assert.equal(g.objects.length,0);
  assert.ok(g.effects.some(f=>f.text==='✦'));
  assert.deepEqual(g.score,[0,0]);
  step(.9);step(.02,press);step(.04);
  assert.equal(g.objects[0].power,.47);
  assert.equal(g.objects[0].wind,90);
});
test('fishing scores only on return, respects a manual reel and tangles on jellyfish',()=>{
  for(const type of ['gold','fish','jelly','withdraw']){
    const {g,step}=manualGame('fishing');
    const [p]=g.players,h=p.hook;
    for(const f of g.objects){f.x=460;f.vx=0;}
    const target=g.objects.find(f=>f.type===(type==='withdraw'?'fish':type));
    Object.assign(target,{x:h.x,y:201,base:201,phase:0});
    step(.08,{action:true});
    assert.equal(h.dir,1);
    if(type==='withdraw'){
      step(.03);step(.03,{action:true});
      assert.equal(h.dir,-1);
      assert.equal(h.catch,null);
    }else{
      step(.38);
      assert.equal(h.dir,-1);
      assert.equal(g.score[0],0);
      if(type==='jelly')assert.equal(h.tangled,true);
      else {assert.equal(h.catch,target);assert.equal(target.hooked,true);}
    }
    step(.4);
    assert.equal(h.dir,0);
    assert.equal(h.catch,null);
    assert.equal(g.score[0],type==='gold'?3:type==='fish'?1:0);
    if(type==='jelly')assert.ok(p.cool>1);
    if(g.score[0])assert.notEqual(target,g.objects[target.n]);
    assert.equal(g.objects.length,12);
  }
});
test('a dessert needs the right ingredient, a real catch and a press in the oven window',()=>{
  for(const condition of ['ok','no catch','early','late','wrong bin','moved away']){
    const {g,step}=manualGame('bakery');
    const o=g.order,[a,b]=g.players;
    const press={action:true};
    a.x=bins[o.item];
    b.x=ovens[o.oven];
    if(condition==='wrong bin'){
      a.x=bins[(o.item+1)%3];
      step(.02,press);
      assert.equal(o.phase,'prep');
      step(2.91);
      assert.equal(o.phase,'miss');
      assert.deepEqual(g.score,[0,0]);
      continue;
    }
    if(condition==='no catch')b.x=ovens[(o.oven+1)%3];
    step(.02,press);
    assert.equal(o.phase,'toss');
    step(flight+.02);
    if(condition==='no catch'){
      assert.equal(o.phase,'miss');
      assert.deepEqual(g.score,[0,0]);
      continue;
    }
    assert.equal(o.phase,'bake');
    assert.deepEqual(g.score,[1,0]);
    step(condition==='early'?.21:condition==='late'?bakeWindow[1]+.08:bakeWindow[0]+.05);
    if(condition==='moved away')b.x=ovens[(o.oven+1)%3];
    step(.04,{},press);
    assert.equal(o.phase,condition==='ok'?'serve':'miss');
    assert.deepEqual(g.score,[1,Number(condition==='ok')]);
    step(.9);
    assert.equal(g.order.number,2);
    assert.notEqual(g.order.item,o.item);
    assert.notEqual(g.order.oven,o.oven);
  }
});
test('tile ownership follows bodies, switches only on landing and resolves simultaneous star claims fairly',()=>{
  const {g,step}=manualGame('paint');
  g.star=1;
  step(.03);
  assert.deepEqual(g.tiles.slice(0,3),[0,0,0]);
  assert.deepEqual(g.score,[3,1]);
  assert.equal(g.star,-1);
  step(.12,{action:true});
  assert.ok(g.players[0].jumped);
  assert.equal(g.tiles[14],-1);
  step(.38);
  assert.equal(g.tiles[14],0);
  assert.deepEqual(g.score,[4,1]);
  const [a,b]=g.players;
  b.x=a.x;g.star=1;
  step(.3);
  assert.equal(g.tiles[14],1); // The second arrival steals the lower tile.
  assert.deepEqual(g.score,[3,2]);
  step(.03,{action:true},{action:true});
  step(.47);
  assert.deepEqual(g.tiles.slice(0,3),[-1,-1,-1]);
  assert.deepEqual(g.score,[0,2]);
  assert.equal(g.star,-1);
});
test('a lane change beside a stationary player never snaps their sprite sideways',()=>{
  const {g,step}=manualGame('paint'),[a,b]=g.players;
  b.x=a.x;
  const position=()=>a.x-paintSeparation(a,b);
  assert.equal(position(),a.x);
  for(let tick=0;tick<108;tick++){
    const x=position();
    step(1/60,{}, {action:tick===0 || tick===57});
    assert.ok(Math.abs(position()-x)<3);
    assert.equal(a.x,100);
    if(tick===40)assert.equal(position(),79);
  }
  assert.equal(position(),a.x);
});
test('shuffle spans the other six cartridges, previous saves load and impossible totals are rejected',()=>{
  const prefs={auto:false,host:0,guest:0,draw:0};
  for(const kind of games){
    const choices=games.filter(id=>id!==kind);
    assert.deepEqual(choices.map((_,i)=>pickArcade(kind,()=>(i+.5)/choices.length)),choices);
    const save={...prefs,arcade:{rounds:7,last:play(createArcade(kind,seed(1287)))}};
    assert.deepEqual(parlorPrefs(save),save);
  }
  for(const last of [{kind:'paint',host:17,guest:10},{kind:'bakery',host:3,guest:4},
    {kind:'bakery',host:9,guest:3},{kind:'snowball',host:4,guest:4},{kind:'fishing',host:-1,guest:10},
    {kind:'shuffle',host:1,guest:1}])assert.equal(parlorPrefs({...prefs,arcade:{rounds:7,last}}),null);
});
