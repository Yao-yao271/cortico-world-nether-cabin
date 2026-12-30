import {ARCADE,isVersus,pickArcade} from './cabin-parlor-data.js';
import {arcadeGames,createArcadeView} from './cabin-arcade-view.js';
import {hallPainter,drawKiosk,machines,monitor,stride} from './cabin-hall-art.js';
import {cabinClock} from './cabin-clock.js';

const mix=(a,b,t)=>a+(b-a)*t;
const unit=t=>Math.min(1,Math.max(0,t));
const ease=t=>t*t*(3-2*t);
const part=(a,b,t)=>ease(unit((t-a)/(b-a)));
const count=machines.length;
const wrap=n=>n-count*Math.floor((n+count/2)/count);
const at=n=>machines[(n%count+count)%count];
const px=n=>n+'px';

function layout(w,h){
  const scale=Math.min(h/270,w/174);
  const width=2*Math.round(w/scale/2),height=2*Math.round(h/scale/2);
  return {w:width,h:height,mid:width/2,offset:height/2-135,sx:w/width,sy:h/height};
}

// These two nodes always belong to the cabin, including the original stage
// window. Only their projected foot positions change during a visit.
export function createHallView(s,ctx){
  const {stageRoot,el,button,face,sound,control,setGait,reduced}=ctx;
  const {seats,x,y}=s;
  const actors=seats.map(r=>stageRoot.querySelector('.cabin-pet[data-role="'+r+'"]'));
  const life=new AbortController(),{signal}=life;
  const card=el(ctx.ui,'section','cabin-parlor-live');
  Object.assign(card.dataset,{kind:s.browse?'hall':s.kind,origin:s.origin,phase:s.phase});
  el(card,'strong','','星灯游戏厅');
  el(card,'span','',s.browse?'一起去挑台游戏机吧！':'去玩'+ARCADE[s.kind]);
  button(card,'取消','watch-stop');
  const kiosk=el(ctx.effects,'canvas','cabin-parlor-piece hall-kiosk');
  Object.assign(kiosk.style,{left:px(x),top:px(y),width:px(s.width)});
  drawKiosk(kiosk,s.kind);

  let root,room,menu,glass,paint,config,original,entry,round;
  let choice,playButton,info,panels,frame,previous,animation;
  let current=machines.indexOf(s.kind),cursor=current,direction=0;
  let phase='invite',time=0,reveal=0,zoom=0,coins=0,lead=0,browsing=false,disposed=false;
  const selected=()=>at(current);

  function placeActor(i,p){
    const node=actors[i];
    node.style.setProperty('--arc-x',px(p.x));
    node.style.setProperty('--arc-y',px(p.y));
    node.style.setProperty('--arc-scale',String(p.size/92));
    if(node.dataset.face!==String(p.face))node.dataset.face=String(p.face);
  }
  function invite(){
    for(const r of seats){ctx.turn(r,x);face(r,'happy');}
    ctx.say(seats[0],s.browse?'去游戏厅看看？今天你挑！':arcadeGames[s.kind].invite,2300,s.origin==='auto');
  }
  function option(parent,text,key,fn,label=text){
    const b=button(parent,text,'hall-'+key,label);
    b.addEventListener('click',fn,{signal});
    return b;
  }
  function mount(){
    card.remove();
    original=actors.map((node,i)=>{
      ctx.clearBubble(seats[i]);
      face(seats[i],'stand');
      const r=node.getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.bottom,size:r.height,face:node.dataset.face};
    });
    const tile=kiosk.getBoundingClientRect();
    entry={x:tile.left+tile.width/2,y:tile.top+tile.height*.45};
    root=el(stageRoot,'section','cabin-ui cabin-hall');
    root.dataset.origin=s.origin;
    root.setAttribute('role','dialog');
    root.setAttribute('aria-modal','true');
    root.setAttribute('aria-label','星灯游戏厅');
    stageRoot.dataset.arcade=s.kind;
    room=el(root,'div','hall-room');
    const canvas=el(room,'canvas','hall-art');
    paint=hallPainter(canvas);
    el(room,'h2','hall-sign','星灯游戏厅');
    panels=machines.map((kind,i)=>{
      const button=option(room,'',kind,()=>{
        if(!browsing)return;
        const distance=wrap(i-current);
        if(distance)scroll(distance);
        else insert();
      },ARCADE[kind]+' · '+arcadeGames[kind].goal);
      button.className='hall-machine';
      button.tabIndex=-1;
      el(button,'strong','',ARCADE[kind]);
      return button;
    });
    glass=el(room,'canvas','hall-screen');
    glass.width=360;glass.height=180;
    glass.hidden=true;
    option(root,'回木屋','close',()=>control('stop'),'回木屋 · Esc');
    menu=el(root,'div','hall-menu');
    option(menu,'随机选台','shuffle',()=>scroll(wrap(machines.indexOf(pickArcade(selected()))-current)));
    const tray=el(menu,'div','hall-tray');
    option(tray,'‹','prev',()=>scroll(-1),'上一台 · ←');
    const label=el(tray,'div','hall-label');
    label.setAttribute('aria-live','polite');
    choice=el(label,'strong');
    info=el(label,'span');
    playButton=option(tray,'投币开玩','play',insert,'投币开玩 · Enter');
    el(playButton,'kbd','','Enter');
    option(tray,'›','next',()=>scroll(1),'下一台 · →');
    let swipe;
    room.addEventListener('pointerdown',e=>{if(browsing && e.isPrimary)swipe=e.clientX;},{signal});
    room.addEventListener('pointerup',e=>{
      if(!e.isPrimary || swipe==null)return;
      const dx=e.clientX-swipe;
      swipe=null;
      if(browsing && Math.abs(dx)>46)scroll(dx<0?1:-1);
    },{signal});
    window.addEventListener('resize',resize,{signal});
    resize();
  }
  function resize(){
    config=layout(innerWidth,innerHeight);
    const {sx,sy,offset}=config;
    room.style.setProperty('--u',px(sx));
    room.style.setProperty('--top',px(offset*sy));
    Object.assign(glass.style,{left:px(innerWidth/2+monitor.left*sx),top:px((offset+monitor.top)*sy),
      width:px(monitor.width*sx),height:px(monitor.height*sy)});
    if(!root.hidden)draw();
  }
  function title(){
    const kind=selected();
    root.dataset.kind=kind;
    stageRoot.dataset.arcade=kind;
    choice.textContent=String(machines.indexOf(kind)+1).padStart(2,'0')+' / 0'+count+'　'+ARCADE[kind];
    info.textContent=(isVersus(kind)?'对战':'合作')+' · '+arcadeGames[kind].goal;
  }
  function change(next){
    phase=next;
    root.dataset.phase=phase;
    if(s.origin==='auto'){
      const action=phase==='seek'?'自主选台':phase==='coin'?'自主投币':'';
      root.setAttribute('aria-label',action?'星灯游戏厅 · '+action+' · '+ARCADE[selected()]:'星灯游戏厅');
    }
    browsing=phase==='browse';
    menu.hidden=!browsing && phase!=='scroll';
    menu.inert=!browsing;
    room.inert=!browsing;
  }
  // All movement, including automatic entry while the full-screen window is
  // covered, uses the same cancellable clock as the game.
  function queue(){
    if(!disposed && frame==null)frame=cabinClock.request(tick);
  }
  function run(next,ms,move,then){
    change(next);
    previous=undefined;
    animation={elapsed:0,duration:reduced()?0:ms,move,then};
    move(0);
    draw();
    queue();
  }
  function tick(now){
    frame=null;
    if(disposed)return;
    if(!animation && previous!=null && now-previous<38)return queue();
    const dt=cabinClock.delta(now-(previous??now),160);
    previous=now;
    time+=dt/1000;
    const a=animation;
    if(a){
      a.elapsed+=dt;
      const t=a.duration?unit(a.elapsed/a.duration):1;
      a.move(t);
      draw();
      if(t===1){
        animation=null;
        a.then();
      }
    }else draw();
    if(animation || (browsing && !reduced()))queue();
  }
  function aisle(start,distance,automatic,done){
    direction=Math.sign(distance);
    sound('leverClick',{x});
    run(automatic?'seek':'scroll',340+Math.abs(distance)*386,t=>{
      cursor=mix(start,current,ease(t));
      lead=direction*Math.sin(t*Math.PI);
    },()=>{
      direction=lead=0;
      done();
    });
  }
  function scroll(distance){
    if(!browsing || !distance)return;
    const start=current;
    current+=distance;
    title();
    aisle(start,distance,false,browse);
  }
  function browse(){
    direction=0;
    lead=0;
    change('browse');
    title();
    draw();
    playButton.focus({preventScroll:true});
    if(!reduced())queue();
  }
  function insert(){
    if(!browsing && phase!=='approach')return;
    let ready=0;
    run('coin',1030,t=>{
      coins=t;
      const lamps=t>=.83?2:t>=.63?1:0;
      if(lamps>ready){
        ready=lamps;
        sound('blockPickup',{x});
        if(!reduced())ctx.nod(seats[lamps-1]);
      }
    },()=>control('insert',selected()));
  }
  function arrive(){
    const approach=()=>{
      if(s.browse)return browse();
      run('approach',480,()=>{},insert);
    };
    if(root)return approach();
    mount();
    title();
    sound('leverClick',{x});
    // Re-enter at the previous cabinet and walk the shorter way to the one
    // the pair picked. Never open the manual picker on an automatic visit.
    const last=machines.indexOf(s.lastCabinet);
    const distance=s.origin==='auto' && last>=0?wrap(current-last):0;
    const start=current-distance;
    run('enter',1170,t=>{
      reveal=part(0,.78,t);
      cursor=start-.48*(1-part(.28,1,t));
      direction=t>.18 && t<.99?1:0;
    },()=>distance?aisle(start,distance,true,approach):approach());
  }
  function sit(){
    round=createArcadeView(s,{...ctx,placeActor});
    const screen=glass.getContext('2d');
    screen.imageSmoothingEnabled=false;
    screen.drawImage(round.canvas,0,0,360,180);
    glass.hidden=false;
  }
  function play(valid,done){
    run('zoom',1120,t=>{zoom=t;},()=>{
      change('playing');
      root.hidden=true;
      round.play(valid,done);
    });
  }
  function depart(target,done){
    if(round){
      round.freeze();
      glass.getContext('2d').drawImage(round.canvas,0,0,360,180);
    }
    root.hidden=false;
    const pull=zoom;
    const home=()=>{
      if(round){round.dispose();round=null;}
      glass.hidden=true;
      coins=0;
      if(target==='hall' || target==='rematch')return done();
      const start=reveal;
      run('exit',start*(pull?1060:690),t=>{reveal=start*(1-part(pull ? .24 : 0,1,t));},done);
    };
    direction=lead=0;
    if(!pull)return home();
    run('return',pull*980,t=>{zoom=pull*(1-t);},home);
  }

  function draw(){
    const {sx,sy,mid,offset}=config;
    const quiet=reduced();
    const positions=machines.map((kind,i)=>{
      const x=Math.round(wrap(i-cursor)*stride);
      const panel=panels[i];
      panel.style.left=px((mid+x)*sx);
      panel.hidden=Math.abs(x)>mid+59;
      panel.classList.toggle('lit',x===0);
      return {kind,x};
    });
    paint(config,positions,quiet?0:time,coins,quiet,cursor);
    const radius=Math.hypot(Math.max(entry.x,innerWidth-entry.x),Math.max(entry.y,innerHeight-entry.y));
    root.style.clipPath=reveal>=1?'none':'circle('+px(radius*reveal)+' at '+px(entry.x)+' '+px(entry.y)+')';
    const a=monitor.width*sx,b=monitor.height*sy;
    const u=innerWidth/2,v=(offset+monitor.top)*sy+b/2;
    const rect=round?.rect;
    const t=part(.21,.92,zoom);
    const scale=t?Math.pow(rect.width/a,t):1;
    const dx=t?mix(u,rect.left+rect.width/2,t)-scale*u:0;
    const dy=t?mix(v,rect.top+rect.height/2,t)-scale*v:0;
    room.style.transform=t?'translate('+px(dx)+','+px(dy)+') scale('+scale+')':'none';
    root.style.opacity=String(1-part(.79,1,zoom));
    stageRoot.style.setProperty('--hall-shadow',String(reveal*(1-part(.02,.28,zoom))));
    for(const [i,role] of seats.entries()){
      const side=i?1:-1;
      const origin=original[i];
      const walk=part(.12,.98,reveal);
      const step=direction || walk>0 && walk<1;
      const hop=part(.04+i*.082,.54+i*.082,zoom);
      const pose={
        x:mix(origin.x,(mid+side*34+lead*(side===direction?8:4))*sx,walk),
        y:mix(origin.y,(offset+214)*sy,walk),
        size:mix(origin.size,56*sy,walk),face:direction || -side,
      };
      if(hop){
        const goal=round.position(i);
        const targetX=u+a*((goal.x-rect.left)/rect.width-.5);
        const targetY=v+b*((goal.y-rect.top)/rect.height-.5);
        pose.x=dx+scale*mix(pose.x,targetX,hop);
        pose.y=dy+scale*(mix(pose.y,targetY,hop)-sy*38*4*hop*(1-hop));
        pose.size=scale*mix(pose.size,goal.size*a/rect.width,hop);
        if(hop>.6)pose.face=goal.face;
      }
      placeActor(i,pose);
      const gait=step && !quiet?(phase==='scroll' || phase==='seek'?'run':'walk'):null;
      setGait?.(role,gait,gait==='run'?1.2:1);
    }
  }
  function key(e){
    if(phase==='playing')return round.key(e);
    if(e.ctrlKey || e.metaKey || e.altKey)return true;
    const k=e.key.toLowerCase();
    e.preventDefault();
    e.stopPropagation();
    if(k==='escape' && !e.repeat)control('stop');
    else if(browsing){
      if(k==='arrowleft' || k==='a')scroll(-1);
      else if(k==='arrowright' || k==='d')scroll(1);
      else if(k==='tab'){
        const nodes=[...root.querySelectorAll('button:not([tabindex="-1"])')];
        const n=nodes.indexOf(document.activeElement);
        nodes[(n+nodes.length+(e.shiftKey?-1:1))%nodes.length]?.focus();
      }else if(!e.repeat && (k==='enter' || k===' ')){
        if(root.contains(document.activeElement))document.activeElement.click();
        else insert();
      }
    }
    return true;
  }
  function dispose(){
    disposed=true;
    if(frame!=null)cabinClock.cancel(frame);
    life.abort();
    round?.dispose();
    kiosk.remove();card.remove();root?.remove();
    if(!original)return;
    for(const [i,actor] of actors.entries()){
      setGait?.(seats[i],null);
      actor.dataset.face=original[i].face;
      for(const k of ['--arc-x','--arc-y','--arc-scale'])actor.style.removeProperty(k);
    }
    delete stageRoot.dataset.arcade;
    stageRoot.style.removeProperty('--hall-shadow');
  }
  return {invite,arrive,sit,play,finish:()=>round.finish(),key,depart,dispose,
    zoom(){if(phase==='playing')round.zoom();},get projecting(){return !!root;}};
}
