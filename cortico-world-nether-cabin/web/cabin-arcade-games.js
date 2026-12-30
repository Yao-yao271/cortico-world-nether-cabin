// All four cartridges run on the room's fixed clock. Inputs for each seat
// are optional, so a human can join or leave without changing the opponent.
import {dt,clamp,side,range,player,burst,slide,steer} from './cabin-arcade-motion.js';
import {SNOW_GOAL,CAKE_ORDERS,PAINT_COLS} from './cabin-parlor-data.js';

const edge=(p,c)=>{
  const pressed=c.action && !p.press;
  p.press=!!c.action;
  return pressed;
};
const halves=(p,c,i,speed,inset=38)=>slide(p,c,i*360+inset,i*360+360-inset,speed);

// Snowballs. A full arc takes about a second. The wind acting on a ball
// is fixed when it leaves the paw, just like the visible dotted guide.
const minSpeed=119, spread=515, gravity=826, lift=411;
export function snowArc(p,i,power,wind,t) {
  const x=p.x+side(i)*(25+(minSpeed+spread*power)*t)+wind*t*t/2;
  return {x,y:p.y-41-lift*t+gravity*t*t/2};
}
function snowStart(g){
  g.wind=range(g,-93,93);g.gust=6;
  for(const [i,p] of g.players.entries()){
    p.cool=.32+i*.41;p.power=0;p.charge=false;p.stepAt=0;p.bias=range(g,-38,38);
  }
}
function snowBot(g,p,i){
  const rival=g.players[1-i];
  if(g.time>=p.stepAt){
    p.stepAt=g.time+range(g,.92,2.65);
    p.aim=i*360+range(g,62,298);
    p.bias=range(g,-48,48);
  }
  if(p.think<=0){
    p.think=range(g,.16,.34);
    const incoming=g.objects.find(b=>b.i!==i && b.t>.56 && b.t<.78);
    if(incoming && Math.abs(incoming.landing-p.x)<47 && g.random()<.34){
      p.aim=p.x+(p.x<incoming.landing?-85:85);
    }
  }
  const target=(rival.x+clamp(rival.vx*.27,-29,29)-p.x-g.wind*.5)*side(i)-25+p.bias;
  return steer(p,p.aim,!p.cool && (!p.charge || p.power<clamp((target-minSpeed)/spread,.15,.99)));
}
function snowStep(g,controls){
  if(g.time>=g.gust){
    g.wind=range(g,-98,98);g.gust+=6;
  }
  for(const [i,p] of g.players.entries()){
    const c=controls[i]??snowBot(g,p,i);
    halves(p,c,i,155,48);
    if(edge(p,c) && !p.cool){p.power=0;p.charge=true;}
    if(!p.charge)continue;
    p.power=Math.min(1,p.power+dt/.98);
    if(c.action && p.power<1)continue;
    const power=p.power<.115?.47:p.power;
    const origin={x:p.x,y:p.y};
    const arc=t=>snowArc(origin,i,power,g.wind,t);
    g.objects.push({i,t:0,wind:g.wind,origin,power,landing:arc(1).x,...arc(0)});
    p.charge=false;p.power=0;p.cool=1.28;
    burst(g,p.x+side(i)*26,p.y-38,'snow');
  }
  for(const b of g.objects){
    b.t+=dt;
    Object.assign(b,snowArc(b.origin,b.i,b.power,b.wind,b.t));
  }
  // Opposing throws can break each other in midair.
  const [a,b]=g.objects;
  if(a && b && a.i!==b.i && Math.hypot(a.x-b.x,a.y-b.y)<19){
    burst(g,a.x,a.y,'snow','✦');
    g.objects.length=0;
  }
  for(const shot of g.objects){
    const target=g.players[1-shot.i];
    const dx=shot.x-target.x,dy=shot.y-target.y;
    if(Math.hypot(dx,dy+32)<=34){
      g.score[shot.i]++;
      burst(g,target.x,target.y-66,'snow','+1');
      target.flash=.38;shot.end=true;
      if(g.score[shot.i]>=SNOW_GOAL){g.done=true;break;}
    }else if(shot.y>=294 || shot.x>734 || shot.x< -14){
      shot.end=true;burst(g,shot.x,shot.y,'snow');
    }
  }
  g.objects=g.objects.filter(o=>!o.end);
}

// The two boats share a moving school. One catch occupies exactly one
// hook until it reaches the boat. A jellyfish tangles the line for a moment.
const fishDepths=[177,227,276,318];
function fish(g,n,enter=false){
  const dir=g.random()<.5?1:-1;
  const lane=n%4;
  // Rare fish stay in the deep water. A fleet of surface goldfish would
  // let the boats sit still and repeatedly reel in the top score.
  const type=(n===2 || n===11)?'gold':(n===4 || n===9)?'jelly':'fish';
  return {n,type,x:enter?(dir>0?-29:749):(Math.floor(n/4)+.45)*240+range(g,-70,70),
    y:fishDepths[lane],base:fishDepths[lane],phase:range(g,0,6.28),
    vx:dir*range(g,44,81)*(type==='gold'?1.24:1)};
}
function fishStart(g){
  g.objects=Array.from({length:12},(_,n)=>fish(g,n));
  g.players=[player(169,102,0),player(550,102,1)];
  for(const [i,p] of g.players.entries())p.hook={x:p.x+side(i)*19,y:124,dir:0,catch:null};
}
function fishingBot(g,p,i){
  const h=p.hook;
  if(p.think<=0){
    p.think=range(g,.12,.26);
    let best=Infinity,chosen;
    for(const f of g.objects){
      if(f.hooked || f.type==='jelly')continue;
      const eta=Math.max(0,(f.y-h.y)/145);
      const x=f.x+f.vx*eta-side(i)*19;
      if(x<i*360+35 || x>i*360+325 || (h.dir===1 && f.y<h.y-10))continue;
      const cost=Math.abs(x-p.x)+eta*25-(f.type==='gold'?43:0);
      if(cost<best){chosen=x;best=cost;}
    }
    p.aim=(chosen??(180+i*360))+range(g,-23,23);
    p.canCast=chosen!=null && Math.abs(p.aim-p.x)<52;
  }
  const avoid=h.dir===1 && g.objects.some(f=>f.type==='jelly' && f.y>h.y && f.y<h.y+35 && Math.abs(f.x-h.x)<25);
  return steer(p,p.aim,(p.canCast && !h.dir && !p.cool) || avoid);
}
function fishStep(g,controls){
  for(const f of g.objects){
    if(f.hooked)continue;
    f.x+=f.vx*dt;
    f.y=f.base+Math.sin(g.time*1.85+f.phase)*6;
    if(f.x< -32||f.x>752)f.vx*=-1;
  }
  for(const [i,p] of g.players.entries()){
    const h=p.hook,c=controls[i]??fishingBot(g,p,i);
    halves(p,c,i,h.dir?112:164,49);
    if(edge(p,c) && !p.cool) {
      if(h.dir===0)h.dir=1;
      else if(h.dir===1)h.dir=-1;
    }
    h.x=p.x+side(i)*19+Math.sin(g.time*2.8+i)*(h.y-124)*.052;
    if(h.dir===1){
      h.y+=145*dt;
      if(h.y>=331)h.dir=-1;
      for(const f of g.objects){
        if(f.hooked || Math.hypot(f.x-h.x,(f.y-h.y)*1.25)>21)continue;
        h.dir=-1;
        if(f.type==='jelly'){
          h.tangled=true;
          burst(g,h.x,h.y,'miss','！');
        }else{
          h.catch=f;f.hooked=true;
          burst(g,h.x,h.y,'splash');
        }
        break;
      }
    }else if(h.dir===-1){
      h.y=Math.max(124,h.y-dt*(h.catch?174:227));
      if(h.y===124){
        if(h.catch){
          const points=h.catch.type==='gold'?3:1;
          g.score[i]+=points;
          burst(g,p.x,p.y-65,points>1?'gold':'splash','+'+points);
          const n=h.catch.n;
          g.objects[n]=fish(g,n,true);h.catch=null;
        }
        p.cool=h.tangled?1.45:.62;
        h.dir=0;h.tangled=false;p.think=0;
      }
    }
    if(h.catch){h.catch.x=h.x;h.catch.y=h.y+5;}
  }
}

// Transfer a real ingredient to the other side of the room. Catching it
// awards a delivery, but only a properly timed oven pull makes a dessert.
export const bins=[76,180,284], ovens=[436,540,644];
export const bakeWindow=[.72,1.37], bakeDuration=1.78, flight=1.15;
function order(g){
  const old=g.order;
  const item=old?(old.item+1+Math.floor(g.random()*2))%3:Math.floor(g.random()*3);
  const oven=old?(old.oven+1+Math.floor(g.random()*2))%3:Math.floor(g.random()*3);
  g.order={number:(old?.number||0)+1,item,oven,phase:'prep',t:0,
    cookAt:range(g,.63,1.445),catchAt:range(g,.27,.74),sendAt:range(g,.43,.81)};
}
function kitchenBot(p,i,o){
  if(i===0)return steer(p,bins[o.item],o.phase==='prep' && o.t>=o.sendAt && Math.abs(p.x-bins[o.item])<23);
  const x=o.phase==='prep' && o.t<o.catchAt?p.x:ovens[o.oven];
  return steer(p,x,o.phase==='bake' && o.t>=o.cookAt);
}
function kitchenStep(g,controls){
  const o=g.order;
  o.t+=dt;
  const next=phase=>{o.phase=phase;o.t=0;};
  const [a,b]=g.players;
  const taps=g.players.map((p,i)=>{
    const c=controls[i]??kitchenBot(p,i,o);
    halves(p,c,i,193,47);
    if(Math.abs(p.vx)>12)p.face=Math.sign(p.vx);
    else p.face=side(i);
    return edge(p,c);
  });
  if(o.phase==='prep'){
    if(taps[0] && Math.abs(a.x-bins[o.item])<38){
      o.from=a.x;next('toss');burst(g,a.x+19,a.y-39,'gold');
    }else if(o.t>=2.85)next('miss');
    else if(taps[0])burst(g,bins[o.item],a.y-74,'miss','↓');
  }else if(o.phase==='toss'){
    if(o.t>=flight){
      if(Math.abs(b.x-ovens[o.oven])<39){
        g.score[0]++;next('bake');
        burst(g,b.x,b.y-52,'gold','✓');
      }else{
        next('miss');burst(g,ovens[o.oven],b.y-16,'miss');
      }
    }
  }else if(o.phase==='bake'){
    if(taps[1] || o.t>=bakeDuration){
      const ok=o.t>=bakeWindow[0] && o.t<=bakeWindow[1] && Math.abs(b.x-ovens[o.oven])<39;
      if(ok)g.score[1]++;
      next(ok?'serve':'miss');
      burst(g,ovens[o.oven],b.y-82,ok?'gold':'miss',ok?'+1':'…');
    }
  }else if(o.t>=.86){
    if(o.number===CAKE_ORDERS)g.done=true;
    else order(g);
  }
}

// A lane change has real travel time. Only landings and crossings recolor
// tiles. A contested tile is neutral until somebody steps on it again.
export const paintX=col=>48+52*col;
// Ease out the visual spacing between two nearby sprites as one changes
// floors. Scoring and the tile underneath each player use the real feet.
export function paintSeparation(p,other){
  const near=Math.max(0,42-Math.abs(p.x-other.x));
  return near*.5*Math.max(0,1-Math.abs(p.y-other.y)/84);
}
const paintY=lane=>lane?294:155;
const colAt=x=>clamp(Math.round((x-48)/52),0,PAINT_COLS-1);
function paintStart(g){
  g.tiles=Array(PAINT_COLS*2).fill(-1);
  g.star=-1;g.spawnAt=3.2;
  g.players=[player(100,paintY(0),0),player(620,paintY(1),1)];
  g.players.forEach((p,i)=>{p.lane=i;p.last=-1;p.switching=0;p.face=side(i);});
}
function paintBot(g,p,i){
  if(p.think<=0){
    p.think=range(g,.16,.36);
    let best=-Infinity;
    for(const [n,owner] of g.tiles.entries()){
      if(n!==g.star && (owner===i || n===p.last))continue;
      const lane=Number(n>=PAINT_COLS),x=paintX(n%PAINT_COLS),d=Math.abs(x-p.x);
      const value=(owner===i?0:owner<0?3:3.6)+(n===g.star?4:0)-d/110-(lane!==p.lane?1.15:0)+range(g,-.5,.5);
      if(value>best){best=value;p.aim=x;p.want=lane;}
    }
  }
  return steer(p,p.aim,!p.cool && p.lane!==p.want && !p.switching);
}
function paintStep(g,controls){
  if(g.time>=g.spawnAt){
    g.star=Math.floor(g.random()*g.tiles.length);
    g.spawnAt=g.time+range(g,4.2,5.3);
  }
  const claims=[],star=g.star;
  for(const [i,p] of g.players.entries()){
    const c=controls[i]??paintBot(g,p,i);
    slide(p,c,42,678,187);
    if(Math.abs(p.vx)>13)p.face=Math.sign(p.vx);
    if(edge(p,c) && !p.cool && !p.switching){
      p.switching=.42;p.jumped=true;p.cool=.68;p.last=-1;
    }
    if(p.switching){
      p.switching=Math.max(0,p.switching-dt);
      const k=1-p.switching/.42;
      const up=paintY(p.lane),down=paintY(1-p.lane);
      p.y=up+(down-up)*k-34*Math.sin(k*Math.PI);
      p.ground=k<.5?up:down;
      if(p.switching)continue;
      p.lane=1-p.lane;p.jumped=false;p.y=down;p.think=0;
    }
    const col=colAt(p.x),n=p.lane*PAINT_COLS+col;
    if(n===p.last && n!==star)continue;
    p.last=n;
    const bonus=n===star;
    if(bonus){burst(g,p.x,p.y-68,'gold','✦');g.star=-1;}
    if(g.tiles[n]!==i)p.flash=.18;
    for(const j of bonus?[-1,0,1]:[0]){
      if(col+j>=0 && col+j<PAINT_COLS)claims[n+j]=claims[n+j]===undefined?i:-1;
    }
  }
  claims.forEach((owner,n)=>{
    const was=g.tiles[n];
    if(was===owner)return;
    if(was>=0)g.score[was]--;
    g.tiles[n]=owner;
    if(owner>=0)g.score[owner]++;
  });
}

export const activities=Object.freeze({
  snowball:{limit:40,start:snowStart,step:snowStep},
  fishing:{limit:38,start:fishStart,step:fishStep},
  bakery:{limit:54,start:order,step:kitchenStep},
  paint:{limit:30,start:paintStart,step:paintStep},
});
