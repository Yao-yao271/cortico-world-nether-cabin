import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {startPreviewCouncil} from '../scripts/preview-council.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';
import {chatVars} from '../cortico-world-nether-cabin/dist/cabin-chat.js';
import {CabinBlockField} from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import {houseSteps} from '../cortico-world-nether-cabin/web/cabin-homestead-plan.js';
import {OUTINGS} from '../cortico-world-nether-cabin/web/cabin-outings.js';
import {ARCADE} from '../cortico-world-nether-cabin/web/cabin-parlor-data.js';

const {chromium}=createRequire(import.meta.url)(process.env.DUO_UI_LIB || 'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const checks=new URL('../checks/',import.meta.url);
mkdirSync(checks,{recursive:true});
const errors=[];
async function visit(tag,verify,{respond,seed=newTrail(),build=false,width=1280,roll,auto=true,plot,room,beforeEnter}={}) {
  const world=cabin.create({cfg:{enabled:true,port:0,displayName:'猫猫',guestName:'小鲸鱼'}});
  const pair=await startPreviewCouncil(world,{respond,delay:6});
  const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)},locale:'zh-CN'});
  const {server}=world;
  const trail=()=>server.cabin.prefs.trail;
  const root=page.locator('#stage-root');
  const step=ms=>page.clock.runFor(ms);
  const shot=async name=>page.screenshot({path:fileURLToPath(new URL('outing-'+name+'.png',checks))});
  async function until(label,fn,seconds=28,delta=310){
    for(let t=0;t<seconds*1000;t+=delta){
      if(await fn())return;
      await step(delta);
      assert.deepEqual(errors,[]);
    }
    assert.fail(tag+' '+label+' timed out at '+trail().scene+' '+JSON.stringify(trail().outings)+' '+await root.getAttribute('data-outing'));
  }
  try {
    const start=Date.now();
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.install({time:new Date(start)});
    await page.clock.pauseAt(new Date(start+3500));
    if(roll!==undefined)await page.addInitScript(r=>{Math.random=()=>r;},roll);
    Object.assign(server.cabin.prefs,{trail:seed,autoBuild:auto,
      homestead:{wood:0,stone:0,axe:!build,pick:!build,paused:false,complete:!build}});
    if(plot)server.cabin.plain=plot;
    if(room){
      server.cabin.layout=structuredClone(room);
      server.cabin.prefs.roomScale=100;
    }
    await beforeEnter?.(world,pair);
    await page.goto(server.openUrl());
    await step(400);
    await page.locator('#stage-root[data-scene]').waitFor({timeout:5000});
    await verify({world,pair,page,root,step,shot,until,trail,server});
    assert.deepEqual(errors,[]);
    console.log('Outing passed:',tag);
  }finally{
    await page.close();
    await pair.stop();
  }
}
const reply=activity=>()=>({activity,line:'今天就试试这个吧。'});
const untouched=s=>{
  assert.ok(!s.farm.plots.some(p=>p.age));
  assert.ok(!s.mine.hits.some(Boolean));
  assert.equal(s.mine.runs,0);
  assert.equal(s.team.meals+s.team.rescues,0);
};
try {
  await visit('different suggestions lead directly to a real board',async({world,pair,page,root,step,shot,until,trail,server})=>{
    const token=server.visit;
    await until('three lines',()=>page.locator('.trip-talk[data-mode=demo][data-choice=board]').isVisible());
    assert.deepEqual(pair.events.map(e=>e.role),['host','guest','host']);
    assert.deepEqual(await page.locator('.trip-idea').evaluateAll(ns=>ns.map(n=>n.dataset.role)),['host','guest','host']);
    assert.match((await chatVars(world))['cabin.state'],/正在商量/);
    await shot('decision');
    await until('game',()=>server.chatStatus()?.activity?.ply>=2,45);
    assert.equal(await root.getAttribute('data-scene'),'cabin');
    assert.equal(await root.getAttribute('data-outing'),'board');
    assert.equal(await page.locator('.cabin-pet:visible').count(),2);
    assert.equal(server.visit,token);
    assert.deepEqual(trail().outings,{visits:['board'],recent:['board']});
    assert.match((await chatVars(pair.guest))['cabin.state'],/打算下棋/);
    untouched(trail());
    await page.locator('.cabin-parlor-piece').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    const board=await page.locator('.cabin-parlor-piece').boundingBox();
    assert.ok(board.width>25 && board.x>0 && board.x+board.width<1280);
    assert.equal(await page.locator('.cabin-pet[data-pose=sit]:visible').count(),2);
    await shot('playing');
    await until('another activity',()=>trail().outings?.recent.length>=2,230,1700);
    assert.notEqual(trail().outings.recent[0],'board');
    assert.deepEqual(trail().outings.visits,['board']);
    assert.equal(pair.events.length,3);
    assert.equal(server.visit,token);
  },{roll:.45});

  await visit('a joint decision reaches the cabin, links lights and saves exactly one cooperative game',
    async({world,pair,server,page,root,trail,until,shot})=>{
      const token=server.visit;
      await until('agreed',()=>page.locator('.trip-talk[data-choice=bridge]').isVisible());
      await until('automatic play',()=>page.locator('.cabin-arcade[data-kind=bridge][data-origin=auto][data-phase=play]').isVisible(),50);
      assert.equal(await root.getAttribute('data-scene'),'cabin');
      await until('live paired lights',()=>server.chatStatus()?.activity?.pairs>0,14);
      for(const side of [world,pair.guest])assert.match((await chatVars(side))['cabin.state'],/双灯过桥.*一起点亮/);
      await shot('arcade');
      await until('score',()=>server.cabin.prefs.parlor?.arcade?.rounds===1,33);
      assert.equal(server.cabin.prefs.parlor.arcade.last.kind,'bridge');
      await until('back to cabin',async()=>!(await page.locator('.cabin-hall,.cabin-arcade').count()),15);
      assert.equal(await page.locator('.cabin-pet:visible').count(),2);
      assert.equal(server.visit,token);
      assert.equal(server.cabin.prefs.parlor.arcade.rounds,1);
      assert.equal(pair.events.length,2);
      assert.deepEqual(trail().outings.visits,['bridge']);
      untouched(trail());
    },{respond:reply('bridge'),roll:.5});

  await visit('two visitors agree to bake, relay each ingredient and return with just the dessert score',
    async({world,pair,server,page,trail,until,shot})=>{
      const token=server.visit;
      await until('agreed',()=>page.locator('.trip-talk[data-choice=bakery]').isVisible());
      await until('baking',()=>page.locator('.cabin-arcade[data-kind=bakery][data-origin=auto][data-phase=play]').isVisible(),50);
      await until('first dessert',()=>server.chatStatus()?.activity?.guest>0,10);
      for(const side of [world,pair.guest])assert.match((await chatVars(side))['cabin.state'],/双人烘焙坊.*接到.*出炉/);
      await shot('bakery');
      await until('back to cabin',async()=>!(await page.locator('.cabin-hall,.cabin-arcade').count()),58,900);
      const {rounds,last}=server.cabin.prefs.parlor.arcade;
      assert.equal(rounds,1);
      assert.deepEqual(last,{kind:'bakery',host:8,guest:8});
      assert.equal(await page.locator('.cabin-pet:visible').count(),2);
      assert.equal(server.visit,token);
      assert.equal(pair.events.length,2);
      assert.deepEqual(trail().outings.visits,['bakery']);
      untouched(trail());
    },{respond:reply('bakery'),roll:.5});

  const kitchen=newTrail();
  kitchen.scene='cabin';
  kitchen.host.bag.wheat=1;
  kitchen.guest.bag.berry=0;
  await visit('one missing ingredient, no farming or mining',async({pair,shot,until,trail,server})=>{
    await until('stove',()=>server.chatStatus()?.trail?.cooperation==='picnic',65);
    await until('baking',()=>server.chatStatus()?.trail?.cooperation==='picnic' && trail().scene==='cabin');
    assert.equal(trail().host.bag.wheat+trail().guest.bag.wheat,3);
    assert.equal(trail().host.bag.berry,2);
    await shot('stove');
    await until('served',()=>trail().team.meals===1);
    assert.equal(trail().host.bag.wheat+trail().guest.bag.wheat,1);
    assert.equal(trail().host.bag.berry,1);
    assert.equal(trail().mine.runs,0);
    assert.ok(!trail().farm.plots.some(p=>p.age));
    assert.equal(pair.events.length,2);
  },{seed:kitchen,respond:reply('picnic')});

  await visit('a quiet mine without a rescue or compulsory meal',async({trail,until,pair,root,shot})=>{
    await until('mine',()=>trail().scene==='mine' && trail().mine.depth===2,95,900);
    await shot('quiet');
    await until('exit',()=>trail().mine.runs===1 && trail().scene==='plain',70,900);
    assert.equal(trail().team.rescues,0);
    assert.equal(trail().team.meals,0);
    assert.ok(!trail().farm.plots.some(p=>p.age));
    assert.equal(await root.getAttribute('data-team'),null);
    assert.equal(pair.events.length,2);
  },{respond:reply('mine'),roll:.99});

  const saved=newTrail();
  saved.scene='cabin';
  saved.team={rescues:1,meals:1,gifts:1,helper:'host',incident:null};
  saved.host.food=saved.guest.food=20;
  const indoor={read:'.cabin-moment[data-id=book][data-phase=play]',ball:'.cabin-yarn[data-passes="2"]',
    tv:'.cabin-parlor-live[data-phase=play][data-kind=tv]',record:'.cabin-parlor-live[data-phase=play][data-kind=record]'};
  for(const [id,selector] of Object.entries(indoor)) {
    await visit('saved indoor pair chooses '+id,async({page,pair,root,until,trail})=>{
      await until('inside',()=>page.locator(selector).isVisible(),38);
      assert.equal(await root.getAttribute('data-scene'),'cabin');
      assert.deepEqual(trail().outings.visits,[id]);
      assert.deepEqual(trail().team,saved.team);
      assert.equal(pair.events.length,2);
      assert.ok(pair.events.every(e=>e.event.text.includes('已建过家')));
      assert.equal(trail().mine.runs,0);
    },{respond:reply(id),seed:structuredClone(saved)});
  }
  // The lintel doesn't leave enough room to step onto the chest. The two
  // default spawn points are on opposite sides of this short partition.
  const split=new CabinBlockField({width:1920,height:1080,cellSize:48});
  for(const [type,col,row] of [['door',10,0],['log',10,2],['door',16,0],['log',16,2],['chest',17,0]]){
    split.add({type,col,row,layer:'fg'});
  }
  const room=split.exportState().layout;
  const blocks=layout=>layout.blocks.map(b=>[b.col,b.row,b.layer,b.type]).sort();
  assert.equal(room.blocks.length,5);
  for(const [kind,fromPlain,roll] of [['record',false,.22],['tv',true,.22],['four',true,.22],['gomoku',false,.76]]){
    const board=['four','gomoku'].includes(kind),id=board?'board':kind;
    await visit('partitioned room, two seats and a return trip for '+kind,async({page,server,trail,until,pair,step,shot})=>{
      const playing=page.locator('.cabin-parlor-live[data-kind="'+kind+'"][data-phase=play]');
      await until('sitting',async()=>await playing.isVisible() && (!board || server.chatStatus()?.activity?.ply>=2),45);
      assert.equal(await page.locator('.cabin-pet[data-pose=sit]:visible').count(),2);
      const piece=page.locator('.cabin-parlor-piece[data-kind="'+kind+'"]');
      assert.ok(await piece.isVisible());
      assert.ok(await piece.evaluate(el=>el.offsetWidth>=100),'use the wider available table');
      assert.deepEqual(trail().outings.visits,[id]);
      assert.equal(pair.events.length,2);
      await shot('partition-'+kind);
      await playing.locator('[data-action=watch-stop]').click();
      await step(500);
      await page.locator('.trip-back').click();
      await until('both through the door',()=>trail().scene==='plain',18);
      assert.equal(await page.locator('.cabin-pet:visible').count(),2);
      assert.deepEqual(blocks(server.cabin.layout),blocks(room));
      assert.equal(pair.events.length,2);
    },{respond:reply(id),seed:fromPlain?newTrail():structuredClone(saved),room,width:1920,roll});
  }

  await visit('spontaneous forage',async({trail,until})=>{
    await until('pick up',()=>Object.values(trail().regrow).some(Boolean));
    assert.deepEqual(trail().outings.visits,['roam']);
    untouched(trail());
  },{respond:reply('roam')});
  await visit('water without a splash or a mining sequel',async({trail,root,until})=>{
    await until('irrigate',async()=>{
      assert.notEqual(await root.getAttribute('data-team'),'water');
      return trail().farm.plots.every(p=>p.wet);
    },40);
    assert.deepEqual(trail().outings.visits,['farm']);
    assert.equal(trail().team.meals,0);
    assert.ok(!trail().mine.hits.some(Boolean));
  },{respond:reply('farm'),roll:.97});
  const plot=new CabinBlockField({width:3600,height:720,cellSize:32,portalRightReserve:0});
  for(const block of houseSteps(14,'garden'))plot.add(block);
  // Only the event recipients are fixtures. Drive the same live council, door,
  // invitation and coin sequence as the desktop without a key or cabinet click.
  const hostLine='去月湾看看谁先钓到金鱼吧！',guestLine='好呀，咱们一起钓条大鱼！';
  const home=new CabinBlockField({width:1280,height:720,cellSize:42});
  home.add({type:'oak',col:10,row:2});
  home.add({type:'chest',col:0,row:0});
  const furnished=home.exportState().layout;
  await visit('native proposal and a completed text vote launch one game from the plain',
    async({world,pair,server,page,root,trail,until,shot})=>{
      const token=server.visit,previous=server.cabin.prefs.parlor.arcade.rounds;
      const guest=pair.guest,tap=guest.outputTap();
      await until('guest has the invitation',()=>guest.council.turn.pending?.cursor);
      assert.deepEqual(pair.events.map(e=>e.role),['host','guest']);
      assert.equal(Object.keys(ARCADE).length,7);
      for(const {event} of pair.events) {
        const ids=Object.keys(OUTINGS).filter(k=>event.text.includes(k+' '+OUTINGS[k]));
        assert.deepEqual(ids,Object.keys(ARCADE));
      }
      const {event}=pair.events[1],{requestId}=event.meta;
      const cursor=guest.council.turn.pending.cursor,id='resp_cabin_guest';
      guest.onEventsSettled([{...event,cursor,contextDelivery:'deliver'}],'delivered');
      const args={requestId,activity:'fishing',line:guestLine};
      const text='<tool_call>'+JSON.stringify({args,function_name:'nether_cabin_reply'})+
        '</tool_call><tool_call>{"args":{},"function_name":"end_turn"}</tool_call>';
      tap.onEvent({type:'response.created',sequence_number:0,response:{id,status:'in_progress',output:[]}});
      tap.onEvent({type:'response.completed',sequence_number:1,response:{id,status:'completed',output:[
        {id:'msg_cabin_guest',type:'message',role:'assistant',status:'completed',
          content:[{type:'output_text',text,annotations:[]}]},
      ]}});
      tap.onRoundEnd();
      await until('live agreement',()=>page.locator('.trip-talk[data-mode=live][data-choice=fishing]').isVisible());
      assert.deepEqual(await page.locator('.trip-idea span').allTextContents(),[hostLine,guestLine]);
      assert.equal(guest.council.turn.pending,null);
      assert.equal(world.council.turn.pending,null);
      assert.equal(world.council.turn.lastSource,'tool');
      assert.equal(guest.council.turn.lastSource,'text');
      await until('automatic invitation',()=>page.locator('.cabin-parlor-live[data-origin=auto][data-kind=fishing]').isVisible(),45);
      assert.equal(await root.getAttribute('data-scene'),'home');
      await until('walk along the aisle',()=>page.locator('.cabin-hall[data-origin=auto][data-kind=fishing][data-phase=seek]').isVisible(),20,140);
      assert.equal(await page.locator('.hall-menu').isVisible(),false);
      await until('paired coins',()=>page.locator('.cabin-hall[data-kind=fishing][data-phase=coin]').isVisible(),20,150);
      assert.equal(await page.locator('.hall-machine.lit').getAttribute('data-action'),'hall-fishing');
      assert.equal(await page.locator('.hall-machine').count(),7);
      await shot('invite-coins');
      await until('both playing',()=>page.locator('.cabin-arcade[data-origin=auto][data-kind=fishing][data-phase=play]').isVisible(),8);
      assert.equal(await page.locator('.arcade-seat[data-manual=false]').count(),2);
      await until('automatic finish',()=>page.locator('.arcade-result').isVisible(),55,850);
      await until('return home',async()=>!(await page.locator('.cabin-hall,.cabin-arcade,.hall-kiosk,.arcade-result').count()),16);
      const {rounds,last}=server.cabin.prefs.parlor.arcade;
      assert.equal(rounds,previous+1);
      assert.equal(last.kind,'fishing');
      assert.ok(last.host>0 && last.guest>0);
      assert.equal(server.visit,token);
      assert.equal(pair.events.length,2);
      assert.equal(await page.locator('.cabin-pet:visible').count(),2);
      assert.deepEqual(trail().outings,{visits:['fishing'],recent:['fishing']});
      assert.deepEqual(blocks(server.cabin.rooms['plot-14']),blocks(furnished));
      untouched(trail());
    },{
      plot:plot.exportState().layout,roll:.5,
      respond:role=>role==='host'?{activity:'fishing',line:hostLine}:null,
      async beforeEnter(world,{guest}){
        // The two consoles are still the fixture's ephemeral loopback servers.
        world.opts.demoCouncil=guest.opts.demoCouncil=false;
        world.server.cabin.rooms={'plot-14':structuredClone(furnished)};
        world.server.cabin.prefs.parlor={auto:true,host:0,guest:0,draw:0,
          arcade:{rounds:3,last:{kind:'snowball',host:4,guest:2}}};
        const invite=await world.webUi().invoke('cabin','arcadeInvite',[true]);
        assert.ok(invite.ok && invite.arcadeInvite);
      },
    });
  const lighting=newTrail();
  lighting.host.bag.copper=1;lighting.guest.bag.crystal=1;
  await visit('unlit house and a real cross-seat handoff',async({trail,until,shot})=>{
    await until('lit',()=>trail().lights.includes('plot-14'),60);
    assert.equal(trail().scene,'home');
    assert.equal(trail().residence,'plot-14');
    for(const r of ['host','guest'])assert.equal(trail()[r].bag.copper+trail()[r].bag.crystal,0);
    await shot('lamp');
    untouched(trail());
  },{respond:reply('lamp'),seed:lighting,plot:plot.exportState().layout});

  await visit('model unavailable, cancel and choose locally',async({pair,world,page,shot,until,trail,step})=>{
    await until('guest thinking',()=>pair.guest.council.turn.pending);
    await page.locator('[data-trail=local-choice]').click();
    await until('local',()=>page.locator('.trip-talk[data-mode=local][data-choice]').isVisible());
    await shot('local');
    await until('started',()=>trail().outings?.visits?.length);
    assert.equal(pair.guest.council.turn.pending,null);
    assert.equal(world.council.turn.pending,null);
    assert.equal(pair.events.length,2);
    await step(3500);
    assert.equal(pair.events.length,2);
  },{respond:role=>role==='guest'?null:reply('board')(),roll:.39,width:800});

  await visit('a human chat command takes priority over a pending discussion',async({pair,server,page,until,step,trail})=>{
    await until('waiting',()=>pair.guest.council.turn.pending);
    let result;
    const command=server.command({action:'play',game:'ball'}).then(r=>{result=r;});
    await until('accepted command',()=>result,25);
    await command;
    assert.equal(result.code,'started');
    assert.equal(await page.locator('.trip-talk').isVisible(),false);
    await step(4000);
    assert.equal(pair.guest.council.turn.pending,null);
    assert.ok(!trail().outings?.visits.length);
    assert.equal(pair.events.length,2);
    untouched(trail());
  },{respond:role=>role==='guest'?null:reply('board')()});

  await visit('building never commissions a second invitation',async({pair,page,until,trail})=>{
    await until('collecting',()=>page.locator('.cabin-home-board[data-origin=auto][data-phase=collect]').isVisible(),45);
    assert.equal(pair.events.length,2);
    assert.deepEqual(trail().outings.visits,['build']);
    assert.ok(pair.events.every(e=>e.event.text.includes('进门商量。')));
  },{respond:reply('build'),build:true});

  await visit('focus mode remains silent',async({step,pair,trail,page})=>{
    await step(17000);
    assert.equal(pair.events.length,0);
    assert.equal(await page.locator('.trip-talk').isVisible(),false);
    assert.equal(trail().outings,undefined);
    untouched(trail());
  },{auto:false});

  await visit('enabling autoplay indoors invites the pair promptly and only once',async({pair,page,step,until,trail})=>{
    const toggle=page.locator('[data-action=autoplay]');
    await step(3500);
    assert.equal(pair.events.length,0);
    await toggle.click();
    await until('first invitation',()=>pair.events.length>0,7);
    await until('agreed game',()=>page.locator('.cabin-arcade[data-kind=fishing][data-origin=auto][data-phase=play]').isVisible(),28);
    assert.deepEqual(trail().outings.visits,['fishing']);
    assert.equal(pair.events.length,2);
    await page.keyboard.press('Escape');
    await until('leave arcade',async()=>!(await page.locator('.cabin-hall').count()),4,120);
    await toggle.click();
    await toggle.click();
    await step(9500);
    assert.equal(pair.events.length,2);
    assert.deepEqual(trail().outings.visits,['fishing']);
  },{auto:false,seed:{...newTrail(),scene:'cabin'},respond:reply('fishing')});
} finally {await browser.close();}
