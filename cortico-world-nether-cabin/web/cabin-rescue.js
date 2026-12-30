import { seamAt } from './cabin-mine.js';
import { registerFall,finishBridge } from './cabin-team.js';
import { exert,land } from './cabin-packs.js';
import { lifeline, rungCount } from './cabin-shaft.js';

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=t=>t*t*(3-2*t);
const arch=t=>4*t*(1-t);
const mix=(a,b,t)=>a+(b-a)*t;
const fromGround=(ctx,s,index)=>{
  const f=ctx.field(),level=s.mine.depth,x=seamAt(s.mine,index).x*f.width;
  const h=Math.max(ctx.petHeight('host'),ctx.petHeight('guest'));
  const width=Math.min(h*2.65,.295*f.width);
  return {x,ground:f.height-f.floor,width,depth:Math.min(h*2.55,f.height*.36),
    level,side:x>f.width*.5?-1:1,reduced:ctx.reduced()};
};

// The boardwalk is a consequence of the two actors' work. Keep it on the
// original seam until the lift opens a new mine, including after a reload.
export function showBridge(shaft,state,ctx) {
  const incident=state.team.incident;
  if(state.scene!=='mine' || !incident?.repaired || incident.run!==state.mine.runs ||
     seamAt(state.mine,incident.index)?.level!==state.mine.depth)return false;
  shaft.draw({...fromGround(ctx,state,incident.index),side:incident.side,open:1,brace:1,ladder:1,climb:1,bridge:1});
  return true;
}

export async function playRescue(kit,plan){
  const {state,ctx,meet,check,pose,prop,beat,shaft,cleanup,equip,view,changed}=kit;
  const {role:miner,helper,timber,index}=plan;
  const field=ctx.field(),h=ctx.petHeight(miner);
  const pit=fromGround(ctx,state,index);
  const {x,ground,width,depth,reduced}=pit;
  // For a central seam, run in from whichever side the other miner is on.
  const dir=pit.side=Math.abs(x-field.width*.5)<.05*field.width ?
    (ctx.point(helper).x<x?-1:1) : pit.side;
  ctx.root.dataset.rescuer=helper;
  const lip=x+dir*(width*.5+h*.48),rail=x+dir*width*.16;
  const start=clamp(lip+dir*h*1.46,h*.55,field.width-h*.55);
  const rally=x+dir*width*.27;
  const rest=x-dir*width*.12;
  const zoom=clamp(Math.min(.137*field.height,.125*field.width)/h,1,2.05);
  const cameraDrop=Math.min(.37*field.height,depth*zoom);
  const offset=clamp(field.width*.5-x*zoom,field.width*(1-zoom),0);
  await meet([[miner,x],[helper,start]]);
  check();
  // Transform the cave, and place the two actual, already-mounted actors at
  // their projected positions. Bubbles, grips and hit testing follow them.
  let z=1,cam=0,sx=0,walkX=x,runnerX=start;
  const top=()=>ground-cameraDrop*cam;
  const screen=a=>a*z+sx;
  const set=(r,a,y,facing,airborne=false)=>ctx.place(r,screen(a),top()+y*z,facing,{airborne});
  function camera(near,down){
    const size=mix(1,zoom,near);
    sx=offset*near;
    cam=down;
    if(size!==z){z=size;ctx.zoom(z);}
    ctx.root.style.setProperty('--mine-shift',(top()-ground)+'px');
    view.cave.style.transformOrigin='0 0';
    view.cave.style.transform='translate('+sx+'px,'+(top()-ground*z)+'px) scale('+z+')';
  }
  function draw(values={}){
    Object.assign(pit,values);
    shaft.draw(pit);
  }
  cleanup(()=>{
    ctx.root.style.removeProperty('--mine-shift');
    view.cave.style.removeProperty('transform');
    view.cave.style.removeProperty('transform-origin');
    ctx.zoom(1);
    shaft.remove();
    // Cancelling, recalling or switching to solo is always safe, including
    // halfway down the shaft. Do not leave a hidden rig in mid-air.
    for(const [r,a,d] of [[miner,walkX,dir],[helper,runnerX,-dir]]){
      if(ctx.roles().includes(r) && !ctx.dragging(r))ctx.place(r,a,ground,d,{airborne:false});
    }
  });
  const pair=(a,y,b,air=false)=>{
    walkX=a;runnerX=b;
    set(miner,a,y,dir,air);set(helper,b,0,-dir);
  };
  const look=(r,x,y)=>ctx.gaze(r,{x,y});
  ctx.sound('blockCrack',{x});
  look(miner,0,1);
  await beat('crack',1040,t=>{
    camera(ease(t),0);
    pair(x,0,start);
    draw({crack:clamp(t*1.25),shake:arch(t)});
    pose(miner,-dir*7*arch(t),.09*arch(t));
  });
  ctx.face(miner,'surprised');
  look(helper,-dir,.22);
  ctx.sound('sandFall',ctx.point(miner));
  await beat('fall',710,t=>{
    const a=clamp((t-.095)/.905);
    const y=depth*a*a;
    camera(1,ease(clamp(t*1.13)));
    pair(mix(x,rest,a),y,start,true);
    draw({open:t,shake:1-t});
    pose(miner,dir*19*Math.sin(a*Math.PI),-.13*arch(a));
    pose(helper,-dir*8*arch(a),.07*arch(a));
  });
  check();
  if(!registerFall(state,plan,dir))return false;
  const lost=land(state[miner],4);
  changed();
  ctx.sound('touchdown',ctx.point(miner));
  if(lost)ctx.spark(ctx.point(miner),'−'+lost,'#ff7366',2);
  ctx.face(miner,'sad');ctx.face(helper,'surprised');
  look(miner,dir,-1);look(helper,-dir,1);
  await beat('notice',580,t=>{
    const hop=arch(clamp((t-.13)*1.27));
    set(miner,rest,depth,dir);set(helper,start,-.24*h*hop,-dir,hop>0);
    pose(miner,-dir*7*(1-t),.24*(1-t)**2);
    pose(helper,dir*10*hop,-.05*hop);
  });
  // A failed little jump makes the need for the ladder visible even muted.
  ctx.gait?.(helper,'run');
  ctx.sound('jump',ctx.point(miner));
  await beat('dash',850,t=>{
    const leap=arch(clamp(t/.8));
    pair(rest,depth-h*.56*leap,mix(start,lip,ease(t)),leap>0);
    pose(miner,dir*8*leap,-.09*leap+.11*arch(clamp((t-.78)/.22)));
    pose(helper,-dir*10*arch(t));
  });
  ctx.gait?.(helper,null);
  await beat('peek',610,t=>{
    pose(helper,-dir*17*arch(t),.15*arch(t),-dir*h*z*.15*arch(t));
    pose(miner);
  });
  ctx.face(helper,'stand');
  // The lower miner can throw up wood. With empty backpacks they unhook
  // the mine's emergency ladder and use the broken rail as a temporary strut.
  const source=timber || helper;
  equip(source,timber?'wood':'ladder',true);
  await beat('supply',770,t=>pose(source,(source===miner?1:-1)*dir*7*arch(t),.09*arch(t)));
  view.satchel.putAway(source);
  if(timber===miner){
    const plank=prop('wood',clamp(h*z*.45,30,58)),a=ctx.hand(miner),b=ctx.hand(helper);
    look(helper,-dir,-.45);
    ctx.sound('itemPop',a);
    await beat('relay',770,t=>{
      plank(a,b,t,h*z*1.08,dir*360);
      pose(miner,dir*13*arch(clamp(t*1.7)));
      pose(helper,dir*9*arch(clamp((t-.7)/.3)),.16*arch(clamp((t-.7)/.3)));
    });
    ctx.sound('blockPickup',b);
  }
  look(helper,-dir,.72);
  if(timber)equip(helper,'ladder',false);
  const brace=prop(timber?'wood':'ladder',clamp(h*z*.42,26,62));
  const hook={x:screen(lip-dir*h*.46),y:top()-.1*h*z};
  ctx.sound('craftSuccess',ctx.point(helper));
  await beat('brace',950,t=>{
    const nod=Math.sin(2*Math.PI*t)**2;
    pose(helper,-dir*17*nod,.14*nod,-dir*h*z*.12*nod);
    brace(ctx.hand(helper),hook,t/.46,h*z*.28,-dir*45);
    draw({brace:clamp((t-.2)/.8)});
  });
  ctx.sound('blockPlace',hook);
  let rung=0;
  await beat('ladder',1930,t=>{
    const reach=ease(t);
    draw({ladder:reach});
    if(Math.floor(reach*4)>rung){rung++;ctx.sound('leverClick',hook);}
    pose(helper,-dir*(6+8*Math.sin(t*4*Math.PI)**2),.08*arch(t));
    look(miner,dir,-1+reach);
  });
  ctx.face(miner,'happy');
  const toFoot=rail-dir*h*.09;
  const line=lifeline(ctx.root,h*z);
  cleanup(line.remove);
  const grip=r=>{
    const hand=ctx.hand(r),p=ctx.point(r);
    return {x:hand.x+(r===helper?-dir:dir)*h*z*.035,y:p.y-h*z*.27};
  };
  const tether=(sag,t=1)=>line.draw(grip(helper),grip(miner),sag,t);
  look(miner,dir,-.95);
  await beat('grab',640,t=>{
    pair(mix(rest,toFoot,ease(t)),depth-h*.24*arch(t),lip,true);
    pose(helper,-dir*(6+8*t),t*.07);
    tether(.47-.29*t,t);
  });
  // Pause on each rung; the upper pet counters the weight. Leave one
  // rung at the top for a separate pull over the lip.
  const rungs=rungCount(width,depth);
  const steps=Math.max(2,rungs-2);
  const last=depth*(rungs-steps+.5)/rungs;
  const heightAt=n=>n===0?depth:depth*(1-(n-.5)/rungs);
  ctx.gait?.(miner,'walk');
  let step=0;
  const ascend=t=>{
    const p=t*steps,k=Math.floor(p),u=p-k;
    const progress=(k+ease(u))/steps;
    const sway=Math.sin(Math.PI*p);
    pair(mix(toFoot,rail,progress)+h*sway*.045,mix(heightAt(k),heightAt(k+1),ease(u)),lip,true);
    draw({climb:progress*.88});
    if(k>step){step=k;if(k%2)ctx.sound('climb',ctx.point(miner));}
    pose(miner,dir*6*sway,.05*arch(u));
    pose(helper,-dir*(14-9*arch(u)),.07+.03*arch(u));
    look(helper,-dir,1-.72*progress);
    tether(.13+.06*arch(u));
  };
  const stop=Math.ceil(steps*.55)/steps;
  await beat('climb',1480,t=>ascend(stop*t));
  // A missed foothold tightens the line before the upper partner leans
  // back. On the next pull the climber finds the same rung again.
  const ledge=heightAt(Math.ceil(steps*.55));
  ctx.gait?.(miner,null);ctx.face(miner,'surprised');
  ctx.sound('leverClick',hook);
  await beat('hold',870,t=>{
    const slip=t<.31?(t/.31)**2:1-ease(clamp((t-.4)/.6));
    const pull=arch(clamp((t-.2)/.8));
    pair(mix(toFoot,rail,stop)-dir*.16*h*slip,ledge+h*.34*slip,lip+dir*.09*h*pull,true);
    pose(miner,dir*14*slip,-.09*slip);
    pose(helper,dir*(-14+34*pull),.06+.13*pull);
    draw({climb:stop*.88-.12*slip});
    tether(.13*(1-Math.max(slip,pull)));
  });
  ctx.face(miner,'stand');ctx.gait?.(miner,'walk');
  await beat('heave',1240,t=>ascend(stop+(1-stop)*t));
  ctx.gait?.(miner,null);
  ctx.sound('jump',ctx.point(miner));
  await beat('pull',760,t=>{
    const push=clamp(t/.84),reach=arch(clamp(t/.7));
    pair(mix(rail,rally,ease(push)),last*(1-push)-.67*h*arch(push),lip,push<1);
    draw({climb:mix(.88,1,t),bridge:clamp((t-.22)*2)*.48});
    const heel=arch(clamp((t-.82)/.18));
    pose(miner,-dir*17*arch(push),.19*heel);
    pose(helper,dir*mix(-14,10,reach),.13*reach,-dir*h*z*.15*reach);
    tether(.06,clamp((1-t)/.37));
  });
  line.remove();
  ctx.face(helper,'happy');look(miner,dir,0);look(helper,-dir,0);
  ctx.sound('blockPlace',hook);
  await beat('mend',1000,t=>{
    const hammer=Math.sin(t*Math.PI*3)**2;
    draw({bridge:.48+.52*t});
    pose(miner,-dir*6*hammer,.09*hammer);
    pose(helper,-dir*12*hammer,.12*hammer);
  });
  check();
  if(!finishBridge(state,plan))return false;
  exert(state[helper],8);
  changed();
  ctx.sound('craftSuccess',ctx.point(helper));
  ctx.face(miner,'love');ctx.face(helper,'wink');
  for(const r of [miner,helper])ctx.spark(ctx.hand(r),'♥','#ff7c90',3);
  await beat('together',970,t=>{
    const bump=arch(clamp(t*1.34));
    pair(rally-dir*width*.35*ease(t),-.22*h*bump,lip,bump>0);
    pose(helper,-dir*9*bump,.14*bump);
  });
  const end=walkX;
  await beat('safe',850,t=>{
    camera(1-ease(t),1-ease(t));
    pair(end,0,lip);
  });
  return true;
}
