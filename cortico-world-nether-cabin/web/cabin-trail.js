import { newTrail, readTrail, exert, land, harvest, eat, share, bake, tend, PATCHES, ITEMS } from './cabin-packs.js';
import { trailView, cabinX } from './cabin-trail-view.js';
import { cabinClock } from './cabin-clock.js';
import { isSolid } from './cabin-blocks.js';
import { MINE_X, cameraTarget } from './cabin-horizon.js';
import { beltItems } from './cabin-satchel.js';
import { farmTargets, workFarm, tickFarm, nextFarm } from './cabin-farm.js';
import { mineTargets, workMine, nextMine, seamAt } from './cabin-mine.js';
import { findResidences, lightResidence, MAX_ROOMS } from './cabin-residence.js';
import { rescuePlan, carePlan, floorGivesWay, bump } from './cabin-team.js';
import { createAgenda } from './cabin-agenda.js';
import { nextAction } from './cabin-outings.js';
import { createTeamwork } from './cabin-teamwork.js';
import { planPicnic } from './cabin-picnic.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const other=r=>r==='host'?'guest':'host';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const places=[.49,1.46,2.44];
const doorRadius=4;

function floorNear(f,x,range) {
  const col=f.xToCol(x),cells=[];
  for(let c=Math.max(0,col-range);c<=Math.min(f.cols-1,col+range);c++) {
    const base=f.at(c,0);
    if(!isSolid(base) && !isSolid(f.at(c,1)) && base?.type!=='bed')cells.push(c);
  }
  return cells.sort((a,b)=>Math.abs(f.colToX(a)-x)-Math.abs(f.colToX(b)-x));
}

export const roomDoorCells=f=>floorNear(f,f.width*cabinX,doorRadius);

// Every route belongs to the current visit. Panning or crossing a threshold
// never opens another window, mounts a new pet, or changes the stage token.
export function createTrail(ctx,saved) {
  const state=readTrail(saved) || newTrail();
  state.span=ctx.outdoor.span;
  let selected='host',drawer='',crossing=false,editor=false,closed=false;
  let last=ctx.now(),nextOuting=last+2400,rest=0;
  let offset=0,panFrame,panTime=0,aim=0,homes=[],hovered,goal=null;
  let lastWheel=-Infinity,offer=null,stride=null,eastEntry=false;
  let injury=null,aidAfter=0;
  const strikes=[];
  const view=trailView({...ctx,command});
  const jobs=new Map();
  const plain=()=>state.scene==='plain';
  const cave=()=>state.scene==='mine';
  const indoors=()=>!plain() && !cave();
  const working=()=>!!ctx.home()?.busy;
  const map=()=>ctx.field();
  const width=()=>map().viewWidth || map().width;
  const active=()=>ctx.roles().includes(selected)?selected:'host';
  const held=()=>ctx.roles().some(ctx.dragging);
  const quiet=()=>closed || crossing || held() || ctx.locked();
  const busy=()=>crossing || jobs.size>0 || !!drawer || agenda.pending;
  const here=()=>homes.find(h=>h.key===state.residence);
  const available=h=>ctx.rooms.has(h.key) || ctx.rooms.size<MAX_ROOMS;
  const preferred=()=>here()?.key ?? homes.find(available)?.key ?? 'cabin';
  const agenda=createAgenda(ctx,state,view,(id,seats)=>{
    goal={id,seats,deadline:ctx.now()+175000,tries:0};
    ctx.root.dataset.outing=id;
    nextOuting=ctx.now()+250;
    changed();
  });
  function dropGoal() {
    goal=null;
    delete ctx.root.dataset.outing;
  }
  function finish(reached=true) {
    if(!closed && !reached && goal && !quiet() && !jobs.size && ctx.autoplay())
      flash(active(),'这次不太顺利，先换个主意吧。','stand');
    dropGoal();
    nextOuting=ctx.now()+(reached?(indoors()?22000:5500)+Math.random()*9500:4300);
  }
  const duo=createTeamwork(ctx,{jobs,state,view,walk,equip,hitSeam,changed:()=>changed(),
    allowed:()=>!quiet() && !drawer && !editor && !working() && ctx.autoplay() &&
      ctx.roles().length===2 && ctx.canRoll() && !ctx.panelOpen(),
    done(kind,ok){
      if(kind==='rescue' && ok)injury=other(state.team.helper);
      if(kind==='mining' && !ok && goal)goal.relayFailed=true;
      if(kind==='picnic')finish(ok);
      else nextOuting=ctx.now()+(ok?1600:4800);
      point();
    },
  });
  function refresh(){
    if (closed || !ctx.home()) return;
    selected=active();
    view.render(state,selected,ctx.home().snapshot(),ctx.autoplay(),working(),drawer);
    duo.syncBridge();
    ctx.root.classList.toggle('trip-editor',editor);
  }
  const changed=(flush=true)=>{ refresh();ctx.save(flush); };
  function scan() {
    homes=findResidences(ctx.outdoor);
    view.homes(homes,ctx.rooms);
  }
  function resize() {
    ctx.root.dataset.scene=state.scene;
    scan();
    view.resize(map(),state.scene,here());
    if(plain())view.scroll(offset);
    refresh();
    point(true);
  }
  function follow(x) {
    const next=Math.round(x);
    if(offset!==next){
      offset=next;
      view.scroll(next);ctx.pan(next);
    }
    view.point(ctx.point(active()),map().cellSize,indoors() || editor || !!drawer || working() || crossing || !!duo.active);
  }
  function pan(now) {
    panFrame=null;
    if(closed)return;
    const delta=clamp(now-panTime,5,64);
    panTime=now;
    const d=aim-offset;
    follow(Math.abs(d)<4?aim:offset+Math.sign(d)*Math.max(1,Math.abs(d)*(1-Math.exp(-delta/78))));
    if(Math.abs(aim-offset)>.55)panFrame=cabinClock.request(pan);
  }
  function nearestDoor() {
    if (!plain()) return 'plain';
    const x=ctx.point(active()).x/width();
    const best=homes.slice().sort((a,b)=>Math.abs(a.center-x*width())-Math.abs(b.center-x*width()))[0];
    if(best && Math.abs(best.center-x*width())<Math.max(4.6*map().cellSize,.135*width()))
      return best.eastX!=null && x*width()>best.center?'east-'+best.key:best.key;
    if (x>1.94)return 'mine';
    return 'cabin';
  }
  function point(snap=false){
    if (closed || !map()) return;
    const p=ctx.point(active()),w=width();
    if (plain() && !held() && !editor) {
      const zone=clamp(Math.floor(p.x/w),0,2);
      if (state.zone!==zone) {state.zone=zone;refresh();}
      aim=cameraTarget(p.x,w);
      if (state.zone===2 && p.x>2.42*w) aim=2*w;
    } else if(!plain()) aim=0;
    if (snap || ctx.reduced() || cabinClock.background || !plain()) {
      if(panFrame!=null)cabinClock.cancel(panFrame);
      panFrame=null;
      follow(aim);
    } else {
      if(panFrame==null && Math.abs(aim-offset)>.55) {
        panTime=ctx.now();panFrame=cabinClock.request(pan);
      }
      follow(offset);
    }
    const target=nearestDoor();
    view.locate(state.zone,cave()?'回地面':target==='mine'?'下矿':target==='cabin'?'进屋':ctx.rooms.has(target.replace(/^east-/,''))?'回家':'入住');
  }
  function input(onFoot=false) {
    if(duo.active)duo.stop();
    agenda.cancel();
    strikes.length=0;injury=null;
    if(!onFoot)release();
    dropGoal();
    nextOuting=ctx.now()+(indoors()?45000:8800);
  }
  function stop(role) {
    const pending=jobs.get(role);
    if (!pending) return;
    if(pending===duo.active)return duo.stop();
    if(pending===offer)return finishOffer(pending);
    jobs.delete(role);
    ctx.stop(role);
    ctx.face(role,'stand');
  }
  function cancel(skipOpening=false){
    agenda.cancel(skipOpening);
    for (const r of [...jobs.keys()]) stop(r);
    input();
  }
  function resumeOpening(){
    // Turning on autoplay is an express invitation. The pointer press also
    // fires input(), whose long indoor grace period is for manual building.
    // Never recreate an invitation after it has been used or dismissed.
    if(agenda.opening && ctx.roles().length===2)nextOuting=ctx.now()+2400;
  }
  function choose(role) {
    if (crossing || !ctx.roles().includes(role)) return;
    selected=role;
    input();
    refresh();point();
  }
  function edit(on) {
    if (crossing || !plain()) return;
    cancel();drawer='';editor=on;
    refresh();point();
  }
  function flash(role,line,expression='happy') {
    if (closed || !ctx.roles().includes(role)) return;
    if (!working() && !ctx.sleeping(role)) ctx.face(role,expression);
    ctx.say(role,line,2050);
  }
  function approach(role,x,omit=new Set(),range=2) {
    return floorNear(map(),x,range).find(c=>!omit.has(c) && ctx.canReach(role,c,0));
  }
  function walk(role,col,options={}) {
    return new Promise(resolve=>{
      ctx.move(role,col,0,{run:state[role].food>0,...options,onArrive:()=>resolve(true),onFail:()=>resolve(false)});
    });
  }
  function workingSpot(role,x,distance){
    const f=map(),otherRole=other(role);
    const partner=ctx.roles().includes(otherRole)?ctx.point(otherRole):null;
    const occupied=partner?(jobs.get(otherRole)?.col ?? f.xToCol(partner.x)):null;
    const omit=new Set(occupied==null?[]:[occupied-1,occupied,occupied+1]);
    const side=x<ctx.point(role).x?1:-1;
    for (const dir of [side,-side]){
      const col=approach(role,x+dir*distance*f.cellSize,omit,1);
      if(col!==undefined && Math.abs(f.colToX(col)-x)>.6*f.cellSize)return col;
    }
    return approach(role,x,omit,3) ?? approach(role,x);
  }
  function nodeFor(id) {
    if (id==='mine') return view.shaft;
    if (id==='cabin') return view.door;
    if (id==='plain') return !cave()?view.returnDoor:null;
    if (id.startsWith('east-'))return view.plaques.get(id.slice(5))?.east;
    return view.plaques.get(id)?.threshold;
  }
  function atDoor(x,y) {
    if (closed || editor || drawer || crossing || cave()) return false;
    const ids=plain()?['cabin','mine',...homes.flatMap(h=>h.eastX==null?[h.key]:[h.key,'east-'+h.key])]:['plain'];
    for (const id of ids) {
      const rect=nodeFor(id)?.getBoundingClientRect();
      if(rect?.width && x-offset>=rect.left-4 && x-offset<=rect.right+4 &&
         y>=rect.top && y<=rect.bottom+map().cellSize*.48)return id;
    }
    return false;
  }
  function hoverDoor(over){
    hovered?.classList.remove('near');
    hovered=over?nodeFor(over):null;
    hovered?.classList.add('near');
  }
  function targetsAt(x,radius=3) {
    const used=new Set(),targets=[];
    for (const role of ctx.roles()) {
      const spaced=new Set([...used].flatMap(col=>[col-1,col,col+1]));
      const col=approach(role,x,spaced,radius) ?? approach(role,x,used,radius);
      if(col===undefined)return null;
      used.add(col);
      targets.push({role,col});
    }
    return targets;
  }
  async function gatherAt(x,limit) {
    const targets=targetsAt(x,doorRadius);
    if (!targets) {ctx.notice('这里走不过去，给两只留一条路吧。');return false;}
    let timer;
    try {
      const ok=await Promise.race([
        Promise.all(targets.map(({role,col})=>walk(role,col,{run:true,limit}))).then(all=>all.every(Boolean)),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(false),8000);}),
      ]);
      if (!ok && !closed) {
        for (const r of ctx.roles())ctx.stop(r);
        ctx.notice('没能走到一起，等站稳后再试。');
      }
      return !closed && ok;
    } finally {clearTimeout(timer);}
  }
  async function cross(id=nearestDoor(),auto=false) {
    if(quiet() || !ctx.canTravel())return false;
    const old=state.scene,house=plain()?homes.find(h=>h.key===id.replace(/^east-/,'')):here();
    // Both thresholds share the same inventory and address. Only the route
    // back to the garden remembers which side we just came through.
    const east=house?.eastX!=null && (plain()?id.startsWith('east-'):eastEntry);
    const porch=east?house.eastX:house?.x;
    if (plain() && !house && !['cabin','mine'].includes(id))return false;
    if (plain() && house && !ctx.rooms.has(house.key) && ctx.rooms.size>=MAX_ROOMS) {
      ctx.notice('已有六间独立新家，其他建筑可以在户外使用。');return false;
    }
    const destination=plain()?(house?'home':id):'plain';
    const x=plain() ? (porch ?? width()*(id==='mine'?MINE_X:cabinX)) : width()*(cave()?.105:cabinX);
    const door=nodeFor(id),animate=!ctx.reduced() && !cabinClock.background;
    if(!auto)cancel();
    drawer='';editor=false;crossing=true;ctx.prepare();
    view.satchel.clear();
    ctx.root.classList.add('trip-transition');
    refresh();point();
    try {
      if(!await gatherAt(x,animate?(Math.abs(ctx.point(active()).x-x)>width()?3050:1750):1))return false;
      for (const r of ctx.roles())ctx.turn(r,x);
      ctx.nod(active());door?.classList.add('open');
      ctx.sound('doorToggle',{x});
      if(animate)await wait(320);
      if(closed)return false;
      view.veil.classList.add('closed');
      if(animate)await wait(205);
      if(closed)return false;
      const w=width();
      if (old==='mine'){
        workMine(state.mine,'exit');
        if(state.team.incident?.run!==state.mine.runs)state.team.incident=null;
      }
      if (destination==='home'){state.residence=house.key;eastEntry=east;}
      const entry=destination==='plain'?
        (old==='mine'?w*MINE_X:old==='home'?porch:undefined):destination==='mine'?w*.18:undefined;
      state.scene=destination;
      ctx.swap(destination,entry);
      resize();
      const outside=old==='home'?(east?'east-':'')+state.residence:old;
      const nextDoor=nodeFor(destination==='plain'?outside:'plain');
      const emerge=animate && !cabinClock.background;
      if(emerge)nextDoor?.classList.add('open');
      const arrival=emerge && entry===undefined?ctx.stepOut(width()*cabinX):null;
      ctx.save(true);
      view.veil.classList.remove('closed');
      if(emerge) {
        await wait(200);nextDoor?.classList.remove('open');await arrival;
      }
      if(closed)return false;
      if(!auto)input();
      else nextOuting=ctx.now()+1150;
      if(destination==='home')flash(active(),'到家啦！','love');
      return true;
    } finally {
      door?.classList.remove('open');view.veil.classList.remove('closed');
      ctx.root.classList.remove('trip-transition');
      crossing=false;refresh();point();
    }
  }
  async function visit(scene,then) {
    const blocked={ok:false,code:'unreachable'};
    if (scene==='cabin' && cave() && !await cross('plain'))return blocked;
    if (scene==='cabin' && plain() && !await cross(preferred()))return blocked;
    if (scene==='plain' && !plain() && !await cross('plain'))return blocked;
    if (closed || crossing) return {ok:false,code:'busy'};
    return then();
  }
  async function collect(role,id,auto=false,ridge=false) {
    if (quiet() || !plain() || editor || working() || drawer || !PATCHES.includes(id)) return;
    const person=state[role];
    if (state.regrow[id] || person.bag[id]>=99) {
      if(!auto)ctx.notice(state.regrow[id]?'还要等 '+state.regrow[id]+' 秒。':'背包里的'+ITEMS[id].name+'已经满了。');
      return;
    }
    const x=(ridge ? view.extra(id).at:view.patchPositions[id])*width();
    const col=workingSpot(role,x,1.14);
    if (col===undefined) { if(!auto)ctx.notice('过不去啦，清出一条小路吧。');return; }
    const side=map().colToX(col)<x?-1:1;
    stop(role);
    const task={id,auto,col};
    jobs.set(role,task);
    const current=()=>!closed && !crossing && jobs.get(role)===task && ctx.roles().includes(role);
    try {
      if(!await walk(role,col,{limit:3600}) || !current()) return;
      ctx.turn(role,x);
      const hard=id==='wood'||id==='stone';
      const gear=ctx.home().snapshot();
      const tool=id==='wood' && gear.axe?'axe':id==='stone' && gear.pick?'pick':null;
      if(tool) {
        equip(role,tool,false);
        if(!ctx.reduced())await wait(295);
      }
      for(let i=0;i<(hard?3:1);i++){
        if (!current() || state.regrow[id]) return;
        if(!ctx.reduced()) {ctx.nod(role);view.action(id,310,ctx.hand(role),tool,-side,ridge);}
        ctx.sound(hard?'blockCrack':'flower',{x});
        await wait(ctx.reduced()?40:345);
      }
      if (!current()) return;
      const n=harvest(state,role,id,ctx.home().snapshot());
      if (!n) return;
      const hand=ctx.hand(role);
      if(!ctx.reduced())view.pass(id,{x,y:hand.y},hand);
      if(!tool)equip(role,id,false);
      ctx.spark(hand,'✦','#fff4a8',6);
      ctx.sound('blockPickup',hand);
      flash(role,ITEMS[id].name+' +'+n);
      changed();
    } finally { if(jobs.get(role)===task) jobs.delete(role); }
  }
  function release(key) {
    if(!stride || key && key!==stride.key)return;
    clearTimeout(stride.timer);
    stride=null;
  }
  function startWalk(key) {
    release();
    const r=active(),dir=['a','arrowleft'].includes(key)?-1:1;
    const step=stride={key,dir};
    function move(first) {
      if(stride!==step)return;
      if(quiet() || drawer || editor || indoors() || working() || ctx.panelOpen() ||
          r!==active() || cabinClock.paused || document.hidden)return release();
      if(first || !ctx.moving(r)){
        const f=map(),start=f.xToCol(ctx.point(r).x);
        // Aim past a closed door or low step so the route planner can open
        // the door or hop the obstacle instead of picking our current cell.
        let dest=start+dir*(first?1:2);
        if(dest<0 || dest>=f.cols)dest=start+dir;
        if(dest<0 || dest>=f.cols)return release();
        for(let i=0;i<2 && isSolid(f.at(dest,0));i++)dest+=dir;
        if(dest<0 || dest>=f.cols || !ctx.canReach(r,dest,0))return release();
        ground(f.colToX(dest),true);
      }
      if(stride===step)step.timer=setTimeout(()=>move(false),first?180:45);
    }
    move(true);
  }
  function ground(x,onFoot=false) {
    if (quiet() || indoors() || editor || working() || drawer) return;
    const r=active();
    input(onFoot);stop(r);
    const col=approach(r,x);
    if(col===undefined) return ctx.notice('路被挡住了，换个地方试试。');
    const task={};
    jobs.set(r,task);
    void walk(r,col,{limit:3200}).finally(()=>{
      if(jobs.get(r)===task){jobs.delete(r);ctx.save(false);}
    });
    if(plain() && ctx.roles().length===2) {
      const partner=other(r);
      if(!jobs.has(partner) && Math.abs(ctx.point(partner).x-x)>width()*.48){
        const near=approach(partner,x+Math.sign(ctx.point(partner).x-x)*map().cellSize*3);
        if(near!==undefined)escort(partner,near);
      }
    }
  }
  function equip(role,id,handItem=false) {
    if(!closed && !drawer && !crossing && !cabinClock.background)
      view.satchel.roll(role,id,state,ctx.home().snapshot(),{handItem});
  }
  function wheel(delta,id) {
    if(editor || !ctx.canRoll() || ctx.panelOpen())return false;
    if(quiet() || drawer || working() || offer)return true;
    input();
    const now=ctx.now();
    if(!id && now-lastWheel<68)return true;
    lastWheel=now;
    const role=active(),stock=ctx.home().snapshot(),bag=state[role].bag;
    const items=beltItems(bag,stock);
    if(!items.length) {ctx.notice('背包还是空的，去田野领点种子吧。');return true;}
    const prev=items.indexOf(view.satchel.current(role));
    const step=Math.sign(delta);
    const index=prev<0?(step>0?0:items.length-1):(prev+step+items.length)%items.length;
    const key=id && items.includes(id)?id:items[index];
    view.satchel.roll(role,key,state,stock,{manual:true,step});
    return true;
  }
  // One job owns both participants. Nothing leaves a backpack until contact.
  // A door, a drag, a new route or a solo switch cancels both halves.
  function finishOffer(task) {
    if(!task || offer!==task)return;
    offer=null;
    for(const anim of task.animations)anim?.cancel();
    for(const r of [task.from,task.to]) {
      if(jobs.get(r)!==task)continue;
      jobs.delete(r);
      ctx.stop(r);ctx.gaze(r,null);
      view.satchel.putAway(r);
    }
  }
  async function toss(from,id,auto=false,feed=false) {
    const to=other(from),bag=state[from].bag;
    const hint=line=>{if(!auto)ctx.notice(line);};
    if(quiet() || editor || drawer || working() || offer || !ctx.canRoll())return;
    if(ctx.roles().length!==2)return hint('等伙伴来了一起玩吧。');
    if(!Object.hasOwn(ITEMS,id))return hint('共用的工具谁都能拿。');
    if(!bag[id] || state[to].bag[id]>=99)return hint('手里没货，或伙伴的背包已经满了。');
    if(ctx.occupied())return hint('等伙伴站稳再抛给她吧。');
    const task={from,to,animations:[]};
    offer=task;
    jobs.set(from,task);jobs.set(to,task);
    const current=()=>offer===task && !quiet() && !drawer && !editor && ctx.roles().length===2;
    try {
      const origin=ctx.point(from).x,f=map(),dist=Math.abs(origin-ctx.point(to).x);
      const reach=Math.min(.38*width(),9*f.cellSize);
      if(dist>reach || dist<2.45*f.cellSize){
        const side=origin<ctx.point(to).x?1:-1;
        const gap=Math.min(reach*.8,5.5*f.cellSize);
        const col=approach(to,origin+side*gap) ?? approach(to,origin-side*gap);
        if(col===undefined || !await walk(to,col,{limit:2600}) || !current())return;
      }
      const dest=ctx.point(to).x,dir=dest>origin?1:-1;
      if(Math.abs(origin-dest)>reach+f.cellSize)return hint('太远了，等她走近一点。');
      ctx.turn(from,dest);ctx.turn(to,origin);
      const animate=!ctx.reduced() && !cabinClock.background;
      if(animate) {
        ctx.gaze(to,{x:-dir,y:-.25});
        if(!view.satchel.visible(from)) {
          equip(from,id,true);
          await wait(385);
          if(!current())return;
        }
        task.animations.push(view.gesture(from,'throw',dir));
        await wait(235);
        if(!current())return;
        view.satchel.putAway(from);
        const a=ctx.hand(from),b=ctx.hand(to);
        const ms=clamp(Math.abs(a.x-b.x)*1.3+380,480,815);
        ctx.sound('itemPop',a);
        ctx.gaze(from,{x:dir,y:-.65});ctx.gaze(to,{x:-dir,y:-.85});
        const flight=view.toss(id,a,b,ms);
        task.animations.push(flight);
        await wait(ms-215);
        if(!current())return;
        task.animations.push(view.gesture(to,'catch',-dir));
        ctx.gaze(to,{x:-dir*.5,y:-.32});
        await wait(215);
        if(!current())return;
      }
      if(!share(state[from],state[to],id))return;
      if(feed && eat(state[to],id)){
        state.team.gifts=bump(state.team.gifts);
        ctx.sound('cake',ctx.point(to));ctx.nod(to);
      }
      // Let the receiver settle back onto the ground after the catch.
      if(animate)task.animations.pop();
      finishOffer(task);
      equip(to,id,true);
      ctx.face(to,'love');ctx.face(from,'happy');
      ctx.sound('blockPickup',ctx.hand(to));
      ctx.spark(ctx.hand(to),'✦','#ffe67b',5);changed();
    } finally {finishOffer(task);}
  }
  function useHeld() {
    const r=active(),person=state[r],id=view.satchel.current(r);
    if(!id || quiet() || working() || drawer || editor || offer)return;
    if (ITEMS[id]?.food) {
      if(!eat(person,id))return ctx.notice(person.bag[id]?'已经吃饱啦。':'这份食物吃完了。');
      equip(r,id,true);ctx.nod(r);ctx.sound('cake',ctx.point(r));flash(r,'好吃！','love');changed();return;
    }
    if(id==='water' || id==='seed') {
      if(!plain())return ctx.notice('先出门，再去向阳田野吧。');
      const plant=farmTargets(state.farm).find(p=>p.kind===(id==='water'?'water':'sow'));
      if(!plant)return ctx.notice('等这一茬庄稼长大吧。');
      return void fieldwork(r,plant.id);
    }
    if(id==='copper' || id==='crystal')return command('light-house');
    if(id==='wood' || id==='stone') {
      const total=ctx.home().deposit(person);
      if(total && (total.wood || total.stone)){
        ctx.sound('itemPop',ctx.point(r));flash(r,'建材送到了！');changed();
      }else ctx.notice('共用工作台装不下了。');
      return;
    }
    if(id==='pick' && cave())return near();
    if((id==='axe'||id==='pick') && plain())return void collect(r,id==='pick'?'stone':'wood',false,state.zone===2);
    if(id==='wheat' && bake(person)){
      equip(r,'pie',true);flash(r,'新鲜出炉！');ctx.sound('craftSuccess',ctx.point(r));changed();return;
    }
    ctx.notice(id==='wheat'?'烤派需要两份麦穗和一颗红莓。':'在平原或矿洞里使用工具吧。');
  }
  async function escort(role,col) {
    stop(role);
    const task={escort:true};jobs.set(role,task);
    try {return await walk(role,col,{limit:3300,run:true});}
    finally {if(jobs.get(role)===task)jobs.delete(role);}
  }
  async function travel(zone,auto=false) {
    if (!plain() || quiet() || working() || drawer || editor || !Number.isInteger(zone) || !places[zone]) return false;
    const to=targetsAt(places[zone]*width(),5);
    if(!to) {ctx.notice('路上有积木挡着，先清出一条路吧。');return false;}
    for (const r of [...jobs.keys()])stop(r);
    if(!auto)input();
    const ok=await Promise.all(to.map(({role,col})=>escort(role,col)));
    if(closed || crossing || !plain() || !ok.every(Boolean))return false;
    state.zone=zone;
    if(auto)nextOuting=ctx.now()+1300;
    changed();
    return true;
  }
  function mineTools(role) {
    return {pick:ctx.home().snapshot().pick,
      room:Object.fromEntries(['stone','copper','crystal'].map(id=>[id,99-state[role].bag[id]]))};
  }
  function hitSeam(role,target,auto) {
    const result=workMine(state.mine,target.id,mineTools(role));
    if(!result.ok)return result;
    const person=state[role],x=target.x*width(),hand=ctx.hand(role);
    exert(person,result.effort);
    view.mine.effect(target.id);
    const item=Object.keys(result.reward || {})[0];
    if(item){
      person.bag[item]+=result.reward[item];
      if(auto && floorGivesWay(state,ctx.roles(),role,target.index)){
        strikes.push({role,index:target.index,run:state.mine.runs});
      }
      if(!ctx.reduced())view.pass(item,{x,y:hand.y},hand);
      equip(role,item,true);
    }
    ctx.sound(item?'blockBreak':'blockCrack',{x});
    if(!ctx.reduced())ctx.spark({x,y:hand.y},'✦','#90f4ff',4);
    flash(role,result.message);
    changed();
    return result;
  }
  async function descend(target,auto) {
    if(!cave() || quiet() || !ctx.canTravel())return;
    if(!auto)cancel();
    crossing=true;
    ctx.root.classList.add('trip-transition');
    try {
      if(!await gatherAt(target.x*width(),1650))return;
      const animation=!ctx.reduced() && !cabinClock.background;
      view.veil.classList.add('closed');
      if(animation)await wait(220);
      if(closed)return;
      const result=workMine(state.mine,target.id);
      if (!result.ok)return;
      for(const role of ctx.roles())exert(state[role],result.effort);
      ctx.sound('doorToggle',ctx.point(active()));
      ctx.swap('mine',width()*(target.kind==='down'?.21:.80));
      resize();changed();
      flash(active(),result.message);
    } finally {
      view.veil.classList.remove('closed');ctx.root.classList.remove('trip-transition');
      crossing=false;
      refresh();point();
    }
  }
  async function fieldwork(role,id,auto=false) {
    if(quiet() || indoors() || working() || drawer || editor)return;
    const below=cave();
    const target=(below?mineTargets(state.mine):farmTargets(state.farm)).find(t=>t.id===id);
    if(!target)return;
    if(target.kind==='exit')return cross('plain',auto);
    if(below && target.kind!=='dig')return descend(target,auto);
    const x=(target.x+(below?0:1))*width();
    const col=workingSpot(role,x,below?1.68:1.36);
    if(col===undefined){if(!auto)ctx.notice('这边过不去，清理一下脚下吧。');return;}
    const side=map().colToX(col)<x?-1:1;
    stop(role);
    const task={id,auto,col},person=state[role];
    jobs.set(role,task);
    const current=()=>!closed && !crossing && jobs.get(role)===task && ctx.roles().includes(role);
    try {
      if(!await walk(role,col,{limit:3000}) || !current())return;
      const hand=ctx.hand(role);
      const type=target.kind;
      ctx.turn(role,x);
      const tool=below?(mineTools(role).pick?'pick':null):type==='water'?'water':type==='sow'?'seed':null;
      if(tool){
        equip(role,tool,tool==='seed');
        if(!ctx.reduced())await wait(325);
        if(!current())return;
      }
      ctx.nod(role);
      if(below && !ctx.reduced())view.action('vein',315,ctx.hand(role),tool,-side);
      if(!ctx.reduced())await wait(below?250:165);
      if(!current())return;
      if(below){
        const result=hitSeam(role,target,auto);
        if(!result.ok && !auto)ctx.notice(result.message);
        return;
      }
      const result=workFarm(state.farm,id,person.bag);
      if (!result.ok) {if(!auto)ctx.notice(result.message);return;}
      if(result.effort)exert(person,result.effort);
      view.farm.effect(id,ctx.hand(role),ctx.effects);
      ctx.sound(type==='sow'?'blockPlace':'flower',{x});
      if(result.item)equip(role,result.item,true);
      if(!ctx.reduced())ctx.spark({x,y:hand.y},'✦','#fff7ac',4);
      flash(role,result.message);changed();
    }finally{if(jobs.get(role)===task)jobs.delete(role);}
  }
  function near() {
    if(quiet() || indoors() || working() || drawer || editor)return;
    const role=active(),x=ctx.point(role).x/width();
    if(cave() || state.zone===1){
      let list=cave()?mineTargets(state.mine):farmTargets(state.farm);
      if(cave()){
        const dig=list.filter(t=>t.kind==='dig');
        if(!dig.length)return void fieldwork(role,nextMine(state.mine,mineTools(role)));
        list=dig;
      }else if (state[role].bag.seed || list.some(t=>['water','harvest'].includes(t.kind))){
        list=list.filter(t=>t.kind!=='seeds');
      }
      if(!list.length)return ctx.notice('庄稼正在长大，过一会儿再来吧。');
      const distance=t=>Math.abs(t.x+(cave()?0:1)-x);
      const target=list.sort((a,b)=>distance(a)-distance(b))[0];
      return void fieldwork(role,target.id);
    }
    const ridge=state.zone===2;
    const dx=id=>Math.abs((ridge?view.extra(id).at:view.patchPositions[id])-x);
    const id=(ridge?['wood','stone']:PATCHES.slice()).sort((a,b)=>dx(a)-dx(b))[0];
    void collect(role,id,false,ridge);
  }
  function command(id){
    if (closed || crossing) return;
    if(id==='local-choice')return agenda.skip();
    input();
    if (id==='close') { drawer='';refresh();return; }
    if (id==='exit') return ctx.exit();
    if (quiet()) return;
    if (id==='auto') { cancel();ctx.action('autoplay');refresh();return; }
    if (id==='sound') { ctx.soundToggle();refresh();return; }
    if (id.startsWith('go-'))return void travel(Number(id.slice(3)));
    if (id.startsWith('live-'))return void cross(id.slice(5));
    if (id==='cottage')return void cross('cabin');
    if (id==='mine')return void cross('mine');
    if (id==='near')return near();
    if (id==='toss')return void toss(active(),view.satchel.current(active()));
    if (id==='use-held')return useHeld();
    if (id.startsWith('roll-')){drawer='';refresh();wheel(0,id.slice(5));return;}
    if (id==='light-house') {
      if (state.scene!=='home')return ctx.notice('先入住自建房，再用一份铜矿和一颗水晶点亮星灯。');
      if (state.lights.includes(state.residence))return ctx.notice('星灯已经点亮啦。');
      if (!lightResidence(state,active()))return ctx.notice('还需要随身携带一份铜矿和一颗水晶，伙伴可以在背包里转赠。');
      equip(active(),'crystal',true);
      ctx.sound('craftSuccess',ctx.point(active()));
      ctx.spark({x:width()*.5,y:map().height*.24},'✦','#95ffff',15);
      flash(active(),'以后在家也能看星星了。','love');changed();return;
    }
    if (id==='switch') return choose(other(active()));
    if (id==='host' || id==='guest') {
      if (id!==active()) return choose(id);
      id='bag';
    }
    if (id==='bag'||id==='help') {
      finishOffer(offer);
      ctx.closePanels();
      drawer=drawer===id?'':id;refresh();return;
    }
    if (id==='cross') return void cross();
    if (id==='lounge') return void visit('cabin',ctx.lounge);
    if (id==='hall') return void visit('cabin',()=>ctx.lounge(true));
    if (id==='home') { cancel();return ctx.startHome(); }
    if (id==='blocks') { edit(true);return ctx.action('build'); }
    const r=active(),p=state[r];
    if (id.startsWith('get-')) return void collect(r,id.slice(4));
    if (id.startsWith('ridge-'))return void collect(r,id.slice(6),false,true);
    if (id.startsWith('farm-') || id.startsWith('mine-'))return void fieldwork(r,id.slice(5));
    if (!drawer) return;
    if (id==='store' && !working()) {
      const n=ctx.home().deposit(p);
      if (!n || !n.wood && !n.stone) return;
      ctx.sound('itemPop',ctx.point(r));
      changed();return;
    }
    if (id.startsWith('craft-') && !working()) {
      const tool=id.slice(6);
      if (!['axe','pick'].includes(tool)) return;
      drawer='';cancel();refresh();
      void visit('plain',()=>{
        ctx.home().deposit(p);changed();
        const code=ctx.home().request({action:'craft',tool});
        if(code!=='started')ctx.notice(code==='done'?'工具已经做好了。':'工作台旁没有空地，先清出通道吧。');
      });
      return;
    }
    if (id==='bake' && bake(p)) {
      ctx.sound('craftSuccess',ctx.point(r));flash(r,'刚出炉的浆果派！');
    } else if (id.startsWith('eat-') && eat(p,id.slice(4))) {
      ctx.sound('cake',ctx.point(r));flash(r,'啊呜～');
    } else if (id.startsWith('give-') && ctx.roles().length===2 && share(p,state[other(r)],id.slice(5))) {
      ctx.sound('itemPop',ctx.point(r));flash(other(r),'收到'+ITEMS[id.slice(5)].name+'啦！','love');
    } else return;
    changed();
  }
  function key(k,repeat) {
    if (closed || crossing) return true;
    if((duo.active || agenda.pending || goal) && !repeat && [' ', 'q','r','b','x','h','g','j','c','v','e','escape'].includes(k))input();
    const bare=!indoors()&&!editor;
    if(drawer){
      if(!repeat && ['escape','i','?'].includes(k)) command('close');
      else if(!repeat && ['1','2'].includes(k)) choose(k==='1'?'host':'guest');
      return !['enter','tab',' '].includes(k);
    }
    if (ctx.panelOpen()) return false;
    if (!editor && ctx.canRoll() && (k==='['||k===']'))return wheel(k===']'?1:-1);
    if (!editor && ctx.canRoll() && (k==='r' || k==='q') && view.satchel.visible(active())) {
      if(!repeat)command(k==='q'?'toss':'use-held');
      return true;
    }
    if (k==='f'||k==='i'||k==='?') {
      if(!repeat)command(k==='f'?'cross':k==='i'?'bag':'help');
      return true;
    }
    if (!bare) return false;
    if(k==='m'||k==='t'||k==='home'){
      if(!repeat){
        if(cave())void cross('plain');
        else if(k==='m')command('mine');
        else command(k==='t'?'go-1':'go-0');
      }
      return true;
    }
    if (['arrowleft','a','arrowright','d'].includes(k)) {
      if(!repeat)startWalk(k);
      return true;
    }
    if (k==='e') {if(!repeat)command('near');return true;}
    if (k===' ') {
      const r=active();
      if (!repeat && !quiet() && !working() && (!ctx.moving(r) || stride && jobs.has(r))) {
        input(!!stride);stop(r);
        const p=ctx.point(r),f=map(),dir=stride?.dir || 0;
        let dx=0;
        for(let n=1;dir && n<=2;n++){
          const col=f.xToCol(p.x)+dir*n;
          if(col<0 || col>=f.cols || [0,1,2].some(row=>isSolid(f.at(col,row))))break;
          dx=dir*n*f.cellSize;
        }
        ctx.jump(r,p.x+dx,p.y,f.cellSize*1.8,535);
        ctx.sound('jump',p);exert(state[r],6);changed(false);
      }
      return true;
    }
    if (k==='1'||k==='2') { if(!repeat)choose(k==='1'?'host':'guest');return true; }
    if (k==='b'||k==='x') {if(cave())return true;edit(true);return false;}
    if (k==='g') { if(!repeat)command('lounge');return true; }
    if (k==='j') { if(!repeat)command('hall');return true; }
    if (k==='c') { if(!repeat)void visit('cabin',ctx.company);return true; }
    return !['h','escape'].includes(k);
  }
  function hit(role,tiles) {
    const n=land(state[role],tiles);
    if (n) {
      if(ctx.roles().length===2)injury=role;
      ctx.spark(ctx.point(role),'−'+n,'#ff7053',2);
      changed(false);
    }
  }
  function daily(second) {
    let dirty=tickFarm(state.farm,{rain:ctx.root.dataset.weather==='rain'}),saveNow=false;
    for(const id of PATCHES)if(state.regrow[id]){state.regrow[id]--;dirty=true;}
    if(ctx.autoplay() && !quiet() && !working() && !editor && !ctx.occupied() && ctx.canRoll() && ctx.now()>=aidAfter){
      const plan=carePlan(state,ctx.roles(),injury);
      injury=null;
      if(plan){
        aidAfter=ctx.now()+6000;
        void toss(plan.from,plan.id,true,true);
      }
    }
    for(const role of ctx.roles()){
      const person=state[role];
      if(ctx.moving(role) || working()){exert(person,1);dirty=true;}
      if(working() || ctx.moving(role) || ctx.locked() || held() || jobs.has(role))continue;
      const asleep=ctx.sleeping(role);
      // Cross-seat food has to go through carePlan and a successful catch.
      // Self-care must not bypass a cancelled toss or take a sicker pet's last bite.
      const result=ctx.autoplay() && !asleep && !ctx.occupied() && tend(person);
      if(result){
        equip(role,result.id,true);
        flash(role,result.cooked?'烤好啦，趁热吃！':'先吃点'+ITEMS[result.id].name+'～','love');
        ctx.sound(result.cooked?'craftSuccess':'cake',ctx.point(role));
        saveNow=true;
      } else if(person.hp<20 && person.food>=14 && (asleep || !ctx.occupied()) && second%(asleep?3:12)===0){
        person.hp++;dirty=true;
      }
    }
    if(saveNow || (dirty && second%5===0))ctx.save(false);
  }
  function surroundings() {
    const plots=farmTargets(state.farm);
    const parlor=ctx.parlor();
    return {
      farm:plots.some(t=>t.kind!=='seeds'),ripe:plots.some(t=>t.kind==='harvest'),
      build:!ctx.home().complete && !ctx.home().paused && !homes.length && !ctx.outdoor.detectHouses().length,
      home:preferred(),lamp:homes.find(h=>available(h) && !state.lights.includes(h.key))?.key,
      parlor:parlor.auto && (!!goal || !indoors() || ctx.canSeat()),
      lastWinner:parlor.last?.winner,rain:ctx.root.dataset.weather==='rain',
    };
  }
  function travelFor(job,action,end=false) {
    const trip=action.kind==='door'?cross(action.target,true):travel(action.zone,true);
    void trip.then(ok=>{
      if(!closed && goal===job && (!ok || end))finish(ok);
    });
  }
  function mineStep(job,list) {
    const targets=mineTargets(state.mine),claimed=new Set();
    const dig=targets.filter(t=>t.kind==='dig');
    // One drop, regardless of who finishes the seam. A fall may interrupt
    // this work, then the same task rechecks the remaining rock.
    if(list.length===2 && dig.length===1 && !job.relayFailed){
      const target=dig[0],pick=mineTools('host').pick;
      if(seamAt(state.mine,target.index).remaining>(pick?2:1) &&
         list.every(r=>nextMine(state.mine,mineTools(r))===target.id) &&
         duo.enter('mining',{target,pick}))return;
    }
    for(const r of list) {
      const options=mineTools(r);
      const first=nextMine(state.mine,options);
      const target=dig.find(t=>t.id===first && !claimed.has(first)) ||
        dig.find(t=>!claimed.has(t.id) && options.room[{石料:'stone',铜矿:'copper',水晶:'crystal'}[t.name]]>=(t.name==='石料'?2:1));
      if(target){
        claimed.add(target.id);
        void fieldwork(r,target.id,true);
      }
    }
    if(!claimed.size){
      const down=targets.find(t=>t.kind==='down');
      if(down)void fieldwork(active(),down.id,true);
      else travelFor(job,{kind:'door',target:'plain'},true);
    }
  }
  function gardenStep(job,list,now) {
    job.gardenUntil??=now+17000+Math.random()*16000;
    const targets=farmTargets(state.farm),claimed=new Set();
    const ready=targets.some(t=>t.kind==='harvest');
    const thirsty=targets.find(t=>t.kind==='water' && t.item==='wheat') || targets.find(t=>t.kind==='water');
    if(!job.splash && list.length===2 && thirsty && !ready && ctx.root.dataset.weather!=='rain' &&
       list.every(r=>state[r].hp>6 && state[r].food>4)) {
      job.splash=true;
      if(Math.random()<.46 && duo.enter('water',thirsty))return;
    }
    if(!job.shared && list.length===2) {
      const grower=list.find(r=>state[r].bag.carrot>=3 && !state[other(r)].bag.carrot);
      if(grower) {job.shared=true;void toss(grower,'carrot',true);return;}
    }
    if(now>job.gardenUntil && !ready)return finish();
    for(const r of list){
      const bag=state[r].bag;
      let id=nextFarm(state.farm,bag);
      if(!id)continue;
      if(claimed.has(id))id=targets.find(t=>!claimed.has(t.id) &&
        (t.kind==='water' || t.kind==='harvest' && bag[t.item]<96 || t.kind==='sow' && bag.seed))?.id;
      if(!id)continue;
      claimed.add(id);
      void fieldwork(r,id,true);
    }
    if(!claimed.size)finish();
  }
  function forage(job,list) {
    const choices=PATCHES.filter(item=>!state.regrow[item]);
    const tasks=[];
    for(const r of list) {
      const legal=choices.filter(k=>state[r].bag[k]<99);
      if(!legal.length)continue;
      const item=state[r].food<10 && legal.includes('berry')?'berry':legal[Math.floor(Math.random()*legal.length)];
      choices.splice(choices.indexOf(item),1);
      tasks.push(collect(r,item,true));
    }
    // When the bushes are bare they can still walk across the meadow.
    if(!tasks.length)return travelFor(job,{kind:'travel',zone:1},true);
    void Promise.all(tasks).then(()=>{if(goal===job)finish();});
  }
  function run(job,list,env,now) {
    const action=nextAction(job.id,state,list,env);
    nextOuting=now+1950;
    // A blocked path or a full inventory should retire just this intention.
    // Waiting for a real regrowth timer is not a failed action.
    if(action.kind!=='wait') {
      const mark=[action.kind,state.scene,state.zone,state.mine.depth,state.mine.hits.join(''),
        state.farm.plots.map(p=>p.age+Number(p.wet)).join(),...list.map(r=>Object.values(state[r].bag).join())].join('/');
      job.tries=mark===job.mark?job.tries+1:0;
      job.mark=mark;
      if(job.tries>=3)return finish(false);
    }
    switch(action.kind) {
      case 'wait':return;
      case 'door':case 'travel':return travelFor(job,action);
      case 'dig':return mineStep(job,list);
      case 'farm':return gardenStep(job,list,now);
      case 'roam':return forage(job,list);
      case 'pass':return void toss(action.role,action.item,true);
      case 'harvest':return void collect(action.role,action.item,true);
      case 'picnic':
        if(!duo.enter('picnic',planPicnic(state)))finish(false);
        return;
      case 'lamp':
        if(!lightResidence(state,action.role))return finish(false);
        equip(action.role,'crystal',true);
        flash(action.role,'用矿洞里的水晶做了一盏灯！','love');
        ctx.sound('craftSuccess',ctx.point(action.role));changed();
        return finish();
      case 'play':
        if(!ctx.play(action.game))return finish(false);
        job.started=true;
        return;
      case 'build':
        // A building picked during this visit reuses the saved plan and
        // construction engine. Never commission a second model discussion.
        if(!env.build || ctx.home().start(true,undefined,{outing:true}))return finish(false);
        job.started=true;
        return;
      default:return finish();
    }
  }
  function step() {
    const now=ctx.now();
    if(duo.active && (!ctx.autoplay() || ctx.roles().length!==2))duo.stop();
    if(closed||crossing||cabinClock.paused||drawer) {last=now;return;}
    if(now-last>=1000){last+=1000;if(now-last>1000)last=now;daily(++rest);refresh();}
    point();
    if(agenda.pending){
      if(working() || editor || quiet())agenda.cancel();
      else agenda.advance();
      return;
    }
    const list=ctx.roles();
    if(!ctx.autoplay() || goal && goal.seats.length!==list.length) {
      if(goal)cancel();
      return;
    }
    if(!list.length||editor||quiet()||working()||now<nextOuting||ctx.occupied()||jobs.size||
       !ctx.canRoll()||ctx.panelOpen())return;
    if(cave() && strikes.length && duo.enter('rescue',rescuePlan(state,list,strikes.splice(0))))return;
    if(goal?.started)return finish();
    if(goal && now>goal.deadline)return finish(false);
    const env=surroundings();
    if(!goal)return agenda.begin(list,env);
    run(goal,list,env,now);
  }
  function freeze(){
    if(panFrame!=null)cabinClock.cancel(panFrame);
    closed=true;cancel();duo.close();
    view.freeze();
  }
  function close(){
    if (!closed) freeze();
    ctx.pan(0);
    view.remove();
    ctx.root.classList.remove('trip-editor','trip-transition','trip-editing','trip-calling');
    delete ctx.root.dataset.scene;
    delete ctx.root.dataset.light;
    delete ctx.root.dataset.weather;
    ctx.root.style.removeProperty('--trip-floor');
  }
  return {state,plain,busy,cancel,choose,key,release,step,point,hit,edit,cross,visit,resize,refresh,ground,freeze,close,atDoor,hoverDoor,input,
    scan,wheel,equip,resumeOpening,get offset(){return offset;},
    get choosing(){return agenda.pending;},
    get intention(){return goal?.id;},
    get reserved(){return agenda.pending || !!goal || ctx.autoplay() && agenda.opening && ctx.now()+2600>=nextOuting;},
    get crossing(){return crossing;},get editor(){return editor;},get drawer(){return !!drawer;},
    get cooperation(){return duo.active?.kind;},
    work(r,n){exert(state[r],n);refresh();},
    showBag(){command('bag');}};
}
