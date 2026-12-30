// An activity owns its walkers and props until it finishes or the player takes over.
// The only permanent edit is a single field.move at the end of a requested delivery.
import { isSolid } from './cabin-blocks.js';
import { traceThrow } from './cabin-throw.js';
import { cabinClock } from './cabin-clock.js';

const materials = new Set(['oak','grass','log','cobble','glass','sand','slime','fish','crystal','cakebox','bookshelf']);
export function canLift(field, block) {
  return !!block && materials.has(block.type) && !block.temporary &&
    field.at(block.col,block.row)===block && field.isExposed(block);
}

function standing(f,col,row) {
  return f.inside(col,row+1) && !f.at(col,row) && !isSolid(f.at(col,row+1)) &&
    (row===0 || isSolid(f.at(col,row-1))) && f.colToX(col)+f.cellSize/2<=f.width-f.portalRightReserve;
}

function nearCell(f,p,cell) {
  return Math.abs(p.x-f.colToX(cell.col)) < f.cellSize*.82 &&
    Math.abs(p.y-f.tierTopY(cell.row-1)) < f.cellSize*1.65;
}

function aimCell(f,cell,source) {
  if (!cell || !f.inside(cell.col,cell.row) || source.col===cell.col) return;
  const {col}=cell;
  const row=(f.surface(col,cell.row)?.row ?? -1)+1;
  if (!f.inside(col,row) || f.at(col,row) || f.colToX(col)+f.cellSize/2>f.width-f.portalRightReserve) return;
  return {col,row};
}

// Both a preview and the actual throw use the same launch point in tile units.
function launch(f,stand,dir) {
  return {x:f.colToX(stand.col)+dir*f.cellSize*31/48, y:f.tierTopY(stand.row-1)-f.cellSize*70/48};
}
function ground(f,cell) {
  return {x:f.colToX(cell.col),y:f.tierTopY(cell.row-1)-f.cellSize*.30};
}
function sides(f,block) {
  const candidates=[];
  for (const row of [block.row,block.row-1]) for (const col of [block.col-1,block.col+1]) {
    if (standing(f,col,row)) candidates.push({col,row});
  }
  return candidates;
}

export function deliveryPlan(ctx,kind,role,source,cell) {
  const f=ctx.field;
  if (!canLift(f,source)) return;
  const aim=aimCell(f,cell,source);
  if (!aim) return;
  const occupied=c=>ctx.roles().some(r=>r!==role && nearCell(f,ctx.point(r),c));
  if (occupied(source)) return;
  const starts=sides(f,source).filter(c=>!occupied(c) && ctx.canReach(role,c.col,c.row));
  const distance=c=>Math.abs(f.colToX(c.col)-ctx.point(role).x)+Math.abs(c.row-source.row)*f.cellSize;
  starts.sort((a,b)=>distance(a)-distance(b));
  if (kind==='carry') {
    if (occupied(aim)) return;
    // Plan the second walk with the source already lifted, without mutating the live grid.
    const after=Object.create(f);
    after.at=(col,row)=>col===source.col && row===source.row ? undefined:f.at(col,row);
    for (const start of starts) {
      const dest=sides(after,aim).filter(c=>!occupied(c))
        .sort((a,b)=>Math.abs(a.col-start.col)-Math.abs(b.col-start.col))
        .find(c=>{
          const end=ctx.path(after,start,c).at(-1) || start;
          return end.col===c.col && end.row===c.row;
        });
      if (dest) return {start,aim,dest,landing:aim};
    }
    return;
  }
  const dir=Math.sign(aim.col-source.col);
  // Launch across the vacated cell when possible, so even short throws have an arc.
  starts.sort((a,b)=>(a.col-b.col)*dir);
  for (const start of starts) {
    if ((aim.col-start.col)*dir<1 || Math.abs(aim.col-start.col)>11) continue;
    const arc=traceThrow(f,launch(f,start,dir),ground(f,aim),{ignoreId:source.id});
    const land=arc.landing;
    if (!land || occupied(land) || nearCell(f,{x:f.colToX(start.col),y:f.tierTopY(start.row-1)},land) ||
        (source.col===land.col && source.row===land.row)) continue;
    return {start,aim,dir,arc,landing:land};
  }
}

// Look for an existing stretch of floor or platform. Nothing is cleared to make room.
export function practicePlan(ctx,actors) {
  const f=ctx.field, [a,b]=actors;
  const options=[];
  // A real slime pad can turn the relay into a bank shot. The landing will
  // still be chosen by traceThrow, so a low ceiling can spoil the pass.
  for (const pad of f.blocks) {
    if (pad.type!=='slime' || pad.layer!=='fg' || pad.temporary || pad.carriedBy || !b) continue;
    const row=pad.row;
    for (const dir of [1,-1]) {
      const start=pad.col-5*dir;
      const lane=Array.from({length:10},(_,i)=>start+i*dir);
      if (!lane.every(col=>(col===pad.col ? standing(f,col,row+1) : standing(f,col,row)) &&
          f.inside(col,row+3) && !f.at(col,row+2) && !f.at(col,row+3))) continue;
      const cost=Math.abs(f.colToX(start)-ctx.point(a).x)+Math.abs(f.colToX(lane[9])-ctx.point(b).x);
      options.push({start,row,dir,span:9,peer:9,pad,cost:cost-3*f.width});
    }
  }
  for (let row=0;row<=f.maxRows-4;row++) {
    let count=0;
    for (let col=0;col<f.cols;col++) {
      count=standing(f,col,row) && !f.at(col,row+2) && !f.at(col,row+3) ? count+1 : 0;
      if (count<(b ? 7:5)) continue;
      const span=Math.min(count,b ? 10:7)-1;
      for (const dir of [1,-1]) {
        const start=dir===1 ? col-span : col;
        const offset=n=>start+n*dir;
        const peer=span-Math.min(3,span-5);
        const cost=Math.abs(f.colToX(start)-ctx.point(a).x)+(b ? Math.abs(f.colToX(offset(peer))-ctx.point(b).x):0)
          +f.cellSize*(row-span*.69);
        options.push({start,row,dir,span,peer,cost});
      }
    }
  }
  return options.sort((a,b)=>a.cost-b.cost).find(p=>
    ctx.canReach(a,p.start,p.row) && (!b || ctx.canReach(b,p.start+p.peer*p.dir,p.row)));
}

const work = (role,col,row,run=false) => ({role,col,row,run});
export function createBlockActions(ctx) {
  const {field:f, view, point, roles, sound, face, turn} = ctx;
  let active, previous;
  const scale=()=>f.cellSize/48;
  function restore(job) {
    const b=job.lifted;
    if (!b) return;
    job.lifted=null;
    b.carriedBy=null;
    f.index(b);
    ctx.hide(b,false);
  }
  function stop(reason) {
    const job=active;
    if (!job) return;
    active=null;
    cabinClock.cancel(job.frame);
    restore(job);
    for (const prop of job.props) f.erase(prop);
    view.clear();
    ctx.phase(null);
    for (const role of job.actors) ctx.free(role);
    if (job.props.length) ctx.render();
    ctx.end();
    if (reason && !job.auto) ctx.notice(reason);
  }
  function faceTo(role,dir) {
    turn(role,point(role).x+dir*f.cellSize);
  }
  function pose(role,kind,dir,block) {
    faceTo(role,dir);
    view.pose(role,kind,dir,block);
    ctx.phase(kind,active.auto);
  }
  function* dig(role,block) {
    const dir=point(role).x < block.x ? 1:-1;
    ctx.gaze(role,{x:dir,y:.6});
    const strikes=({glass:1,sand:2,grass:2,cobble:4})[block.type] || 3;
    for (let i=1;i<=strikes;i++) {
      pose(role,'mine',dir,block);
      yield 200;
      view.hit({...block,width:f.cellSize,height:f.cellSize},i/strikes,dir);
      sound(i===strikes ? 'blockBreak':'blockCrack',block);
      yield i===strikes ? 65:130;
    }
    view.hit(null);
    ctx.gaze(role,null);
    pose(role,'carry',dir,block);
    sound('blockPickup',block);
  }
  function* send(role,dir,block,arc,mate) {
    pose(role,'windup',dir,block);
    yield 300;
    pose(role,'throw',dir);
    sound('swing',point(role));
    if (mate) {
      faceTo(mate,-dir);
      ctx.gaze(mate,{x:-dir,y:-1});
    }
    yield arc;
    view.pose(role,'idle');
    ctx.gaze(role,null);
    if (mate) ctx.gaze(mate,null);
    if (arc.caught && mate) {
      pose(mate,'catch',-dir,block);
      face(mate,'surprised');
      sound('itemPop',point(mate));
      yield 370;
    }
  }
  function* deliver(job) {
    const {block,plan,actors:[role]}=job;
    const {start,dest,landing,dir}=plan;
    yield [work(role,start.col,start.row,true)];
    if (!canLift(f,block)) return '这块积木已经移走了。';
    yield* dig(role,block);
    // Unindex only while carrying. Cancellation restores the very same object and
    // saved coordinates stay at the origin until the landing is committed.
    job.lifted=block;
    f.unindex(block);
    block.carriedBy=role;
    ctx.hide(block,true);
    yield 340;
    if (dest) {
      pose(role,'carry',Math.sign(dest.col-start.col) || Math.sign(landing.col-dest.col),block);
      yield [work(role,dest.col,dest.row)];
      pose(role,'carry',Math.sign(landing.col-dest.col),block);
      yield 230;
    } else {
      const arc=traceThrow(f,launch(f,start,dir),ground(f,plan.aim),{ignoreId:block.id});
      if (arc.landing?.col!==landing.col || arc.landing.row!==landing.row) return '路线变了，积木已放回。';
      yield* send(role,dir,block,arc);
    }
    restore(job);
    if (f.at(landing.col,landing.row) || roles().some(r=>nearCell(f,point(r),landing))) return '这里被占了，积木已放回。';
    const result=f.move(block,landing.col,landing.row);
    if (result.error) return '积木已放回，换一处空地试试。';
    ctx.update(result);
    view.pose(role,'idle');
    sound('blockPlace',block);
    ctx.spark(block,'✦','#ffdc92',4);
    face(role,'happy');
    yield 440;
  }
  function prop(job,type,col,row) {
    const b=f.add({type,col,row,temporary:true,by:job.actors[0]});
    // Borrowed practice pieces never spend quota or receive a credit in snapshots.
    b.paid=false;
    job.props.push(b);
    return b;
  }
  function* fetchLanding(job,arc) {
    const {block,actors:[a,b]}=job, cell=arc.landing;
    if (!cell || f.at(cell.col,cell.row) || roles().some(r=>nearCell(f,point(r),cell))) return;
    const propAtRest=prop(job,block.type,cell.col,cell.row);
    ctx.render();
    const role=b && Math.abs(propAtRest.x-point(b).x)<Math.abs(propAtRest.x-point(a).x) ? b:a;
    const dest=sides(f,cell).sort((l,r)=>Math.abs(f.colToX(l.col)-point(role).x)-Math.abs(f.colToX(r.col)-point(role).x))
      .find(c=>ctx.canReach(role,c.col,c.row) && !roles().some(r=>r!==role && nearCell(f,point(r),c)));
    if (dest) {
      const dir=Math.sign(propAtRest.x-point(role).x);
      pose(role,'chase',dir);
      yield [work(role,dest.col,dest.row,true)];
      pose(role,'carry',Math.sign(cell.col-dest.col),block);
      f.erase(propAtRest);
      ctx.render();
      face(role,'happy');
      sound('blockPickup',point(role));
      yield 500;
      return {role,dest};
    }
  }
  function* practice(job) {
    const {actors:[a,b],plan:{start,row,dir,span,peer,pad}}=job;
    const col=i=>start+i*dir;
    const at=(r,i,run=true)=>work(r,col(i),row,run);
    const give=(i,j,d)=>traceThrow(f,launch(f,at(null,i),d),{
      x:f.colToX(col(j))-d*35*scale(),y:f.tierTopY(row-1)-30*scale(),
    },{catchAtEnd:true});
    yield b ? [at(a,0),at(b,peer)] : [at(a,0)];
    if (b) faceTo(b,-dir);
    const block=job.block=prop(job,job.material,col(1),row);
    ctx.render();
    sound('blockPlace',block);
    yield 310;
    yield* dig(a,block);
    f.erase(block);
    ctx.render();
    yield 230;
    yield [at(a,1,false)];
    yield 160;
    const arc=b && !pad ? give(1,peer,dir) :
      traceThrow(f,launch(f,at(a,1),dir),ground(f,pad ? {col:pad.col,row:row+1}:at(a,span-1)));
    yield* send(a,dir,block,arc,b);
    let from=span,to=span-4;
    if (arc.caught) {
      // Run away with the prize; the pursuer stays a few tiles behind.
      face(b,'wink');
      pose(b,'carry',dir,block);
      pose(a,'surprise',dir);
      face(a,'surprised');
      yield 380;
      pose(a,'chase',dir);
      yield [at(b,span),at(a,to)];
      pose(b,'carry',-dir,block);
      view.pose(a,'idle');
      yield 280;
    } else {
      const picked=yield* fetchLanding(job,arc);
      if (!b || picked?.role!==b || picked.dest.row!==row) return;
      from=(picked.dest.col-start)*dir;
      to=1;
      if (from<=to+1) return;
    }
    const back=give(from,to,-dir);
    yield* send(b,-dir,block,back,a);
    if (!back.caught) { yield* fetchLanding(job,back); return; }
    pose(a,'stumble',dir);
    face(a,'surprised');
    sound('touchdown',point(a));
    face(b,'happy');
    ctx.fly(block.type,ctx.hand(a),{x:f.width/2,y:f.height-24});
    yield 720;
    view.pose(a,'idle');
    face(a,'wink');
    face(b,'happy');
    yield 560;
  }

  function flight(job,arc,elapsed) {
    const {points,hits}=arc;
    while (job.hit<hits.length && hits[job.hit].ms<=elapsed) {
      const event=hits[job.hit++];
      if (event.kind==='slime') {
        ctx.squish(event.block);
        sound('slimeBounce',event);
      } else if (event.kind==='floor') sound('touchdown',event);
      else {
        const actor=job.actors[0];
        view.pose(actor,'surprise',event.x<point(actor).x ? -1:1);
        face(actor,'surprised');
        ctx.spark(event,'▪','#ffd488',4);
        sound('blockCrack',event);
      }
    }
    if (elapsed>=points.at(-1).ms) {
      view.projectile(null);
      return true;
    }
    while (points[job.index+1]?.ms<=elapsed) job.index++;
    const a=points[job.index], b=points[job.index+1], t=(elapsed-a.ms)/(b.ms-a.ms);
    const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    if (elapsed>=job.lookAt) {
      for (const r of job.actors) {
        const eye=point(r);
        const dx=p.x-eye.x,dy=p.y-eye.y+f.cellSize;
        const distance=Math.max(f.cellSize,Math.hypot(dx,dy));
        ctx.gaze(r,{x:dx/distance,y:dy/distance});
      }
      job.lookAt=elapsed+65;
    }
    view.projectile(job.block,p,ctx.reduced() ? 0:elapsed*.46*Math.sign(b.x-a.x));
    return false;
  }

  function advance(job) {
    if (active!==job) return;
    const {done,value}=job.sequence.next();
    if (done) return stop(value);
    job.step=value;
    job.elapsed=job.hit=job.index=job.lookAt=0;
    if (!Array.isArray(value)) return;
    const pending=job.pending=new Set(value.map(m=>m.role));
    for (const {role,col,row,run} of value) {
      if (active!==job) return;
      ctx.move(role,col,row,{run,
        onArrive() {
          if (active!==job || job.pending!==pending) return;
          const p=point(role);
          if (Math.hypot(p.x-f.colToX(col),p.y-f.tierTopY(row-1))>f.cellSize*.38) return stop('没走到积木旁边。');
          pending.delete(role);
        },
        onFail() { if (active===job && job.pending===pending) stop('这里过不去，换一处空地吧。'); },
      });
    }
  }
  function start(job) {
    active=job;
    job.props=[];
    job.sequence=job.block ? deliver(job) : practice(job);
    let last=ctx.now(),age=0;
    const tick=time=>{
      if (active!==job) return;
      const dt=cabinClock.delta(time-last,55);
      last=time;
      age+=dt;
      if (age>26000 || ctx.blocked() || job.actors.some(r=>!roles().includes(r))) return stop();
      job.elapsed+=dt;
      const ready=Array.isArray(job.step) ? !job.pending.size :
        typeof job.step==='number' ? job.elapsed>=job.step : flight(job,job.step,job.elapsed);
      if (ready) advance(job);
      if (active!==job) return;
      view.tick();
      job.frame=cabinClock.request(tick);
    };
    ctx.begin(job.actors);
    ctx.phase('approach',job.auto);
    advance(job);
    if (active===job) job.frame=cabinClock.request(tick);
    return true;
  }
  return {
    get busy() { return !!active; },
    stop,
    perform(block,plan,role) {
      if (active || !plan || !canLift(f,block) || !roles().includes(role)) return false;
      return start({actors:[role],block,plan,auto:false});
    },
    practice(auto=false,leader) {
      if (active || f.blocks.length>=f.maxBlocks) return false;
      const actors=[...roles()];
      if (actors.length===2 && (leader ? leader===actors[1]:actors[0]===previous)) actors.reverse();
      const plan=practicePlan(ctx,actors);
      if (!plan) return false;
      previous=actors[0];
      const material=previous==='host' ? 'oak':'grass';
      return start({actors,plan,auto,material});
    },
  };
}
