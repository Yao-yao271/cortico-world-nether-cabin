// Shared activities reserve both participants. No timers or paths outlive the current invitation.
import { isSolid } from './cabin-blocks.js';

export const MOMENTS = [
  { id:'plane', title:'纸飞机来信', hint:'留一段平坦的跑道', gaps:[6,5,4] },
  { id:'mirror', title:'跟我学', hint:'轮流领跳，再一起跳', gaps:[3,2] },
  { id:'book', title:'翻到这一页', hint:'摆一座书架', block:'bookshelf', gaps:[3,2] },
  { id:'cake', title:'草莓分一半', hint:'摆一个甜点箱', block:'cakebox', gaps:[3,2] },
  { id:'stars', title:'星星连成鲸', hint:'在晴夜一起找星星', sky:'clear', gaps:[2,3] },
  { id:'snow', title:'第三位室友', hint:'等到窗外飘雪', sky:'snow', gaps:[3] },
  { id:'guard', title:'守着你的梦', hint:'把一只放到床上', block:'bed' },
];

const availableBlock = (b, type) => b.type === type && b.layer === 'fg' && !b.carriedBy && !b.temporary;
const asleep = state => state.phase === 'sleeping';

// Prefer short walks, keep the left/right order and allow flat platforms in a furnished room.
export function meeting(ctx, item, lead, mate) {
  const f = ctx.field();
  const size = f.cellSize;
  const spot = (col,row) => f.inside(col,row+1) &&
    f.colToX(col) + size / 2 <= f.width - f.portalRightReserve &&
    !f.at(col,row) && !isSolid(f.at(col,row+1)) &&
    (row === 0 || isSolid(f.at(col,row-1)));
  const reachable = new Map();
  const canStand = ({role,col,row}) => {
    const key = role + '/' + col + '/' + row;
    if (!reachable.has(key)) reachable.set(key,ctx.canReach(role,col,row));
    return reachable.get(key);
  };
  if (item.id === 'guard') {
    const bed = f.blocks.find(b => b.id === ctx.state(mate).bedId && availableBlock(b, 'bed'));
    if (!bed) return null;
    const beside = [bed.col-1,bed.col+2,bed.col-2,bed.col+3].map(col => ({
      role:lead, col, row:bed.row + Number(isSolid(f.at(col,bed.row))),
    })).filter(({col,row}) => spot(col,row) ||
      (f.at(col,row)?.type==='cushion' && !isSolid(f.at(col,row+1)) && (!row || isSolid(f.at(col,row-1)))));
    const cost = t => Math.abs(f.colToX(t.col)-ctx.point(lead).x) + (t.row-bed.row)*size;
    const target = beside.sort((a,b) => cost(a)-cost(b)).find(canStand);
    return target && { targets:[target], source:bed };
  }
  const order = ctx.point(lead).x <= ctx.point(mate).x ? [lead,mate] : [mate,lead];
  const choices = [];
  const source = item.block && f.blocks.find(b => availableBlock(b,item.block));
  if (item.block && !source) return null;
  const distance = ({role,col,row}) => {
    const p = ctx.point(role);
    return Math.abs(p.x-f.colToX(col)) + Math.abs(p.y-f.tierTopY(row-1));
  };
  for (let row=0; row<f.maxRows-1; row++) {
    if (f.tierTopY(row-1) < Math.max(150, size*5) + 84) continue;
    for (const gap of item.gaps) {
      for (let col=0; col+gap<f.cols; col++) {
        if (!spot(col,row) || !spot(col+gap,row)) continue;
        let clear = true;
        for (let i=col; i<=col+gap && clear; i++) {
          if (isSolid(f.at(i,row)) || isSolid(f.at(i,row+1)) || isSolid(f.at(i,row+2))) clear=false;
          if (item.furniture && !spot(i,row)) clear=false;
        }
        if (!clear) continue;
        const targets = order.map((role,index) => ({role,col:col+index*gap,row}));
        const middle = (f.colToX(col)+f.colToX(col+gap))/2;
        // Take one extra step for a wider board when the same floor has room.
        const spacing = Math.abs(item.gaps[0]-gap)*size*(item.furniture ? 1.5:1);
        const cost = distance(targets[0]) + distance(targets[1]) +
          spacing + Math.abs(ctx.point(lead).x+ctx.point(mate).x-2*middle)*.24;
        choices.push({targets,cost,source});
      }
    }
  }
  choices.sort((a,b) => a.cost-b.cost);
  return choices.find(plan => plan.targets.every(canStand));
}

export function createCabinMoments(ctx) {
  const {now,roles,state} = ctx;
  const random = ctx.random || Math.random;
  let current, previousLead, savedSleep, waiting = false;
  let nextAt = now()+3300, calmUntil = 0;
  const recent = [];

  function hint(item) {
    if (roles().length !== 2) return '需要两只伙伴';
    const sleepers = roles().filter(r => asleep(state(r)));
    if (item.id === 'guard') return sleepers.length === 1 ? '' : '先让一只睡在床上';
    if (item.sky && item.sky !== ctx.sky()) return item.hint;
    if (item.block && !ctx.field().blocks.some(b => availableBlock(b,item.block))) return item.hint;
    if (sleepers.length) return '等伙伴睡醒';
    return '';
  }

  function release(completed = false) {
    const old = current;
    waiting = false;
    if (!old) return;
    current = null; // Stopping a walk can re-enter its onFail callback.
    for (const id of old.timers) ctx.cancel(id);
    old.view.dispose();
    for (const {role} of old.targets) ctx.free(role);
    calmUntil = now() + (completed ? 6000 : 4000);
    nextAt = now() + (completed ? 12500+random()*7500 : 7200);
    if (completed) {
      previousLead=old.lead;
      recent.unshift(old.item.id);
      recent.length=Math.min(2,recent.length);
      ctx.collect(old.item.id);
    }
  }

  function valid(trip) {
    if (current !== trip) return false;
    const {source,item,actors,mate} = trip;
    if (ctx.busy() || (trip.auto && !ctx.enabled()) ||
        actors.some(r => !roles().includes(r) || ctx.dragging(r)) ||
        trip.targets.some(t => asleep(state(t.role))) ||
        (item.sky && ctx.sky()!==item.sky) ||
        (source && (!availableBlock(source,item.block) || !ctx.field().blocks.includes(source) ||
          source.col!==trip.sx || source.row!==trip.sy)) ||
        (item.id==='guard' && (!asleep(state(mate)) || state(mate).bedId!==source.id))) {
      release();
      return false;
    }
    return true;
  }

  function start(item, auto) {
    const actors = roles();
    let lead = actors.find(r => r !== previousLead);
    if (!previousLead) lead = actors[random()<.5 ? 0 : 1];
    if (item.id==='guard') lead = actors.find(r => !asleep(state(r)));
    const mate = actors.find(r => r!==lead);
    const plan = meeting(ctx,item,lead,mate);
    if (!plan) return false;
    const {source,targets} = plan;
    const trip = current = { item,auto,actors,lead,mate,targets,source,
      sx:source?.col,sy:source?.row,timers:new Set() };
    waiting=false;
    for (const t of targets) ctx.free(t.role);
    const view = trip.view = ctx.view(trip);
    const after = (ms,fn) => {
      const id = ctx.later(() => {
        trip.timers.delete(id);
        if (valid(trip)) fn();
      },ms);
      trip.timers.add(id);
    };
    const stop = () => { if (trip === current) release(); };
    const pending = new Set(targets);
    after(14500, () => { if (pending.size) stop(); });
    view.invite();
    after(1050, () => {
      view.approach();
      for (const t of targets) {
        if (!valid(trip)) return;
        ctx.move(t.role,t.col,t.row,{
          run:item.id!=='guard' && Math.abs(ctx.point(t.role).x-ctx.field().colToX(t.col))>210,
          onFail:stop,
          onArrive() {
            if (!valid(trip) || !pending.delete(t) || pending.size) return;
            const f=ctx.field();
            for (const target of targets) {
              const p=ctx.point(target.role);
              if (Math.hypot(p.x-f.colToX(target.col), p.y-f.tierTopY(target.row-1)) > f.cellSize*.36) return stop();
            }
            const duration=view.play(after);
            after(duration, () => release(true));
          },
        });
      }
    });
    return true;
  }

  function request(id) {
    const item = MOMENTS.find(m => m.id===id);
    if (!item || ctx.busy() || current || roles().some(ctx.dragging)) return '小伙伴正在忙，等一下再试吧。';
    const reason = hint(item);
    if (reason) return reason;
    return start(item,false) ? '' : '找不到合适的落脚点，留一段宽敞的平地试试。';
  }

  function step() {
    if (current) { valid(current); return; }
    waiting=false;
    const pair=roles(), t=now();
    if (!ctx.enabled() || ctx.busy() || pair.length!==2 || t<calmUntil || pair.some(ctx.dragging)) return;
    const free = role => state(role).phase==='idle' && !ctx.moving(role);
    const sleeper = pair.find(r => asleep(state(r)));
    if (sleeper) {
      const buddy = pair.find(r => r!==sleeper);
      const sleep=state(sleeper);
      if (!free(buddy) || savedSleep===sleep.until || sleep.until-t<6400) return;
      savedSleep=sleep.until;
      if (ctx.dim() || random()<.65) start(MOMENTS.find(m=>m.id==='guard'),true);
      return;
    }
    if (t<nextAt-2000) return;
    // Let a free pet wait briefly for its companion instead of starting another solo outing.
    if (t<nextAt || !pair.every(free)) {
      waiting=t<nextAt+5000;
      if (!waiting) nextAt=t+4200;
      return;
    }
    const choices = MOMENTS.filter(m => m.id!=='guard' && !hint(m)).map(item => ({
      item, rank:random() + (ctx.seen(item.id) ? 0 : 1.3) +
        (item.sky && (ctx.sky()!=='clear' || ctx.dim()) ? 1.6 : 0) -
        (recent[0]===item.id ? 10 : recent[1]===item.id ? 3 : 0),
    })).sort((a,b) => b.rank-a.rank);
    for (const {item} of choices) if (start(item,true)) return;
    nextAt=t+7500;
  }

  return {
    step, hint, request,
    interrupt() {
      release();
      // Do not immediately override a pat, a tool change or a hand-placed toy.
      calmUntil=Math.max(calmUntil,now()+1800);
      nextAt=Math.max(nextAt,now()+3300);
    },
    soon() { nextAt=now()+3200; calmUntil=0; },
    held(role) { return current ? current.targets.some(t => t.role===role) : waiting && state(role).phase==='idle'; },
    get busy() { return !!current || waiting; },
    get peaceful() { return !!current || waiting || now()<calmUntil; },
  };
}
