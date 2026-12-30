import { paintCan, workFarm } from './cabin-farm.js';
import { exert } from './cabin-packs.js';
import { isSolid } from './cabin-blocks.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const bump=t=>Math.sin(Math.PI*clamp(t));
const arc=t=>4*t*(1-t);

// Follow real hand and ground coordinates. Drops travel independently, so
// the first jet splashes a face; the return shot falls under a well-timed hop.
function spray(ctx,from,to,cleanup){
  const sign=Math.sign(ctx.point(to).x-ctx.point(from).x);
  const h=ctx.petHeight(from),size=h*.54;
  const layer=ctx.el(ctx.effects,'div','farm-spray');
  cleanup(()=>layer.remove());
  const can=ctx.el(layer,'canvas','');
  paintCan(can);
  const grip=ctx.hand(from),feet=ctx.point(to);
  const start={x:grip.x+sign*size*.74,y:grip.y};
  const drops=Array.from({length:22},(_,i)=>{
    const n=ctx.el(layer,'i','');
    const radius=Math.max(3,Math.round(h*(.055+.013*(i%4))));
    n.style.width=radius+'px';n.style.height=Math.round(radius*1.2)+'px';
    return n;
  });
  Object.assign(can.style,{width:size+'px',height:size*.72+'px',
    left:grip.x-size*.76+'px',top:grip.y-size*.38+'px',transformOrigin:'76% 53%'});
  return (p,miss)=>{
    if(ctx.reduced()) {layer.hidden=true;return;}
    can.style.transform='scaleX('+(-sign)+') rotate('+Math.round(15-50*bump(p*1.22))+'deg)';
    can.style.opacity=String(clamp(Math.min(p*10,(.84-p)*8)));
    for(const [i,n] of drops.entries()){
      const t=(p-.13-.013*i)/.42;
      n.hidden=t<0 || t>=1.45;
      if(n.hidden)continue;
      const f=clamp(t),scatter=clamp((t-1)/.45);
      const u=(i*17%23)/23-.5;
      const dest=feet.y-h*(miss?.08:.64+u*.35);
      const x=start.x+(feet.x-start.x+u*h*.61)*f+u*h*1.27*scatter;
      const y=start.y+(dest-start.y)*f-h*(.55+.2*u)*arc(f)-h*.22*arc(scatter)+h*scatter*scatter*(miss?.06:.65);
      n.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
      n.style.opacity=String(1-scatter);
    }
  };
}

export async function playSprinklers(kit,target){
  const {ctx,state,meet,check,beat,pose,cleanup,equip,view,changed}=kit;
  const field=ctx.field(),x=(1+target.x)*field.viewWidth,ground=field.tierTopY(-1);
  const gap=Math.min(.122*field.viewWidth,field.cellSize*2.65);
  const roles=['host','guest'].sort((a,b)=>ctx.point(a).x-ctx.point(b).x);
  const first=state.mine.runs%4===0?0:1;
  const waterer=roles[first],friend=roles[1-first];
  const dir=first?-1:1;
  for(const side of [-1,1]){
    const col=field.xToCol(x+side*gap);
    for(let row=0;row<4;row++)if(isSolid(field.at(col,row)))return false;
  }
  await meet([[waterer,x-dir*gap],[friend,x+dir*gap]]);
  check();
  for(const r of roles){ctx.turn(r,x);ctx.gaze(r,{x:r===waterer?dir:-dir,y:1});}
  equip(waterer,'water',false);
  await beat('pour',520);
  check();
  const result=workFarm(state.farm,target.id,state[waterer].bag);
  if(!result.ok)return false; // Rain may have reached the bed first.
  exert(state[waterer],result.effort);
  changed();
  ctx.sound('flower',{x});
  view.farm.effect(target.id,ctx.hand(waterer),ctx.effects);
  await beat('soak',930,t=>pose(waterer,dir*14*bump(t),.1*bump(t)));
  ctx.face(waterer,'wink');ctx.gaze(waterer,{x:dir,y:0});
  const outgoing=spray(ctx,waterer,friend,cleanup);
  ctx.sound('itemPop',ctx.point(waterer));
  let wet=false;
  await beat('splash',1280,t=>{
    outgoing(t,false);
    const flinch=bump((t-.55)*2.4);
    if(t>=.55 && !wet){
      wet=true;ctx.face(friend,'surprised');ctx.gaze(friend,{x:-dir,y:-.4});
      ctx.sound('slimeBounce',ctx.point(friend));
    }
    pose(waterer,dir*13*bump(t*1.6),.1*bump(t*1.6));
    pose(friend,dir*18*flinch,.15*flinch,dir*8*flinch);
  });
  ctx.face(friend,'sad');
  await beat('shake',880,t=>pose(friend,12*Math.sin(t*6*Math.PI)*bump(t),.07*bump(t)));
  ctx.face(friend,'wink');ctx.face(waterer,'surprised');
  equip(friend,'water',false);
  await beat('revenge',770,t=>{
    pose(friend,dir*12*bump(t),.18*bump(t));
    ctx.gaze(waterer,{x:dir,y:.4*bump(t)});
  });
  const back=spray(ctx,friend,waterer,cleanup);
  const a=ctx.point(waterer).x;
  cleanup(()=>{
    if(ctx.roles().includes(waterer) && !ctx.dragging(waterer))
      ctx.place(waterer,a,ground,dir,{airborne:false});
  });
  let jumped=false;
  await beat('dodge',1350,t=>{
    back(t,true);
    const u=clamp((t-.34)/.59);
    if(u && !jumped){jumped=true;ctx.sound('jump',ctx.point(waterer));}
    ctx.place(waterer,a,ground-field.cellSize*1.8*arc(u),dir,{airborne:u>0 && u<1});
    pose(waterer,-dir*14*arc(u),-.09*arc(u)+.12*bump((t-.9)*10));
    pose(friend,-dir*13*bump(t*1.6),.12*bump(t*1.6));
    ctx.gaze(friend,{x:-dir,y:-arc(u)});
  });
  for(const r of roles){ctx.face(r,'happy');ctx.gaze(r,null);}
  await beat('giggle',1070,t=>{
    for(const [i,r] of roles.entries())pose(r,0,.14*Math.sin(2*Math.PI*clamp(t*1.25-.24*i))**2);
  });
  return true;
}
