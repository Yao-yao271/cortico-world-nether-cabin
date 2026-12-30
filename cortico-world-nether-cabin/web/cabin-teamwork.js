import { cabinClock } from './cabin-clock.js';
import { createShaft } from './cabin-shaft.js';
import { createPicnic, servePicnic } from './cabin-picnic.js';
import { playRescue, showBridge } from './cabin-rescue.js';
import { bump } from './cabin-team.js';
import { isSolid } from './cabin-blocks.js';
import { playSprinklers } from './cabin-sprinklers.js';

const seats=['host','guest'];
const stopped=Symbol('pair interrupted');
const clip=n=>Math.max(0,Math.min(1,n));

// The trail owns both actors for the whole action. This clock only advances
// body positions and props. No animation finish callback grants any rewards.
export function createTeamwork(ctx,options) {
  const {jobs,state,view,walk,allowed,done}=options;
  const shaft=createShaft(view.cave);
  let current=null,showing=false;
  function syncBridge(){
    if(current?.kind==='rescue')return;
    if(showBridge(shaft,state,ctx))showing=true;
    else if(showing){shaft.remove();showing=false;}
  }
  function stop(){
    const task=current;
    if(!task)return;
    current=null;
    task.cancelFrame?.();
    for(const r of seats){
      if(jobs.get(r)!==task)continue;
      jobs.delete(r);
      ctx.stop(r);ctx.gait?.(r,null);ctx.stopNod?.(r);
      ctx.gaze(r,null);ctx.clearBubble?.(r);
      view.satchel.putAway(r);
      if(ctx.roles().includes(r))ctx.face(r,'stand');
    }
    for(const dispose of task.cleanups.reverse())dispose();
    delete ctx.root.dataset.team;
    delete ctx.root.dataset.beat;
    delete ctx.root.dataset.rescuer;
    syncBridge();
    done(task.kind,task.success);
  }
  function enter(kind,plan){
    if(current || !plan || jobs.size || !allowed() || ctx.occupied())return false;
    const task=current={kind,cleanups:[],success:false};
    const {root}=ctx;
    root.dataset.team=kind;
    root.dataset.beat='approach';
    const bodies={};
    for(const r of seats){
      jobs.set(r,task);
      ctx.stopNod?.(r);ctx.clearBubble?.(r);
      view.satchel.putAway(r);
      bodies[r]=root.querySelector('.cabin-pet[data-role="'+r+'"] .cabin-pet-body');
    }
    const cleanup=fn=>task.cleanups.push(fn);
    cleanup(()=>{
      for(const body of Object.values(bodies)){
        body?.style.removeProperty('rotate');
        body?.style.removeProperty('scale');
        body?.style.removeProperty('translate');
      }
    });
    const valid=()=>current===task && allowed();
    function check(){
      if(!valid())throw stopped;
    }
    // Awaited walking is aborted by ctx.stop in exactly the same way as
    // normal gathering. Never let a stale continuation release a new job.
    async function meet(orders){
      const results=await Promise.all(orders.map(([r,x,limit=2300])=>{
        const f=ctx.field(),c=f.xToCol(x);
        if(!ctx.canReach(r,c,0))return false;
        return walk(r,c,{limit,xOffset:x-f.colToX(c),avoidCols:[]});
      }));
      check();
      if(!results.every(Boolean))throw stopped;
    }
    function beat(label,ms,draw=()=>{}){
      check();
      root.dataset.beat=label;
      const low=ctx.reduced();
      const duration=low?Math.min(ms,340):ms;
      let last=ctx.now(),elapsed=0,frame;
      return new Promise((resolve,reject)=>{
        task.cancelFrame=()=>{cabinClock.cancel(frame);reject(stopped);};
        const advance=time=>{
          try{
            check();
            elapsed+=cabinClock.delta(time-last);
            last=time;
            const t=clip(elapsed/duration);
            if(!low || !elapsed || t===1)draw(low?1:t);
            if(t<1){frame=cabinClock.request(advance);return;}
            task.cancelFrame=null;
            resolve();
          }catch(error){reject(error);}
        };
        advance(last);
      });
    }
    function pose(role,angle=0,compress=0,dx=0,dy=0){
      const body=bodies[role];
      if(!body || ctx.reduced() || cabinClock.background)return;
      body.style.rotate=angle+'deg';
      body.style.scale=(1+compress*.62)+' '+(1-compress);
      body.style.translate=dx+'px '+dy+'px';
    }
    function prop(id,size,half=0){
      const n=view.prop(id);
      n.style.width=n.style.height=size+'px';
      if(half)n.style.clipPath=half<0?'inset(0 50% 0 0)':'inset(0 0 0 50%)';
      cleanup(()=>n.remove());
      n.hidden=true;
      return (from,to,t,arc=0,turn=0)=>{
        n.hidden=t<0 || t>=1 || ctx.reduced() || cabinClock.background;
        if(n.hidden)return;
        n.style.left=(from.x+(to.x-from.x)*t-size*(.5+.23*half))+'px';
        n.style.top=(from.y+(to.y-from.y)*t-size*.5-4*t*(1-t)*arc)+'px';
        n.style.rotate=t*turn+'deg';
      };
    }
    const kit={...options,ctx,meet,check,beat,pose,prop,cleanup,shaft};
    const perform={rescue:playRescue,mining:mineTogether,picnic:cook,water:playSprinklers}[kind];
    void perform(kit,plan).then(ok=>{task.success=ok;}).catch(err=>{
      if(err!==stopped)throw err;
    }).finally(()=>{if(current===task)stop();});
    return true;
  }
  return {get active(){return current;},enter,stop,syncBridge,
    close(){stop();shaft.remove();}};
}

async function mineTogether({ctx,state,view,meet,beat,pose,check,equip,hitSeam},{target,pick}){
  const field=ctx.field(),x=target.x*field.width,gap=field.cellSize*1.74;
  const order=seats.toSorted((a,b)=>ctx.point(a).x-ctx.point(b).x);
  await meet([[order[0],x-gap],[order[1],x+gap]]);
  check();
  const first=(state.mine.runs+state.mine.depth)%2;
  const pair=[order[first],order[1-first]];
  for(const r of pair){
    ctx.turn(r,x);
    ctx.gaze(r,{x:Math.sign(x-ctx.point(r).x),y:.45});
    if(pick)equip(r,'pick');
  }
  await beat('ready',660,t=>{
    for(const r of pair)pose(r,Math.sign(x-ctx.point(r).x)*-9*t,.08*t);
  });
  for(const [i,r] of pair.entries()){
    const dir=Math.sign(x-ctx.point(r).x);
    if(!ctx.reduced() && !cabinClock.background)view.action('vein',340,ctx.hand(r),pick?'pick':null,dir);
    await beat(i?'follow':'strike',260,t=>pose(r,dir*(-9+26*t),.08+.12*t,dir*t*6));
    check();
    const result=hitSeam(r,target,true);
    if(!result.ok)return false;
    await beat('recoil',410,t=>pose(r,dir*17*(1-t),.2*(1-t),dir*(1-t)*6));
    if(result.reward)break;
  }
  for(const r of pair){
    ctx.clearBubble?.(r);
    ctx.gaze(r,{x:Math.sign(x-ctx.point(r).x),y:-.2});
    ctx.face(r,'happy');
  }
  await beat('nod',650,t=>{
    for(const [i,r] of pair.entries())pose(r,0,.13*Math.sin(Math.PI*clip(t*1.48-i*.44)));
  });
  return true;
}

// Find a clear, reachable space between the two seats. Do not remove or
// overwrite furnishings in order to run a cooking animation.
function kitchen(ctx,baker,helper){
  const f=ctx.field(),unit=f.cellSize;
  const side=ctx.point(baker).x<=ctx.point(helper).x?1:-1;
  const clear=col=>[0,1].every(row=>{
    const block=f.at(col,row);
    return !isSolid(block) && !['bed','cushion'].includes(block?.type);
  });
  for(const gap of [3,2]){
    const sites=[];
    for(let c=gap;c<f.cols-gap;c++){
      let ok=true;
      for(let i=c-gap;i<=c+gap;i++)if(!clear(i)){ok=false;break;}
      if(ok)sites.push(c);
    }
    sites.sort((a,b)=>Math.abs(f.colToX(a)-f.width*.5)-Math.abs(f.colToX(b)-f.width*.5));
    const center=sites.find(c=>ctx.canReach(baker,c-side*gap,0) && ctx.canReach(helper,c+side*gap,0));
    if(center===undefined)continue;
    const x=f.colToX(center);
    return {side,x,ground:f.tierTopY(-1),size:Math.min(102,unit*(gap===3?2.42:1.87)),
      spots:[[baker,x-side*gap*unit],[helper,x+side*gap*unit]]};
  }
  return null;
}

async function cook({ctx,view,state,meet,check,beat,pose,prop,cleanup,equip,changed},plan){
  const {baker,helper,ingredients}=plan;
  const place=kitchen(ctx,baker,helper);
  if(!place)return false;
  const {side,x,ground,size,spots}=place;
  await meet(spots);
  check();
  const stove=createPicnic(ctx.root);
  cleanup(stove.remove);
  const draw=(phase,t)=>stove.draw({x,ground,size,phase,t,side,reduced:ctx.reduced()});
  const lookAtOven=()=>{
    for(const r of seats){
      ctx.turn(r,x);ctx.gaze(r,{x:r===baker?side:-side,y:.2});
    }
  };
  lookAtOven();
  await beat('set',760,t=>{
    draw('set',t);
    pose(baker,side*15*Math.sin(t*Math.PI),.13*Math.sin(t*Math.PI));
  });
  ctx.sound('blockPlace',{x});
  const flour=[baker,helper].flatMap(r=>Array(ingredients[r].wheat).fill(r));
  const berry=ingredients[baker].berry?baker:helper;
  for(const r of new Set(flour))equip(r,'wheat',true);
  await beat('ingredients',650,t=>draw('set',1));
  for(const r of seats)view.satchel.putAway(r);
  const stalks=flour.map(r=>({hand:ctx.hand(r),move:prop('wheat',size*.48)}));
  const board={x,y:ground-size*.84};
  ctx.sound('itemPop',{x});
  await beat('flour',610,t=>{
    draw('mix',t*.18);
    stalks.forEach(({hand,move},i)=>move(hand,board,(t-.22*i)/.78,size*.52,side*(i?130:-140)));
  });
  equip(berry,'berry',true);
  await beat('knead',830,t=>{
    draw('mix',.18+t*.34);
    const press=Math.sin(t*2*Math.PI)**2;
    pose(baker,side*14*press,.14*press,side*size*.12*press);
  });
  view.satchel.putAway(berry);
  const fruit=prop('berry',size*.38),hand=ctx.hand(berry);
  await beat('berry',760,t=>{
    draw('mix',.52+t*.48);
    fruit(hand,board,t/.58,size*.72,240);
    pose(berry,(berry===baker?side:-side)*12*Math.sin(Math.PI*t),.1*Math.sin(Math.PI*t));
  });
  ctx.sound('flower',{x});
  // They lean in together, then recoil at different times from the hot puff.
  await beat('bake',2280,t=>{
    draw('bake',t);
    for(const [i,r] of [baker,helper].entries()){
      const d=i?-side:side,lean=Math.sin(Math.PI*clip(t*1.45));
      const recoil=Math.sin(Math.PI*clip((t-.61-i*.085)*4));
      pose(r,d*(13*lean-15*recoil),.08*lean-.08*recoil,d*size*(.14*lean-.09*recoil),-size*.14*recoil);
    }
  });
  ctx.sound('craftSuccess',{x});
  for(const r of seats){ctx.face(r,'happy');ctx.gaze(r,{x:r===baker?side:-side,y:-.6});}
  await beat('share',1080,t=>draw('share',t));
  const portions=spots.map(([r],i)=>{
    const d=i?side:-side;
    return {r,start:{x:x+d*.27*size,y:ground-.99*size},hand:ctx.hand(r),move:prop('pie',size*.66,d)};
  });
  await beat('serve',620,t=>{
    draw('tidy',t*.14);
    for(const p of portions)p.move(p.start,p.hand,t,size*.32);
  });
  check();
  if(!servePicnic(state,plan))return false;
  state.team.meals=bump(state.team.meals);
  changed();
  ctx.sound('cake',{x});
  for(const r of seats){
    ctx.gaze(r,null);ctx.face(r,'love');ctx.spark(ctx.hand(r),'♥','#ff8196',3);
  }
  await beat('tidy',1180,t=>{
    draw('tidy',.14+.86*t);
    for(const [i,r] of seats.entries()){
      const chew=Math.sin(Math.PI*2*clip(t*1.3-i*.14))**2;
      pose(r,(i?1:-1)*5*chew,.1*chew);
    }
  });
  return true;
}
