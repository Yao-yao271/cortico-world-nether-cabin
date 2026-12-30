// A project belongs to the room. Only deposited materials and completed tools
// survive a pause. Turns, nicknames, routes and provisional tiles never go on disk.
import { findHomestead, siteProblem, buildPiece, discardBuild, finishBuild, houseSteps, HOUSE_STYLES } from './cabin-homestead-plan.js';
import { PLACES, planOf, planLabel } from './cabin-council.js';
import { isSolid } from './cabin-blocks.js';
import { cabinClock } from './cabin-clock.js';
import { deposit } from './cabin-packs.js';

const tools = {
  axe:  {wood:2,stone:1,label:'石斧'},
  pick: {wood:2,stone:2,label:'石镐'},
};
const materials=['wood','stone'];
const woodTile=step=>['log','oak','door'].includes(step.type);
export function materialCost(steps) {
  const wood=steps.filter(woodTile).length;
  return {wood,stone:steps.length-wood};
}

// Re-evaluate the shortfall after each delivery. A resumed project need not
// repeat scouting harvests or spend anything on a tool it already has.
function toolCost(stock) {
  const need={wood:0,stone:0};
  for (const [id,recipe] of Object.entries(tools)) if (!stock[id]) {
    for (const m of materials) need[m]+=recipe[m];
  }
  return need;
}
export function nextJob(stock,cost) {
  const need=toolCost(stock);
  const missing=Object.keys(tools).filter(tool=>!stock[tool]);
  if (missing.length && materials.every(m=>stock[m]>=need[m])) return {type:'craft',tool:missing[0]};
  const type=missing.length ? 'collect':'harvest';
  const tasks=[];
  for (const kind of materials) {
    const left=(missing.length ? need:cost)[kind]-stock[kind];
    if (left>0) tasks.push({kind,count:Math.min(left,missing.length ? 4 : kind==='wood' ? 11:7),last:!missing.length && left<=(kind==='wood'?11:7)});
  }
  return tasks.length ? {type,tasks} : {type:'build'};
}

// The two foraging patches sit on open ground, never on top of a player's blocks.
// Prefer the outer edges of the plot, shortening the walk in a smaller clearing.
function patches(ctx,left,actors) {
  const f=ctx.field, result={};
  for (const [i,kind] of materials.entries()) {
    const dir=i ? 1:-1, role=actors[i] || actors[0];
    for (const distance of [6,5,4,3]) {
      const col=left+3+distance*dir, stand=col-dir;
      if (!f.inside(col,2) || f.colToX(col)+f.cellSize*.5>f.width-f.portalRightReserve) continue;
      if (f.buildLeftPx && f.colToX(col)-f.cellSize*.5<f.buildLeftPx) continue;
      if ([0,1,2].some(r=>f.at(col,r) || f.at(col,r,'bg')) || f.at(stand,0) || isSolid(f.at(stand,1))) continue;
      if (ctx.canReach(role,stand,0)) { result[kind]={col,row:0,stand};break; }
    }
    if (!result[kind]) return;
  }
  return result;
}

// Gathering and crafting need a reachable bench, not a vacant house plot.
function worksite(ctx,actors,travel) {
  const f=ctx.field;
  const centers=Array.from({length:f.cols},(_,i)=>i).sort((a,b)=>
    Math.abs(f.colToX(a)-(f.viewWidth||f.width)/2)-Math.abs(f.colToX(b)-(f.viewWidth||f.width)/2));
  for (const center of centers) {
    if (center<1 || !f.inside(center+1,1) ||
        (f.buildLeftPx && f.colToX(center-1)-f.cellSize*.5<f.buildLeftPx) ||
        f.colToX(center+1)+f.cellSize*.5>f.width-f.portalRightReserve ||
        [center-1,center,center+1].some(c=>f.at(c,0) || isSolid(f.at(c,1)))) continue;
    if (!ctx.canReach(actors[0],center-1,0) || !ctx.canReach(actors.at(-1),center+1,0)) continue;
    const spots=travel && patches(ctx,center-3,actors);
    if (!travel || spots) return {center,spots};
  }
}

export function createHomestead(ctx,saved={}) {
  const {field,point,face,turn,sound}=ctx;
  const stock={wood:0,stone:0,axe:false,pick:false,paused:false,complete:false,...saved};
  let current, delivered;
  const names=(job,kind)=>ctx.name(job.workers[kind]);
  const joint=job=>job.actors.length===2 ? '一起':'';
  const facing=(role,dir)=>turn(role,point(role).x+dir*field.cellSize);
  function status(job,phase,title,detail) {
    job.phase=phase==='explore' ? 'plan':phase;
    const cost=(job.errand || stock.axe && stock.pick) ? job.cost:toolCost(stock);
    ctx.status({phase,title,detail,stock,cost,placed:job.pieces.length,total:job.steps.length,auto:job.auto,
      errand:job.errand});
  }
  function stop(paused=true,message='') {
    const job=current;
    if (!job) return;
    current=null;
    ctx.cancel(job.timer);
    job.meeting?.abort();
    if (job.frame!=null) cabinClock.cancel(job.frame);
    job.view?.clear();
    if (job.pieces.length) {
      discardBuild(field,job.pieces);
      ctx.render();
    }
    ctx.project([]);
    for (const r of job.actors) ctx.release(r);
    stock.paused=job.errand ? !stock.complete : paused || !!job.meeting && !stock.plan;
    ctx.status(null);
    ctx.end();
    if (message) ctx.notice(message);
  }
  function valid(job) {
    return current===job && !ctx.blocked() &&
      job.actors.every(r=>ctx.roles().includes(r) && !ctx.dragging(r));
  }
  function abort(job) {
    if (job===current) stop(true,'暂时走不过去，已保留材料和工具。清出通道后按 H 继续。');
  }

  // A walk completes on an actual arrival receipt, never on a guessed travel time.
  function advance(job) {
    if (current!==job) return;
    if (!valid(job)) return stop(false);
    ctx.cancel(job.timer);
    const {done,value}=job.sequence.next();
    if (done) return;
    if (typeof value==='number') {
      job.timer=ctx.later(()=>advance(job),value);
      return;
    }
    const pending=job.pending=new Set(value.map(m=>m.role));
    job.timer=ctx.later(()=>abort(job),15500);
    for (const {role,col,run} of value) {
      if (job!==current) return;
      ctx.move(role,col,0,{
        run,
        ...(field.viewWidth && {limit:3400}),
        onFail() { if (job.pending===pending && pending.has(role)) abort(job); },
        onArrive() {
          if (current!==job || job.pending!==pending || !pending.delete(role)) return;
          const p=point(role);
          if (Math.hypot(p.x-field.colToX(col),p.y-field.tierTopY(-1))>field.cellSize*.38) return abort(job);
          if (!pending.size) {
            ctx.cancel(job.timer);
            job.timer=ctx.later(()=>advance(job),30);
          }
        },
      });
    }
  }
  function* gather(job,task) {
    const {workers,spots,center,view}=job;
    const harvest=task.type==='harvest';
    const dir=k=>k==='wood' ? -1:1;
    const batches=job.actors.length===1 ? task.tasks.map(t=>[t]) : [task.tasks];
    for (const batch of batches) {
      const shifts=batch.map(({kind})=>names(job,kind)+(harvest ?
        '采'+PLACES[job.place][kind] : kind==='wood'?'捡树枝':'拾碎石'));
      status(job,task.type,harvest || job.errand==='gather'?'采集建材':'寻找工具材料',shifts.join(' · '));
      yield batch.map(({kind})=>({role:workers[kind],col:spots[kind].stand,run:true}));
      for (const {kind} of batch) {
        const r=workers[kind];
        facing(r,dir(kind));
        ctx.gaze(r,{x:dir(kind),y:harvest ? -.4:.75});
      }
      if (harvest) {
        for (const {kind} of batch) ctx.equip?.(workers[kind],kind==='wood'?'axe':'pick');
        for (let n=0;n<3;n++) {
          for (const {kind} of batch) view.swing(workers[kind],kind,dir(kind));
          yield 190;
          sound(n===2?'blockBreak':'blockCrack',point(workers[batch[n%batch.length].kind]));
          yield 175;
        }
      } else {
        for (const {kind} of batch) face(workers[kind],'sit');
        yield 500;
      }
      for (const {kind,last} of batch) {
        const r=workers[kind];
        ctx.gaze(r,null);
        face(r,'stand');
        facing(r,-dir(kind));
        if (last) view.spent(kind);
        view.collect(r,kind,-dir(kind));
      }
      sound('blockPickup',point(workers[batch[0].kind]));
      yield 280;
      yield batch.map(({kind})=>({role:workers[kind],col:center+dir(kind)}));
      for (const {kind} of batch) {
        facing(workers[kind],-dir(kind));
        view.drop(workers[kind],kind);
      }
      if (job.errand && batch.length===1 && job.actors.length===2) {
        const helper=job.actors.find(role=>role!==workers[batch[0].kind]);
        turn(helper,field.colToX(center));
        ctx.nod(helper);
      }
      yield 365;
      for (const {kind,count} of batch) {
        stock[kind]+=count;
        ctx.worked?.(workers[kind],harvest ? 24 : 12);
      }
      sound('itemPop',point(workers[batch[0].kind]));
      status(job,task.type,'送回工作台',batch.map(t=>PLACES[job.place][t.kind]+' +'+t.count).join('　'));
      ctx.save(true);
      yield 460;
    }
  }

  function* forge(job,tool) {
    const recipe=tools[tool];
    const role=job.workers[tool==='axe'?'wood':'stone'];
    const dir=tool==='axe'?1:-1;
    status(job,'craft','合成'+recipe.label,recipe.wood+' 木料 + '+recipe.stone+' 石料');
    yield [{role,col:job.center-dir}];
    facing(role,dir);
    ctx.nod(role);
    sound('blockPlace',point(role));
    yield 310;
    stock.wood-=recipe.wood;
    stock.stone-=recipe.stone;
    stock[tool]=true;
    ctx.equip?.(role,tool);
    job.view.craft(tool);
    sound('craftSuccess',point(role));
    face(role,'happy');
    status(job,'craft',recipe.label+'做好了',ctx.name(role)+'拿到了'+recipe.label);
    ctx.save(true);
    yield 930;
  }
  function* build(job) {
    job.view.build();
    if (job.frame!=null) cabinClock.cancel(job.frame);
    job.frame=null;
    const {steps,actors,center}=job;
    const left=actors[0],right=actors[1];
    const pending=steps.slice();
    ctx.project(steps);
    status(job,'build',joint(job)+'搭'+job.style.label,'先搭墙，再装门窗和屋顶');
    yield actors.map((role,i)=>({role,col:center+(right ? (i?2:-2):0)}));
    yield 320;
    while (pending.length) {
      const first=pending.shift();
      const batch=[{role:first.col>center && right ? right:left,step:first}];
      const last=pending.findLastIndex(s=>s.layer===first.layer && s.row===first.row);
      if (right && last>=0) batch.push({role:batch[0].role===left?right:left,step:pending.splice(last,1)[0]});
      const title=first.layer==='bg'?'拼好木墙与窗格':first.row<3?'竖起门柱':'铺设屋顶';
      status(job,'build',title,batch.map(b=>ctx.name(b.role)).join(' · '));
      for (const {role,step} of batch) {
        if (job.lastPiece?.[role]!==step.type) {
          (job.lastPiece??={})[role]=step.type;
          ctx.equip?.(role,step.type);
        }
      }
      for (const {role,step} of batch) {
        const target=field.blockCenter(step.type,step.col,step.row);
        turn(role,target.x);
        ctx.gaze(role,{x:Math.sign(target.x-point(role).x),y:step.row ? -1:.6});
        ctx.nod(role);
        ctx.fly(step.type,ctx.hand(role),target,310);
      }
      yield 315;
      for (const {step} of batch) {
        const b=buildPiece(field,step);
        if (!b) { stop(true,'原定位置已被占用，收起图纸，材料留在工作台。'); return; }
        job.pieces.push(b);
        sound('blockPlace',b);
        ctx.spark(b,'▪','#ffdc9d',3);
      }
      ctx.render();
      ctx.project(pending);
      yield 160;
    }
    const result=finishBuild(field,steps,job.pieces);
    if (result.error) { stop(true,result.error); return; }
    job.pieces.length=0;
    stock.wood-=job.cost.wood;
    stock.stone-=job.cost.stone;
    if (stock.plan) {
      stock.lastTrip=stock.plan;
      delete stock.plan;
    }
    stock.complete=true;
    stop(false);
    ctx.finish();
  }

  function* scout(job,kinds) {
    const {view,workers,spots}=job;
    status(job,'explore',joint(job)+'去'+PLACES[job.place].label,job.errand ?
      kinds.map(k=>PLACES[job.place][k]).join(' · '):stock.plan ? planLabel(stock.plan):'找林木、矿石和能盖房子的空地');
    view.scout();
    yield 550;
    const targets=kinds.map(k=>({role:workers[k],col:spots[k].stand,run:true}));
    if (targets.length===1 && job.actors.length===2) {
      const helper=kinds[0]==='wood'?'stone':'wood';
      targets.push({role:workers[helper],col:job.center+(helper==='wood'?-1:1)});
    }
    if (job.actors.length===2) yield targets;
    else for (const target of targets) yield [target];
    for (const [i,r] of job.actors.entries()) {
      facing(r,i?1:-1);
      face(r,'surprised');
    }
    view.reveal();
    sound('itemPop',point(job.actors[0]));
    yield 750;
  }
  function* project(job) {
    if (!job.spots) { yield* build(job);return; }
    yield* scout(job,materials);
    job.view.bench();
    for (;;) {
      const task=nextJob(stock,job.cost);
      if (task.type==='build') { yield* build(job);return; }
      if (task.type==='craft') yield* forge(job,task.tool);
      else {
        // Give the agreed material the first trip. Afterwards both collect
        // the remaining shortfall together without over-harvesting.
        if (task.type==='harvest' && task.tasks.length===2 && job.priority!=='split' && !job.prioritized) {
          task.tasks=task.tasks.filter(t=>t.kind===job.priority);
          job.prioritized=true;
        }
        yield* gather(job,task);
      }
    }
  }
  function* errand(job) {
    if (job.tasks.length) yield* scout(job,job.tasks.map(t=>t.kind));
    job.view.bench();
    while (job.tasks.some(t=>t.count>0)) {
      const tasks=job.tasks.filter(t=>t.count>0).map(t=>{
        const count=Math.min(4,t.count);
        t.count-=count;
        return {kind:t.kind,count,last:!t.count};
      });
      const harvest=job.errand==='gather' && stock[tasks[0].kind==='wood'?'axe':'pick'];
      yield* gather(job,{type:harvest?'harvest':'collect',tasks});
    }
    if (job.tool) yield* forge(job,job.tool);
    delivered=job.order;
    stop(true,job.tool ? tools[job.tool].label+'做好了。':'材料已送回工作台。');
  }
  function depart(job,plan) {
    if (!valid(job)) return stop(false);
    job.style=HOUSE_STYLES.find(s=>s.id===plan?.style) || job.options[0];
    job.place=plan?.place || 'pine';
    job.priority=plan?.priority || 'split';
    job.steps=houseSteps(job.left,job.style.id);
    const problem=siteProblem(field,job.steps);
    if (problem) return stop(true,problem);
    job.cost=materialCost(job.steps);
    if (nextJob(stock,job.cost).type==='build') job.spots=null;
    if (plan && stock.plan!==plan) {
      stock.plan=plan;
      ctx.save(true);
    }
    for (const r of job.actors) ctx.release(r);
    job.view=ctx.view({actors:job.actors,spots:job.spots,center:job.center,place:job.place});
    job.sequence=project(job);
    advance(job);
  }
  async function discuss(job,mode) {
    const controller=job.meeting=new AbortController();
    const replies=[];
    const show=(waiting,plan=null)=>ctx.status({phase:'council',auto:job.auto,mode,waiting,replies,plan});
    const available=job.options.map(s=>s.id);
    // A reload during a model turn must not automatically commission another one.
    stock.paused=true;
    ctx.save(true);
    show('host');
    for (const r of job.actors) turn(r,point(r==='host'?'guest':'host').x);
    let plan;
    try {
      plan=planOf(await ctx.consult(available,controller.signal,reply=>{
        if (!valid(job)) return;
        replies.push(reply);
        ctx.nod(reply.role);
        ctx.say?.(reply.role,reply.line);
        show(replies.length===1?'guest':replies.length===2?'host':null);
      }));
    } catch { /* Interrupted, unavailable or no delivery receipt. */ }
    if (current!==job) return;
    if (!valid(job)) return stop(false);
    job.meeting=null;
    stock.paused=false;
    if (!plan || !available.includes(plan.style) || replies.length<2) {
      ctx.notice('这次没能商量好，先按本地规则建家。');
      return depart(job,null);
    }
    stock.plan=plan;
    ctx.save(true);
    show(null,plan);
    job.timer=ctx.later(()=>depart(job,plan),3250);
  }
  function begin(job) {
    ctx.begin(job.actors);
    delivered=null;
    current=job;
    if (job.errand) stock.paused=!stock.complete;
    else stock.paused=stock.complete=false;
    const tick=()=>{
      if (current!==job) return;
      if (!valid(job)) return stop(false);
      job.view?.tick();
      job.frame=cabinClock.request(tick);
    };
    job.frame=cabinClock.request(tick);
  }
  function request(cmd) {
    if (current || ctx.blocked()) return 'busy';
    const {action,material,count,tool,place='pine'}=cmd;
    if (typeof place!=='string' || !Object.hasOwn(PLACES,place)) return 'invalid';
    if (!ctx.roles().length) return 'unavailable';
    if (action==='build') {
      const plan=planOf({place:cmd.place ?? stock.plan?.place ?? 'pine',
        style:cmd.style ?? stock.plan?.style ?? 'hearth',priority:cmd.priority ?? stock.plan?.priority ?? 'split'});
      if (!plan) return 'invalid';
      return start(false,plan) ? 'no_space':'started';
    }
    const cost={wood:stock.wood,stone:stock.stone};
    if (action==='gather') {
      if (!materials.includes(material) || !Number.isInteger(count) || count<1 || count>8) return 'invalid';
      if (cost[material]+count>99) return 'stock_full';
      cost[material]+=count;
    } else if (action==='craft') {
      if (typeof tool!=='string' || !Object.hasOwn(tools,tool)) return 'invalid';
      if (stock[tool]) return 'done';
      for (const kind of materials) cost[kind]=tools[tool][kind];
    } else return 'invalid';
    const tasks=materials.filter(k=>cost[k]>stock[k]).map(kind=>({kind,count:cost[kind]-stock[kind]}));
    const actors=[...ctx.roles()].sort((a,b)=>point(a).x-point(b).x);
    const site=worksite(ctx,actors,tasks.length>0);
    if (!site) return 'unreachable';
    const workers={wood:actors[0],stone:actors.at(-1)};
    const order=action==='craft'?{action,tool,place}:{action,material,place,count};
    const job={...site,actors,workers,place,cost,tasks,errand:action,order,tool:action==='craft' && tool,steps:[],pieces:[]};
    begin(job);
    job.view=ctx.view({actors,spots:job.spots,center:job.center,place});
    job.sequence=errand(job);
    advance(job);
    return 'started';
  }
  function start(auto=false,preferred,{outing=false}={}) {
    if (current || ctx.blocked()) return '小伙伴正在忙。';
    const actors=[...ctx.roles()].sort((a,b)=>point(a).x-point(b).x);
    const site=findHomestead(field,actors,point,ctx.canReach);
    if (!site) return '需要 7 格宽、6 格高的空地，两边各留 1 格通道。';
    const savedPlan=planOf(preferred) || planOf(stock.plan);
    const options=HOUSE_STYLES.filter(s=>(!savedPlan || s.id===savedPlan.style) &&
      !siteProblem(field,houseSteps(site.left,s.id)));
    if (!options.length) return siteProblem(field,houseSteps(site.left,savedPlan?.style));
    const mode=ctx.councilMode?.();
    const shouldAsk=!outing && !savedPlan && actors.length===2 && ctx.consult && ['live','demo'].includes(mode);
    // An outing already has a decision. Resolve the site and supplies here,
    // among buildable houses only. Keep that plan through pauses and reloads.
    const choose=values=>values[Math.floor(Math.random()*values.length)];
    const style=outing && !savedPlan ? choose(options):options[0];
    const plan=savedPlan || (outing?{style:style.id,place:choose(Object.keys(PLACES)),
      priority:stock.wood>=style.wood?'stone':stock.stone>=style.stone?'wood':'split'}:null);
    const stocked=(shouldAsk ? options:[style]).every(option=>nextJob(stock,option).type==='build');
    const spots=stocked ? null:patches(ctx,site.left,actors);
    if (!stocked && !spots) return '采集点有点远，先把路打通吧。';
    const center=site.left+3;
    const workers={wood:actors[0],stone:actors[1] || actors[0]};
    const job={...site,actors,workers,auto,spots,center,pieces:[],options};
    begin(job);
    if (shouldAsk) void discuss(job,mode);
    else depart(job,plan);
    return '';
  }
  return {
    get busy(){ return !!current; },
    get paused(){ return stock.paused; },
    get complete(){ return stock.complete; },
    snapshot:()=>({...stock}),
    deposit:person=>current ? null : deposit(person,stock),
    progress() {
      const style=HOUSE_STYLES.find(s=>s.id===stock.lastTrip?.style) || HOUSE_STYLES[0];
      const size=stock.complete ? style.wood+style.stone:0;
      return {phase:current ? (current.meeting ? 'council':current.phase || 'plan') :
        stock.complete ? 'complete':stock.paused ? 'paused':'idle',
        ...(current?.order && {order:current.order}),...(delivered && {delivered}),
        placed:current?.pieces.length ?? size,total:current?.steps.length ?? size};
    },
    start,stop,request,
  };
}
