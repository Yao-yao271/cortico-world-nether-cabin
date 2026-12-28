// The director uses a single cancellable clock for either a build or a short scene.
// Roles are resolved at each beat so a guest may join or disconnect mid-performance.
import { BLOCK_TYPE_MAP, RECIPES, bedSlotCol, blockCells, footprintCells, isSolid } from './cabin-blocks.js';
import { centeredSite, findSite, planBlueprintBuild } from './cabin-blueprints.js';

export const SKITS = ['craft_skit','noteblock_jam','slime_bounce','sand_prank','redstone_gag','chest_loot','tnt_panic','house_living'];
export const SKIT_CATALOG = [
  { kind: 'craft_skit', icon: '🔨', label: '工作台合成', desc: '双宠投料浮起 3×3 网格现场合成新方块' },
  { kind: 'noteblock_jam', icon: '🎵', label: '音符盒合奏', desc: '双宠轮流跳敲 3 段 8-bit 轻快旋律' },
  { kind: 'slime_bounce', icon: '🟢', label: '黏液蹦床高跳', desc: '踩黏液块压扁回弹高跳与接力跟跳' },
  { kind: 'sand_prank', icon: '⏳', label: '沙子恶作剧', desc: '敲掉支撑块让沙子哗啦塌落吓一跳' },
  { kind: 'redstone_gag', icon: '⚡', label: '红石拉杆拉锯', desc: '轮番开关拉杆逗乐并自动还原状态' },
  { kind: 'chest_loot', icon: '🎁', label: '星空宝箱盲盒', desc: '掀盖蹦出小鱼、甜点与紫水晶一起捡' },
  { kind: 'tnt_panic', icon: '🧨', label: '趣味 TNT 惊吓', desc: '点引信抱头躲开（默认防爆烟花不拆房）' },
  { kind: 'house_living', icon: '🏡', label: '新家暖暖安居', desc: '推门走进搭好的屋里亮灯小憩' },
];
const tunes = [[2,6,9,14,11,6,9,4],[7,11,14,16,12,9,4],[15,8,10,3,6,13,8,5]];
const value = b => b.layer+':'+b.col+':'+b.row;
const pick = (a,rng) => a[Math.floor(rng()*a.length)];

export function listAvailableSkits(field,played=new Set()) {
  const avail = new Set();
  if (!field) return avail;
  const blocks = field.blocks.filter(b => b.layer==='fg' && !b.carriedBy && !b.temporary);
  const find = type => blocks.find(b => b.type===type);
  const notes = blocks.filter(b => b.type==='noteblock');
  const lever = blocks.find(b => {
    if (b.type!=='lever') return false;
    const circuit = [...field.circuit([b])];
    return circuit.some(n => ['lantern','door','piston','noteblock'].includes(n.type)) &&
      !circuit.some(n => n.type==='tnt');
  });
  if (find('workbench')) avail.add('craft_skit');
  if (notes.length>=2) avail.add('noteblock_jam');
  if (find('slime')) avail.add('slime_bounce');
  if (find('sand')) avail.add('sand_prank');
  if (lever) avail.add('redstone_gag');
  if (find('chest')) avail.add('chest_loot');
  if (blocks.find(b => b.type==='tnt' && b.placedBy==='user' && !played.has(b.id))) avail.add('tnt_panic');
  if (field.detectHouses().length) avail.add('house_living');
  return avail;
}

export function chooseSkit(field,{roles=['host'],last='',played=new Set(),forceKind='',random=Math.random}={}) {
  if (!roles.length) return null;
  const blocks = field.blocks.filter(b => b.layer==='fg' && !b.carriedBy && !b.temporary);
  const find = type => blocks.find(b => b.type===type);
  const notes = blocks.filter(b => b.type==='noteblock').sort((a,b)=>a.col-b.col);
  const lever = blocks.find(b => {
    if (b.type!=='lever') return false;
    const circuit = [...field.circuit([b])];
    return circuit.some(n => ['lantern','door','piston','noteblock'].includes(n.type)) &&
      !circuit.some(n => n.type==='tnt');
  });
  const tnt = forceKind==='tnt_panic'
    ? blocks.find(b => b.type==='tnt')
    : blocks.find(b => b.type==='tnt' && b.placedBy==='user' && !played.has(b.id));
  const house = field.detectHouses()[0];
  const all = [
    ['craft_skit',find('workbench')],['noteblock_jam',notes.length>=2 && notes[0]],
    ['slime_bounce',find('slime')],['sand_prank',find('sand')],['redstone_gag',lever],
    ['chest_loot',find('chest')],['tnt_panic',tnt],['house_living',house],
  ].filter(([,b]) => b);
  const candidates = forceKind ? all.filter(([kind]) => kind===forceKind) : all.filter(([kind]) => kind!==last);
  if (!candidates.length) return null;
  const [kind,block] = pick(candidates,random);
  const actor = pick(roles,random);
  return {kind,block,notes,actor,mate:roles.find(r=>r!==actor) ?? null};
}

export function createCabinChoreo(ctx) {
  const {field,roles,later,cancel,move,jump,face,hand,point,spark,fly,notice,sound,update,project} = ctx;
  let build=null, routine=null, timer=null, paused=false, last='', beat=0;
  const scaffold = new Set();
  const done = step => {
    const cur = field.at(step.col,step.row,step.layer);
    return !!cur && cur.type===step.type && cur.col===step.col && cur.row===step.row;
  };
  const available = type => field.supplyMode==='creative' || field.inventory[type]>0;
  const role = index => roles()[index] || roles()[0];
  const wait = ms => { cancel(timer); timer=later(tick,ms); };
  const current = () => build?.steps.filter(s=>!done(s)) ?? [];
  const position = cell => cell.type && field.blockCenter
    ? field.blockCenter(cell.type, cell.col, cell.row)
    : {x:field.colToX(cell.col),y:field.tierTopY(cell.row)+field.cellSize/2};
  const look = (actor,mate) => {
    if (!actor || !mate || actor===mate) return;
    ctx.look?.(actor,mate);
  };
  function tick() {
    if (paused || !routine) return;
    if (!roles().length || ctx.busy()) return wait(220);
    if (ctx.isMoving && roles().some(ctx.isMoving)) return wait(60);
    const playing = routine;
    const part = playing.next();
    if (playing!==routine) return;
    if (!part.done) wait(part.value);
    else {
      routine=null;
      ctx.onRoutineEnd?.();
    }
  }
  function pause(message) {
    if (!build) return;
    paused=true;
    cancel(timer);
    ctx.cancelPetMining?.();
    ctx.status('paused');
    if (message) {
      face(role(0),'sad');
      notice(message);
    }
  }
  function resume() {
    if (!build) return;
    paused=false;
    ctx.status('building');
    wait(120);
  }
  function cleanScaffold() {
    for (const b of scaffold) {
      if (!field.blocks.includes(b)) continue;
      field.mine(b.col,b.row);
      field.collect(b.id);
    }
    scaffold.clear();
  }
  function stop() {
    cancel(timer);
    const active = routine;
    routine=null;
    if (active) for (const actor of roles()) ctx.stopMotion?.(actor);
    ctx.cancelPetMining?.();
    active?.return();
    if (build) {
      cleanScaffold();
      build=null;
      project([]);
      ctx.status('idle');
      update();
    }
    paused=false;
  }
  function edit(b) {
    if (!build) {
      if (routine) stop();
      return;
    }
    const step=build.steps.find(s => value(s)===value(b));
    if (!step) return;
    const actor=roles().sort((a,c)=>Math.abs(point(a).x-b.x)-Math.abs(point(c).x-b.x))[0];
    if (actor) {
      face(actor,done(step)?'love':'surprised');
      ctx.turn?.(actor,b.x);
      spark(b,done(step)?'♥':'?');
      if (done(step)) ctx.bubble?.(actor,'帮我放好啦，谢谢～',2200,{skit:true});
    }
    project(current());
    if (!paused) wait(done(step)?380:700);
  }
  function start(bp,{allowClear=false}={}) {
    if (!bp || build) return false;
    let origin=findSite(field,bp);
    let cleared=false;
    if (origin==null && allowClear) {
      origin=centeredSite(field,bp);
      if (origin!=null) {
        const expected=new Map();
        for (const s of planBlueprintBuild(bp,origin)) {
          for (const c of blockCells(s.type,s.col,s.row)) {
            expected.set(s.layer+':'+c.col+':'+c.row,s.type);
          }
        }
        const conflicts=field.blocks.filter(b => {
          if (b.carriedBy) return false;
          const cells=footprintCells(b);
          const overlaps=cells.some(c => c.col>=origin && c.col<origin+bp.width && c.row<bp.height);
          if (!overlaps) return false;
          return cells.some(c => expected.get(b.layer+':'+c.col+':'+c.row)!==b.type);
        });
        if (conflicts.length) {
          field.remember();
          for (const c of conflicts) {
            field.erase(c);
            if (!c.temporary && field.supplyMode==='quota' && Object.hasOwn(field.inventory,c.type)) {
              field.inventory[c.type]=Math.min(99,field.inventory[c.type]+1);
            }
          }
          const resolved=field.resolve();
          update(resolved);
          cleared=true;
        }
      }
    }
    if (origin==null) { notice('空间不足，请清出空地再搭建'); return false; }
    stop();
    ctx.wakeAll?.();
    build={steps:planBlueprintBuild(bp,origin),origin,width:bp.width};
    project(current());
    if (cleared) notice(`已腾出空地（可 Ctrl+Z 撤回），开始搭「${bp.name}」`);
    routine=construct();
    resume();
    return true;
  }
  function* climb(step,index) {
    if (step.row<2) return;
    const choices=[build.origin-1,build.origin+build.width];
    if (index===1) choices.reverse();
    const col=choices.find(c => field.inside(c,0) && !field.at(c,0) &&
      field.colToX(c)<field.width-field.portalRightReserve);
    if (col==null || [...scaffold].some(b=>b.byIndex===index && field.blocks.includes(b))) return;
    for (let row=0;row<Math.min(2,step.row-1);row++) {
      if (field.at(col,row) || !available('grass') || field.blocks.length+current().length>=field.maxBlocks) break;
      const r=field.place('grass',col,row,{by:'pet',temporary:true});
      if (!r.block) break;
      r.block.byIndex=index;
      scaffold.add(r.block);
      update(r);
      move(role(index),col,row+1);
      sound('blockPlace',r.block);
      yield 410;
    }
  }
  function* placeCell(step,index) {
    if (done(step)) return;
    const blockers = new Set();
    for (const c of blockCells(step.type, step.col, step.row)) {
      const old = field.at(c.col, c.row, step.layer);
      if (old) blockers.add(old);
    }
    for (const old of blockers) {
      if (!field.blocks.includes(old)) continue;
      face(role(index),'surprised');
      ctx.mine(old,true);
      yield 525;
      if (field.blocks.includes(old)) return;
    }
    if (field.blocks.length>=field.maxBlocks && scaffold.size) cleanScaffold();
    const result=field.place(step.type,step.col,step.row,{...step,by:'pet'});
    if (result.error) {
      pause(result.error==='short' ? `缺少${BLOCK_TYPE_MAP[step.type].label}，补一点吧` : '空间不足，调整后继续');
      yield 120;
      return;
    }
    sound('blockPlace',result.block);
    spark(result.block,'▪','#ffc576',3);
    face(role(index),'happy');
    update(result);
    project(current());
  }
  function* construct() {
    let round=0;
    while (current().length) {
      const todo=current(), first=todo[0];
      const ends=todo.filter(s=>s.phase===first.phase && s.row===first.row);
      const paired=roles().length>1 && ends.length>1 && round%2===0;
      const index=paired ? 0 : round%2;
      const step=index===1 ? ends.at(-1):first;
      const mateStep=paired ? ends.at(-1):null;
      if (!available(step.type)) {
        pause(`缺少${BLOCK_TYPE_MAP[step.type].label}，补一点吧`);
        yield 100;
        continue;
      }
      yield* climb(step,index);
      if (paired) yield* climb(mateStep,1);
      const approach=(s,i) => {
        const platform = [...scaffold].reverse().find(b=>b.byIndex===i && field.blocks.includes(b));
        if (s.row>=2 && platform) move(role(i),platform.col,platform.row+1);
        else move(role(i),s.col,s.row,490);
      };
      approach(step,index);
      if (paired && roles().length>1) approach(mateStep,1);
      else if (roles().length>1) {
        const source=field.blocks.find(b=>b.type==='chest'||b.type==='workbench');
        move(role(1-index),source?.col ?? build.origin+build.width,0,490);
      }
      yield 550;
      if (paired) {
        yield* placeCell(step,0);
        yield 440;
        yield* placeCell(mateStep,1);
        yield 650;
      } else {
        const actor=role(index), giver=role(1-index);
        if (actor!==giver) {
          look(giver,actor);
          sound('blockPickup',hand(giver));
          fly(step.type,hand(giver),hand(actor),410);
          yield 425;
        }
        fly(step.type,hand(role(index)),position(step),240);
        yield 250;
        yield* placeCell(step,index);
        yield 410;
      }
      round++;
    }
    for (const b of [...scaffold].reverse()) {
      if (!field.blocks.includes(b)) continue;
      const actor=role(b.byIndex);
      move(actor,b.col,b.row+1);
      yield 120;
      ctx.mine(b,true);
      yield 500;
    }
    cleanScaffold();
    if (current().length) { routine=construct(); wait(120); return; }
    build=null;
    project([]);
    ctx.status('idle');
    ctx.celebrate('合龙啦！');
    update();
  }

  function play(forceKind='') {
    if (routine || build || !roles().length || ctx.busy()) return false;
    const act=chooseSkit(field,{roles:roles(),last,played:ctx.played,forceKind,random:ctx.random});
    if (!act) { if (!forceKind) last=''; return false; }
    ctx.wakeAll?.();
    last=act.kind;
    routine=perform(act,Boolean(forceKind));
    tick();
    return true;
  }

  function* perform({kind,block:b,actor,notes},forced=false) {
    // Re-resolve both actors on every beat. Solo variants avoid awkward self-handoffs.
    const lead=()=>roles().includes(actor)?actor:role(0);
    const mate=()=>roles().find(r=>r!==lead()) || lead();
    const isSolo=()=>roles().length<2;
    const excited=() => { for (const r of roles()) face(r,'happy'); };
    const failed = new Set();
    const walkWait = (r, col, row, opts) => {
      failed.delete(r);
      move(r, col, row, {...opts, onFail:() => failed.add(r)});
      return 180;
    };
    const bubble = (r, text, ms=2400) => ctx.bubble?.(r, text, ms, { skit: true });

    if (kind==='house_living') {
      const inRoom = o => o.col>=b.left && o.col<=b.right && o.row>=b.bottom && o.row<=b.top;
      const door=field.blocks.find(o=>o.type==='door' && inRoom(o));
      const light=field.blocks.find(o=>o.type==='lantern' && inRoom(o));
      const roomBeds=field.blocks.filter(o=>o.type==='bed' && inRoom(o));
      const cushion=field.blocks.find(o=>o.type==='cushion' && inRoom(o));
      const seat=roomBeds[0] || cushion;
      if (door && !door.state.open && ctx.canReach?.(lead(),clampCol(door.col-1),b.bottom) !== false) {
        const w = walkWait(lead(), clampCol(door.col-1), b.bottom);
        yield w;
        if (failed.has(lead())) return;
        if (!door.state.open) ctx.toggle(door,'pet');
        bubble(lead(),'我推门进去看看～');
        yield 220;
      }
      const enterWait = roles().map((r,i) => {
        const targetBed = roomBeds[i] || roomBeds[0];
        const slot = targetBed ? (roomBeds[i] ? 0 : i) : 0;
        const x = targetBed ? bedSlotCol(targetBed, slot)
          : (seat?.col ?? Math.floor((b.left+b.right)/2));
        return walkWait(r, x, targetBed ? targetBed.row : b.bottom, { xOffset: targetBed ? 0 : (roles().length>1 ? i*24-12 : 0) });
      });
      yield Math.max(480, ...enterWait);
      if (roles().every(role => failed.has(role))) return;
      if (light && !light.state.lit) ctx.toggle(light,'pet');
      bubble(lead(), light ? '屋里好暖和～' : '新家真舒服呀～');
      roles().forEach((r,i) => {
        if (failed.has(r)) return;
        const targetBed = roomBeds[i] || roomBeds[0];
        const slot = roomBeds[i] ? 0 : i;
        if (targetBed && ctx.sleepOnBed) ctx.sleepOnBed(r, targetBed, slot);
        else if (cushion) {
          face(r, 'sit');
          ctx.pose?.(r, 'sit');
        } else face(r, 'yawn');
      });
      spark(seat ?? {x:field.colToX(b.left+1),y:field.tierTopY(b.bottom)},'☾');
      yield 1500;
      return;
    }

    yield walkWait(lead(), b.col, b.row + (isSolid(b) ? 1 : 0));
    if (failed.has(lead()) || !field.blocks.includes(b)) return;
    look(mate(), lead());
    switch (kind) {
      case 'craft_skit': {
        const options=RECIPES.filter(([a,c,out])=>available(a) && available(c) &&
          (field.supplyMode==='creative' || field.inventory[out]<99));
        if (!options.length) { face(lead(),'sad'); notice('工作台缺少材料'); return; }
        const [a,c,out]=options[beat++%options.length];
        ctx.openBench(b,true);
        bubble(lead(), isSolo() ? '我自己来试试合成！' : '快递一份原料给我～');
        fly(a,hand(lead()),b);
        yield 420;
        ctx.feed(b,a);
        if (!isSolo()) {
          yield walkWait(mate(), clampCol(b.col+1), b.row);
          fly(c,hand(mate()),b);
        } else {
          fly(c,hand(lead()),b);
        }
        yield 420;
        ctx.feed(b,c);
        yield 330;
        fly(out,b,hand(lead()));
        bubble(lead(),'哇，做出来啦！');
        excited();
        yield 610;
        break;
      }
      case 'noteblock_jam': {
        const tune=tunes[beat++%tunes.length];
        bubble(lead(), isSolo() ? '独奏一段小曲子♪' : '来合奏一首吧♪');
        for (const [i,pitch] of tune.entries()) {
          const n=notes[i%notes.length], r=(!isSolo() && i%2) ? mate():lead();
          if (!field.blocks.includes(n)) break;
          yield walkWait(r, n.col, n.row+1);
          if (!roles().includes(r)) continue;
          if (failed.has(r) || !field.blocks.includes(n)) break;
          jump(r,n.x,field.tierTopY(n.row),25,230);
          yield 235;
          ctx.note(n,pitch);
          face((!isSolo() && i%2) ? mate():lead(),'wink');
          yield 105;
        }
        excited();
        break;
      }
      case 'slime_bounce': {
        bubble(lead(),'起飞咯——');
        for (let i=0;i<roles().length;i++) {
          const r=i ? mate():lead();
          if (i) yield walkWait(r, b.col, b.row+1);
          if (!roles().includes(r) || failed.has(r) || !field.blocks.includes(b)) continue;
          const landing = field.surface(clampCol(b.col+(i?-2:2)));
          const y=field.tierTopY(landing?.row ?? -1);
          ctx.squishSlime?.(b);
          sound('slimeBounce',b);
          jump(r,landing?.x ?? field.colToX(clampCol(b.col+(i?-2:2))),y,field.cellSize*(i?3.5:2.7),820);
          face(r,i?'surprised':'wink');
          yield 405;
          if (i && roles().includes(r)) spark(hand(r),'★');
          yield 505;
        }
        excited();
        break;
      }
      case 'sand_prank': {
        // Use an expendable sand column, leaving the player's load-bearing blocks untouched.
        const col=[b.col+1,b.col-1,b.col+2,b.col-2].find(c =>
          field.inside(c,1) && !field.at(c,0) && !field.at(c,1) && !field.at(c,2));
        const props=[];
        try {
          if (col!==undefined && field.blocks.length+2<=field.maxBlocks && available('grass') && available('sand')) {
            for (const [i,type] of ['grass','sand'].entries()) {
              const item=field.place(type,col,i,{by:'pet',temporary:true});
              props.push(item.block);
              update(item);
            }
            yield walkWait(mate(), clampCol(col+1), 0);
            ctx.mine(props[0],true);
            ctx.sandShower?.(props[1]);
            yield 500;
          } else {
            const top={x:b.x,y:b.y-85};
            fly('sand',top,b,340);
            yield 345;
            ctx.sandShower?.(b);
            sound('sandFall',b);
          }
          const p=point(mate());
          jump(mate(),p.x+24,p.y,32);
          face(mate(),'surprised');
          bubble(mate(),'诶呀吓我一跳！');
          spark(hand(mate()),'★');
          yield 670;
          look(lead(),mate());
          excited();
        } finally {
          for (const o of props) if (field.blocks.includes(o)) {
            field.mine(o.col,o.row);
            field.collect(o.id);
          }
          if (props.length) update();
        }
        break;
      }
      case 'redstone_gag': {
        const start=b.state.on;
        const flips = isSolo() ? 2 : 4;
        bubble(lead(), isSolo() ? '这个拉杆有什么用呢？' : '不许再按啦！');
        try {
          for (let i=0;i<flips;i++) {
            const r=(!isSolo() && i%2) ? mate():lead();
            yield walkWait(r, b.col, b.row);
            if (failed.has(r) || !field.blocks.includes(b)) return;
            ctx.toggle(b,'pet');
            face((!isSolo() && i%2) ? mate():lead(),'wink');
            if (!isSolo()) face(i%2 ? lead():mate(),'surprised');
            yield 420;
          }
        } finally {
          if (field.blocks.includes(b) && b.state.on!==start) ctx.toggle(b,'pet');
        }
        break;
      }
      case 'chest_loot':
        ctx.loot(b);
        bubble(lead(),'快看！蹦出好多宝贝！');
        yield 410;
        roles().forEach((r,i)=>move(r,clampCol(b.col+(i?1:-1)),0));
        yield 740;
        excited();
        break;
      case 'tnt_panic':
        if (!forced && (b.placedBy!=='user' || ctx.played.has(b.id))) return;
        ctx.ignite(b);
        bubble(lead(),'快跑！要砰啦——');
        yield 180;
        roles().forEach((r,i)=>{
          face(r,'surprised');
          move(r,i ? field.cols-1:0,0,{run:true});
        });
        yield 2150;
        excited();
        break;
    }
  }
  function clampCol(col) { return Math.max(0,Math.min(field.cols-1,col)); }
  return {start,stop,pause,resume,play,edit,
    active:()=>!!routine,building:()=>!!build,paused:()=>paused,remaining:current};
}
