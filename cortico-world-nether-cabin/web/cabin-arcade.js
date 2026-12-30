// The arcade uses a 720 × 360 playfield. Physics and the two local players
// advance on the same clock, independently of the display refresh rate.
import {isArcade, isVersus, BERRY_GOAL, BRIDGE_ROUNDS, BRIDGE_GOAL, VOLLEY_GOAL, FISH_GOAL, CAKE_GOAL} from './cabin-parlor-data.js';
import {activities} from './cabin-arcade-games.js';
import {dt,floor,clamp,side,range,player,burst,move,steer} from './cabin-arcade-motion.js';

export function arcadeResult(g) {
  const [host,guest]=g.score;
  return {kind:g.kind,host,guest,...(g.kind==='bridge' && {pairs:g.pairs})};
}
export function arcadeOutcome({kind,host,guest,pairs}) {
  if (isVersus(kind)) return host===guest?'draw':host>guest?'host':'guest';
  if (kind==='bakery') return guest>=CAKE_GOAL?'team':'retry';
  if (kind==='fishing') return host+guest>=FISH_GOAL?'team':'retry';
  return (kind==='bridge' ? pairs>=BRIDGE_GOAL : host+guest>=BERRY_GOAL)?'team':'retry';
}

export function createArcade(kind,random=Math.random) {
  if(!isArcade(kind)) throw new RangeError('未知的木屋游戏');
  const g={kind,random,elapsed:0,remaining:0,time:0,done:false,score:[0,0],
    delay:1.65,limit:kind==='volley'?48:kind==='bridge'?27:30,effects:[],objects:[],
    players:[player(174,floor,0),player(546,floor,1)]};
  if (kind==='volley') {
    g.serve=random()<.5?0:1;
    resetBall(g);
  } else if (kind==='bridge') {
    g.players=[player(168,160,0),player(244,304,1)];
    g.pairs=0;
    g.wave=0;
    g.scroll=0;
    g.lastPair=null;
    nextPair(g);
  } else if (kind==='berries') {
    g.nextDrop=0;
    g.wave=0;
    g.streak=0;
  } else {
    g.limit=activities[kind].limit;
    activities[kind].start(g);
  }
  return g;
}

// The automatic seats predict the landing, then move under the ball.
const radius=13, net=198, gravity=512, headHeight=40, reach=24+radius;
function resetBall(g) {
  const p=g.players[g.serve];
  g.ball={x:p.x,y:p.y-124,vx:0,vy:0,spin:0,server:g.serve,rest:.64,trail:[],bias:range(g,-25,25),hits:0,lock:0};
  for (const a of g.players) {a.think=0;a.aim=a.x;}
}
function volleyBot(g,p,i) {
  const b=g.ball;
  if(p.think<=0) {
    p.think=range(g,.16,.28);
    const h=p.ground-headHeight-reach-b.y;
    const t=(Math.sqrt(Math.max(0,b.vy*b.vy+2*gravity*h))-b.vy)/gravity;
    const width=720-2*radius;
    const projected=b.x+b.vx*Math.max(0,t)-radius;
    const fold=((projected%(2*width))+2*width)%(2*width);
    const landing=radius+Math.min(fold,2*width-fold);
    const home=i===0?178:542;
    p.aim=(landing<360)===(i===0)?landing+b.bias:home;
  }
  const jump=b.vy>95 && b.y>127 && b.y<208 && Math.abs(b.x-p.x)<54 && Math.abs(b.x-360)<154;
  return steer(p,p.aim,jump);
}
function volley(g,controls) {
  const b=g.ball;
  for (const [i,p] of g.players.entries()) {
    move(p,controls[i]??volleyBot(g,p,i),i?392:32,i?688:328,205);
    p.face=side(i);
  }
  if (b.rest>0) {
    b.rest-=dt;
    const p=g.players[b.server];
    b.x=p.x;b.y=p.y-124;
    if (b.rest<=0) {
      b.vx=side(b.server)*range(g,231,293);
      b.vy=-253;
      burst(g,b.x,b.y,'gold');
    }
    return;
  }
  b.lock=Math.max(0,b.lock-dt);
  if (!b.trail.length || Math.hypot(b.x-b.trail.at(-1).x,b.y-b.trail.at(-1).y)>9) {
    b.trail.push({x:b.x,y:b.y});
    if (b.trail.length>7) b.trail.shift();
  }
  b.vy+=gravity*dt;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  b.spin+=b.vx*dt/radius*.46;
  if (b.x<radius || b.x>720-radius) {
    b.x=clamp(b.x,radius,720-radius);
    b.vx*=-.85;
  }
  if (b.y<radius+3) {b.y=radius+3;b.vy=Math.abs(b.vy)*.8;}
  const nx=b.x-360,ny=Math.min(0,b.y-net),d=Math.hypot(nx,ny);
  if (d<radius+4 && d>0) {
    const dv=(nx*b.vx+ny*b.vy)/d;
    b.x=360+nx/d*(radius+4);
    b.y=Math.max(net,b.y)+ny/d*(radius+4);
    if(dv<0) { b.vx-=1.68*dv*nx/d;b.vy-=1.68*dv*ny/d; }
  }
  for(const [i,p] of g.players.entries()){
    const dx=b.x-p.x,dy=b.y-(p.y-headHeight);
    if (b.lock || b.vy<=p.vy || dy>6 || dx*dx+dy*dy>reach*reach) continue;
    b.lock=.20;b.hits++;
    // A single estimate for each shot. Long rallies leave less time to aim.
    b.bias=range(g,-1,1)*(44+Math.min(36,b.hits*7));
    b.y=p.y-headHeight-Math.sqrt(reach*reach-dx*dx);
    const loft=p.jumped?-336:-313;
    b.vy=Math.max(loft,-Math.sqrt(2*gravity*Math.max(45,b.y-32)));
    const target=i===0?range(g,423,681):range(g,39,297);
    const t=(-b.vy+Math.sqrt(b.vy*b.vy+2*gravity*(floor-75-b.y)))/gravity;
    const rush=Math.min(90,b.hits*9);
    const deflect=dx*1.9+p.vx*.21;
    b.vx=side(i)*clamp(Math.abs(target-b.x)/t+side(i)*deflect+rush,178,442);
    p.flash=.24;
    burst(g,b.x,b.y,'hit');
    break;
  }
  if(b.y>=floor-radius){
    const winner=b.x<360?1:0;
    g.score[winner]++;
    burst(g,b.x,floor-24,'gold','+1');
    if(g.score[winner]===VOLLEY_GOAL){g.done=true;return;}
    g.serve=1-winner;
    resetBall(g);
    g.ball.rest=1.02;
  }
}

// Each row has a different height and approach time. A light counts only
// after both seats reach their half of the same pair. No inventory is spent.
function nextPair(g) {
  g.wave++;
  g.speed=176+g.wave*7;
  const firstHigh=g.random()<.5;
  g.objects=g.players.map((p,i)=>{
    const high=i===0?firstHigh:g.random()<.68?!firstHigh:firstHigh;
    return {x:710+i*range(g,16,143),y:p.ground-(high?103:32),high,
      jumpAt:range(g,.235,.39),mistake:g.random()<.075,finished:false,lit:false};
  });
}
function bridge(g,controls) {
  g.scroll+=g.speed*dt;
  for(const [i,p] of g.players.entries()){
    const orb=g.objects[i], base=i===0?168:244;
    orb.x-=g.speed*dt;
    const eta=(orb.x-p.x)/g.speed;
    const auto=steer(p,base,(orb.high!==orb.mistake)&&eta>0&&eta<orb.jumpAt);
    move(p,controls[i]??auto,base-112,base+124,150);
    p.face=1;
    if(orb.finished)continue;
    const distance=Math.hypot(p.x-orb.x,p.y-34-orb.y);
    if(distance<=32){
      orb.finished=orb.lit=true;p.flash=.27;
      burst(g,orb.x,orb.y,'gold','✦');
    } else if (orb.x<p.x-35) {
      orb.finished=true;
      burst(g,p.x,p.y-50,'miss');
    }
  }
  if(g.objects.every(o=>o.finished)){
    g.objects.forEach((o,i)=>{if(o.lit)g.score[i]++;});
    g.lastPair=g.objects.every(o=>o.lit);
    if(g.lastPair) {
      g.pairs++;
      burst(g,368,185,'link','双灯 +1');
    }
    if(g.wave===BRIDGE_ROUNDS)g.done=true;
    else nextPair(g);
  }
}

// Berry baskets. Both sides contribute to a single harvest and can sprint.
// Thorns only affect the current round, never the pets' health or backpack.
function drop(g){
  const wave=g.wave++;
  for(const [i,p] of g.players.entries()){
    const x=(i?360:0)+range(g,45,315);
    const type=g.random()<.23?'gold':'berry';
    const speed=range(g,123,170)+wave*1.5;
    const start=-range(g,8,58);
    g.objects.push({owner:i,x,y:start,speed,type,bias:range(g,-45,45),hesitate:g.random()<.22});
    if(wave>0 && g.random()<.56) {
      const thorn=x+(x<(i?540:180)?1:-1)*range(g,77,126);
      g.objects.push({owner:i,x:thorn,y:start-48,speed:speed+19,type:'thorn'});
    }
  }
  g.nextDrop+=range(g,1.38,1.78);
}
function basketBot(g,p,i){
  if(p.think<=0){
    p.think=range(g,.06,.18);
    const target=g.objects.filter(o=>o.owner===i && o.type!=='thorn' && !o.hit && o.y<236)
      .sort((a,b)=>b.y-a.y)[0];
    const danger=g.objects.find(o=>o.owner===i&&o.type==='thorn'&&!o.hit&&o.y>166&&o.y<236&&Math.abs(o.x-p.x)<42);
    if(target && (!target.hesitate||target.y>134))p.aim=target.x+target.bias;
    else if(danger)p.aim=p.x+(danger.x>p.x?-68:68);
    else p.aim=i?540:180;
  }
  return steer(p,p.aim,Math.abs(p.x-p.aim)>101);
}
function berries(g,controls){
  if(g.time>=g.nextDrop && g.time<g.limit-1.8)drop(g);
  for(const [i,p] of g.players.entries()){
    const c=controls[i]??basketBot(g,p,i);
    if(c.action&&!p.press&&!p.cool){
      p.dash=.26;p.cool=1.12;
      burst(g,p.x,p.y-17,'dash');
    }
    move(p,{...c,action:false},i?390:30,i?690:330,p.dash>0?385:184);
    p.press=!!c.action;
    if(Math.abs(p.vx)>10)p.face=Math.sign(p.vx);
  }
  for(const o of g.objects){
    const p=g.players[o.owner];
    const old=o.y;
    o.y+=o.speed*dt;
    if(o.hit || old>236 || o.y<217 || Math.abs(p.x-o.x)>38)continue;
    o.hit=true;
    const delta=o.type==='thorn'?-1:o.type==='gold'?2:1;
    g.score[o.owner]=Math.max(0,g.score[o.owner]+delta);
    g.streak=delta<0?0:g.streak+1;
    p.flash=.24;
    burst(g,o.x,o.y,delta<0?'miss':o.type,delta<0?'−1':'+'+delta);
  }
  g.objects=g.objects.filter(o=>!o.hit&&o.y<329);
}

export function advanceArcade(g,seconds,controls=[]) {
  if (g.done || !Number.isFinite(seconds) || seconds<=0) return;
  // Limit debt after system sleep. Never drop normal slow 80 ms background ticks.
  g.remaining+=Math.min(seconds,.2);
  while(g.remaining>=dt && !g.done){
    g.remaining-=dt;
    g.elapsed+=dt;
    for(const fx of g.effects)fx.age+=dt;
    if(g.effects[0]?.age>.68)g.effects=g.effects.filter(fx=>fx.age<=.68);
    if(g.elapsed<g.delay) continue;
    g.time+=dt;
    for(const p of g.players){
      p.cool=Math.max(0,p.cool-dt);p.flash=Math.max(0,p.flash-dt);
      p.dash=Math.max(0,p.dash-dt);p.think-=dt;
    }
    if(g.kind==='volley')volley(g,controls);
    else if(g.kind==='bridge')bridge(g,controls);
    else if(g.kind==='berries')berries(g,controls);
    else activities[g.kind].step(g,controls);
    if(g.time>=g.limit)g.done=true;
  }
}
