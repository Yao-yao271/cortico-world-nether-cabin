import {ARCADE, isVersus, BRIDGE_GOAL, BRIDGE_ROUNDS, BERRY_GOAL, VOLLEY_GOAL,
  SNOW_GOAL, FISH_GOAL, CAKE_GOAL, CAKE_ORDERS, PAINT_COLS} from './cabin-parlor-data.js';
import {advanceArcade, arcadeResult, arcadeOutcome} from './cabin-arcade.js';
import {arcadePainter} from './cabin-arcade-art.js';
import {paintSeparation} from './cabin-arcade-games.js';
import {cabinClock} from './cabin-clock.js';

export const arcadeGames={
  volley:{invite:'去云顶打一局？看谁先拿三分！',goal:'先拿 '+VOLLEY_GOAL+' 分',help:'移动到球下方接球，跳起回击。球落地，对面得分。'},
  bridge:{invite:'你走下层，我走上层，咱们一起点灯！',goal:BRIDGE_ROUNDS+' 轮亮 '+BRIDGE_GOAL+' 对灯',help:'高灯跳起，低灯直跑。上下两盏都碰到，才算一对。'},
  berries:{invite:'去果园接莓果吧，见到紫刺要躲开哦。',goal:'合力得 '+BERRY_GOAL+' 分',action:'冲刺',help:'用头顶的篮子接果子。红果 +1，金果 +2，紫刺 −1。'},
  snowball:{invite:'新雪刚落，一人一边打雪仗吧！',goal:'先命中 '+SNOW_GOAL+' 球',action:'蓄力',help:'看风向，按住蓄力，松手抛出。两团雪相撞会炸开。'},
  fishing:{invite:'月亮出来了，划船去找金鱼吧！',goal:'合钓 '+FISH_GOAL+' 分',action:'收放',help:'按一下放钩，再按提前收线。小鱼 +1，金鱼 +3，避开水母。'},
  bakery:{invite:'你来掌火，我把材料抛给你！',goal:CAKE_ORDERS+' 单烤好 '+CAKE_GOAL+' 份',help:'左边站亮格抛料，右边站亮格接住。指针进绿区时按出炉。'},
  paint:{invite:'来抢地盘！看看最后是谁的颜色多。',goal:'争夺 '+PAINT_COLS*2+' 块彩砖',action:'换层',help:'跑过就染色，换层抢星能带走相邻的砖。结束时占地多的赢。'},
};
const keys=[['a','d','w'],['arrowleft','arrowright','arrowup']];
const labels=[['A','D','W'],['←','→','↑']];
const write=(el,txt)=>{if(el.textContent!==txt)el.textContent=txt;};
const stamp=(el,id,value)=>{if(el.dataset[id]!==String(value))el.dataset[id]=value;};

// Manual control takes over only the seat being played. Hold to keep moving,
// tap for a jump, let go to return that seat to automatic play.
function inputs(g,groups,signal){
  const active=new Map(),until=[0,0],tap=[false,false];
  const step=[null,null];
  function release(id){
    const key=active.get(id);
    if(!key)return;
    active.delete(id);
    until[key.i]=g.elapsed+2.6;
    if(![...active.values()].some(k=>k.node===key.node))delete key.node.dataset.held;
  }
  function clear(){
    for(const id of active.keys())release(id);
    tap.fill(false);
    until.fill(0);
    step.fill(null);
  }
  function press(id,i,j){
    if(active.has(id))return;
    const node=groups[i].keys[j];
    active.set(id,{i,j,node});
    node.dataset.held='true';
    until[i]=g.elapsed+2.6;
    if(j===2)tap[i]=true;
    // A brief tap between two frames should still produce a short step.
    else step[i]={direction:j,end:Math.max(g.elapsed,g.delay)+.14};
  }
  const key=k=>{
    for(const i of [0,1]){
      const j=keys[i].indexOf(k);
      if(j!==-1){press(k,i,j);return;}
    }
  };
  for(const [i,group] of groups.entries())for(const [j,node] of group.keys.entries()){
    node.addEventListener('pointerdown',e=>{
      if(e.button!==0 || node.disabled)return;
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      press(e.pointerId,i,j);
    },{signal});
    node.addEventListener('click',e=>{
      if(!e.detail && !node.disabled){press('activate',i,j);release('activate');}
    },{signal});
    for(const type of ['lostpointercapture','pointerup','pointercancel']){
      node.addEventListener(type,e=>release(e.pointerId),{signal});
    }
  }
  window.addEventListener('keyup',e=>release(e.key.toLowerCase()),{capture:true,signal});
  window.addEventListener('blur',clear,{signal});
  return {key,clear,read(){
    return groups.map((group,i)=>{
      const held=group.keys.map(n=>!!n.dataset.held);
      if(!held[0] && !held[1] && step[i]?.end>g.elapsed)held[step[i].direction]=true;
      const [left,right,action]=held;
      if(!left && !right && !action && !tap[i] && g.elapsed>=until[i])return null;
      const jump=tap[i];
      if(g.elapsed>=g.delay)tap[i]=false;
      return {left,right,action:action||jump};
    });
  }};
}

export function createArcadeView(s,ctx){
  const {stageRoot,el,button,control,name,face,setGait,sound,reduced}=ctx;
  const {arcade:g,seats,kind,x}=s;
  const info=arcadeGames[kind];
  const life=new AbortController(),{signal}=life;
  const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal});
  let root,canvas,paint,rect,resize,frame,previous,pad,groups,clock,progress,handoff,pause,tip,over;
  let paused=false,disposed=false,started=false,aside,quietUntil=0;
  const guide='按键或触屏接手，松开稍等就交还';
  const prevScore=[0,0];
  let prevWave=1,prevHits=0,prevOrder;
  function cmd(parent,label,id,fn){
    const b=button(parent,label,'arcade-'+id);
    listen(b,'click',fn);
    return b;
  }
  function seat(parent,role,i){
    const group=el(parent,'div','arcade-seat');
    group.dataset.role=role;
    const score=el(group,'strong','arcade-score','0');
    const label=el(group,'div','arcade-person');
    el(label,'b','',name(role));
    const mode=el(label,'small','','自动');
    const buttons=el(group,'div','arcade-pad');
    const names=['左','右',kind==='bakery'?(i?'出炉':'抛料'):info.action||'跳起'];
    const keys=names.map((action,j)=>{
      const node=button(buttons,'','arcade-'+role+'-'+j,name(role)+' · '+action+' '+labels[i][j]);
      el(node,'kbd','',labels[i][j]);
      el(node,'span','',action);
      return node;
    });
    return {group,score,mode,keys};
  }
  function sit(){
    root=el(stageRoot,'section','cabin-ui cabin-arcade');
    root.inert=true;
    Object.assign(root.dataset,{kind,phase:'opening',origin:s.origin});
    root.setAttribute('aria-label',ARCADE[kind]);
    root.setAttribute('role','dialog');
    root.setAttribute('aria-modal','true');
    const box=el(root,'div','arcade-case');
    const top=el(box,'header','arcade-top');
    const title=el(top,'div','arcade-title');
    el(title,'small','',isVersus(kind)?'对 战':'合 作');
    el(title,'h2','',ARCADE[kind]);
    const tally=el(top,'div','arcade-tally');
    progress=el(tally,'b','',info.goal);
    clock=el(tally,'time','','');
    const tools=el(top,'div','arcade-tools');
    pause=cmd(tools,'暂停','pause',zoom);
    cmd(tools,'换一台','swap',()=>control('hall'));
    cmd(tools,'回木屋','leave',()=>control('stop'));
    const field=el(box,'div','arcade-field');
    canvas=el(field,'canvas','arcade-canvas');
    canvas.width=1080;canvas.height=540;
    canvas.setAttribute('aria-label',ARCADE[kind]+' · '+info.help);
    paint=arcadePainter(canvas,kind);
    tip=el(field,'div','arcade-tip');
    tip.setAttribute('role','status');
    const deck=el(box,'div','arcade-deck');
    groups=seats.map((r,i)=>seat(deck,r,i));
    handoff=cmd(deck,'交给她们','auto',()=>{pad.clear();refresh();});
    const legend=el(box,'footer','arcade-help');
    el(legend,'span','',info.help);
    aside=el(legend,'small','',guide);
    pad=inputs(g,groups,signal);
    resize=new ResizeObserver(measure);
    resize.observe(canvas);
    listen(window,'resize',measure);
    measure();
    paint(g,reduced());
  }
  function measure(){
    rect=canvas.getBoundingClientRect();
    if(started && rect.width)place();
  }
  function position(i){
    const p=g.players[i];
    const overlap=kind==='paint'?paintSeparation(p,g.players[1-i]):0;
    return {x:rect.left+(p.x+(i?1:-1)*overlap)*rect.width/720,
      y:rect.top+p.y*rect.height/360,size:64*rect.width/720,face:p.face};
  }
  function place(){
    for(const [i,p] of g.players.entries()){
      const role=seats[i];
      ctx.placeActor(i,position(i));
      const run=kind==='bridge' || Math.abs(p.vx)>150, moving=run || Math.abs(p.vx)>20;
      const gait=g.done || paused || kind==='fishing' || p.jumped || g.elapsed<g.delay || !moving?null:run?'run':'walk';
      setGait?.(role,gait,gait==='run'?1.15:1);
    }
  }
  // Short local reactions are driven by real points and misses. The line
  // replaces the control hint, never the rules or the action on the court.
  function react(){
    if(g.elapsed>=quietUntil){write(aside,guide);delete aside.dataset.speaker;}
    const cheer=(i,line,pose='happy')=>{
      if(g.done || g.elapsed<quietUntil)return;
      quietUntil=g.elapsed+1.9;
      const role=seats[i];
      if(!reduced())face(role,pose);
      aside.dataset.speaker=role;
      write(aside,name(role)+'　'+line);
    };
    for(const [i,score] of g.score.entries()){
      const change=score-prevScore[i];
      prevScore[i]=score;
      if(kind==='volley' && change)cheer(i,score===g.score[1-i]?'追平啦！':'这一球拿下了！');
      if(kind==='snowball' && change)cheer(1-i,score%2?'哇，雪掉进领子里了！':'这回换我瞄准你！','surprised');
      if(kind==='fishing' && change===3)cheer(i,'看，金色的！','love');
      if(kind==='paint' && change>=2)cheer(i,'这排砖归我啦！');
      if(kind==='bakery' && i===1 && change)cheer(1,score===CAKE_GOAL?'够五份啦！':'刚好烤到金黄！');
      if(kind==='berries' && change<0)cheer(i,'哎呀，扎到篮子了！','surprised');
      if(kind==='berries' && change===2)cheer(i,'金色的，接到了！');
      if(kind==='berries' && change>0 && g.streak && g.streak%7===0)cheer(i,'连着接到 '+g.streak+' 个啦！');
    }
    if(g.order && prevOrder!==g.order.phase){
      prevOrder=g.order.phase;
      if(prevOrder==='miss')cheer(0,'下一份我们慢点来。','surprised');
    }
    if(g.ball && g.ball.hits!==prevHits){
      prevHits=g.ball.hits;
      if(prevHits>0 && prevHits%4===0)cheer(g.ball.vx>0?0:1,'这一球还没落地！');
    }
    if(kind==='bridge' && g.wave!==prevWave){
      prevWave=g.wave;
      if(!g.lastPair)cheer(g.wave%2,'别急，下一对一起！');
      else if(g.pairs===BRIDGE_GOAL)cheer(1,'五对！过桥啦！','love');
      else if(g.pairs%2)cheer(g.wave%2,'两盏都亮啦！');
    }
  }
  function refresh(controls=[null,null]){
    const wait=g.delay-g.elapsed;
    const showManual=controls.some(Boolean);
    stamp(root,'phase',paused?'pause':g.done?'finish':wait>0?'ready':'play');
    write(clock,kind==='bakery'?g.order.number+'/'+CAKE_ORDERS+' 单':
      String(Math.max(0,Math.ceil(g.limit-g.time))).padStart(2,'0')+'s');
    if(kind==='bridge')write(progress,'第 '+g.wave+' 轮 · '+g.pairs+' / '+BRIDGE_GOAL+' 对');
    if(kind==='berries')write(progress,'合计 '+(g.score[0]+g.score[1])+' / '+BERRY_GOAL);
    if(kind==='fishing')write(progress,'合钓 '+(g.score[0]+g.score[1])+' / '+FISH_GOAL);
    if(kind==='bakery')write(progress,'出炉 '+g.score[1]+' / '+CAKE_GOAL+' 份');
    if(kind==='paint')write(progress,'占地 '+g.score[0]+' ∶ '+g.score[1]);
    if(kind==='volley')write(progress,g.ball.hits>=3?g.ball.hits+' 次回击':info.goal);
    for(const [i,item] of groups.entries()){
      const held=!!controls[i];
      stamp(item.group,'manual',held);
      write(item.score,String(g.score[i]));
      const job=kind==='bridge'?(i?'下层':'上层'):kind==='bakery'?(i?'出炉':'传料'):'';
      write(item.mode,(job?job+' · ':'')+(g.done?'得分':held?'接手':'自动'));
    }
    handoff.disabled=!showManual;
    write(handoff,showManual?'交给她们':'自动对局');
    tip.hidden=!paused && wait<=0;
    if(!tip.hidden)write(tip,paused?'已暂停 · 按空格继续':wait>.64?info.goal:'开始！');
    react();
    place();
    paint(g,reduced());
  }
  function zoom(){
    if(!started || g.done || disposed)return;
    paused=!paused;
    previous=undefined;
    pad.clear();
    write(pause,paused?'继续':'暂停');
    pause.setAttribute('aria-label',pause.textContent);
    for(const btn of groups.flatMap(group=>group.keys))btn.disabled=paused;
    refresh();
  }
  function key(e){
    const k=e.key.toLowerCase();
    if(e.ctrlKey || e.metaKey || e.altKey)return true;
    if(k==='tab' && started){
      const nodes=Array.from((over||root).querySelectorAll('button:enabled'));
      const cursor=nodes.indexOf(document.activeElement);
      nodes[(cursor+nodes.length+(e.shiftKey?-1:1))%nodes.length]?.focus();
    } else if(k==='enter' && (over||root)?.contains(document.activeElement)){
      if(!e.repeat)document.activeElement.click();
    } else if(k==='escape'){
      if(!e.repeat)control('stop');
    } else if(k===' ' || k==='p' || k==='g'){
      if(!e.repeat)zoom();
    } else if(!paused && !g.done && !e.repeat)pad?.key(k);
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  function play(valid,done){
    started=true;
    root.inert=false;
    pause.focus({preventScroll:true});
    refresh();
    function tick(time){
      if(disposed || !valid())return;
      if(!paused){
        const input=pad.read();
        const last=g.effects.at(-1);
        advanceArcade(g,cabinClock.delta(time-(previous??time),160)/1000,input);
        const fx=g.effects.at(-1);
        if(fx && fx!==last && !g.done && fx.tone!=='dash')sound(fx.tone==='miss'?'leverClick':'blockPickup',{x});
        refresh(input);
        if(g.done)return done();
      }
      previous=time;
      frame=cabinClock.request(tick);
    }
    frame=cabinClock.request(tick);
  }
  function finish(){
    pad.clear();
    refresh();
    const result=arcadeOutcome(arcadeResult(g));
    const title={draw:'平分秋色',team:'合作成功！',retry:'差一点，再试试？'}[result] || name(result)+' 获胜！';
    const details=kind==='bridge'?'合力点亮 '+g.pairs+' 对灯':kind==='berries'?'一起接到 '+(g.score[0]+g.score[1])+' 分':
      kind==='bakery'?'接住 '+g.score[0]+' 份材料，烤好 '+g.score[1]+' 份甜点':
      kind==='fishing'?'两艘船合钓了 '+(g.score[0]+g.score[1])+' 分':
      name('host')+'  '+g.score[0]+' ∶ '+g.score[1]+'  '+name('guest');
    stamp(root,'outcome',result);
    over=el(stageRoot,'section','cabin-ui arcade-result');
    over.setAttribute('role','dialog');
    over.setAttribute('aria-label','本局结果');
    const card=el(over,'div','arcade-medal');
    el(card,'small','',ARCADE[kind]+' · 本局结束');
    el(card,'strong','',title);
    el(card,'span','',details);
    const row=el(card,'div','arcade-tools');
    cmd(row,'再来一局','rematch',()=>control('rematch')).focus({preventScroll:true});
    cmd(row,'换一台','hall',()=>control('hall'));
    cmd(row,'回木屋','return',()=>control('stop'));
    for(const r of seats)face(r,r===result || result==='team'?'love':'happy');
    if(result!=='retry')sound('craftSuccess',{x});
  }
  function freeze(){
    started=false;
    if(frame!=null)cabinClock.cancel(frame);
    root.inert=true;
    stamp(root,'phase','closing');
    pad.clear();
    over?.remove();
    for (const role of seats)setGait?.(role,null);
  }
  function dispose(){
    disposed=true;
    freeze();
    life.abort();
    resize.disconnect();
    root.remove();
  }
  sit();
  return {play,finish,freeze,dispose,key,zoom,position,get rect(){return rect;},canvas};
}
