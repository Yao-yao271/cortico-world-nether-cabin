import { createBoard, chooseMove, playMove } from './cabin-board.js';
import { PARLOR, isParlor, isBoard, isArcade, needsPair, parlorPrefs, pickArcade } from './cabin-parlor-data.js';
import { createArcade, arcadeResult } from './cabin-arcade.js';
import { meeting } from './cabin-moments.js';
import { createPocketBridge } from './cabin-pocket.js';

const table={furniture:true,gaps:[5,4,3]};

// Both seats share one unobstructed strip. On arrival, keep the original
// positions whenever the pair can meet there and walk back to the door.
export function parlorLanding(ctx,canReturn) {
  const [a,b]=ctx.roles();
  if(!a || !b)return;
  const current=meeting(ctx,table,a,b);
  if(current && canReturn(current.targets[0]))return;
  const floor=meeting({...ctx,canReach:(_,col,row)=>row===0 && canReturn({col,row})},table,a,b);
  return floor?.targets;
}

// One reservation, one scheduler. The room owns both local seats even when
// two consoles are watching. Routes may synchronously fail while being freed.
export function createParlor(ctx,saved) {
  const prefs=parlorPrefs(saved) || {auto:true,host:0,guest:0,draw:0};
  const bridge=createPocketBridge(ctx.pocketAdapter);
  const random=ctx.random || Math.random;
  let scene, nextAt=ctx.now()+23500, channel=0, fast=false;
  let previousKind=prefs.arcade?.last.kind || prefs.last?.kind;

  const snapshot=()=>({...prefs,...(prefs.last && {last:{...prefs.last}}),
    ...(prefs.arcade && {arcade:{rounds:prefs.arcade.rounds,last:{...prefs.arcade.last}}})});
  function status() {
    if (!scene || scene.browse) return null;
    const {kind,phase,board,seats,arcade}=scene;
    return {kind,phase,...(board && {first:seats[0],ply:board.ply}),
      ...(arcade && ['play','finish'].includes(phase) && arcadeResult(arcade))};
  }

  function stop(reason='interrupt') {
    const old=scene;
    if (!old) return;
    scene=null;
    for (const id of old.timers) ctx.cancel(id);
    bridge.end(reason);
    old.view.dispose();
    for (const role of old.seats) ctx.free(role);
    nextAt=ctx.now()+(reason==='finish'?48000+random()*29000:28500);
    ctx.end(old.kind);
  }

  function valid(s) {
    if (s!==scene) return false;
    const roles=ctx.roles();
    if (ctx.blocked() || roles.length!==s.seats.length || s.seats.some(r=>!roles.includes(r)) ||
        (s.origin==='auto' && (!prefs.auto || !ctx.enabled()))) {
      stop();
      return false;
    }
    return true;
  }
  function later(s,ms,fn) {
    const id=ctx.later(()=>{
      s.timers.delete(id);
      if (valid(s)) fn();
    },ms);
    s.timers.add(id);
  }

  function finish(s) {
    s.phase='finish';
    const {board,seats,kind}=s;
    if (board) {
      const winner=board.winner===-1?'draw':seats[board.winner-1];
      prefs[winner]=Math.min(999999,prefs[winner]+1);
      prefs.last={kind,first:seats[0],winner,ply:board.ply};
      ctx.save(true);
    }
    if (s.arcade) {
      prefs.arcade={rounds:Math.min(999999,1+(prefs.arcade?.rounds||0)),last:arcadeResult(s.arcade)};
      ctx.save(true);
    }
    s.view.finish();
    later(s,s.arcade?7600:board?6400:2100,()=>leave(s,'finish'));
  }

  function turn(s) {
    const {board,seats}=s;
    const side=board.turn, actor=seats[side-1];
    if (!playMove(board,chooseMove(board,random),side,board.ply)) return stop();
    s.view.move(actor);
    if (board.winner) return finish(s);
    later(s,fast?330:1320+random()*580,()=>turn(s));
  }
  function play(s) {
    s.phase='play';
    s.view.sit();
    if (s.arcade) {
      const round=s.arcade;
      const live=()=>s.arcade===round && !s.leaving && valid(s);
      s.view.play(live,()=>{
        if (live() && s.phase==='play' && round.done) finish(s);
      });
      return;
    }
    if (s.board) {
      later(s,fast?390:1050,()=>turn(s));
      return;
    }
    // Phone activities are optional leases requested by a human. An automatic
    // outing or a chat command can only play the built-in local program.
    if (s.origin==='manual' && s.seats.length===2 && bridge.available) {
      void bridge.begin(s.kind).then(ok=>{
        if (valid(s)) s.view.connection(ok && bridge.active);
      });
    } else s.view.connection(false);
    if (s.kind==='tv') {
      for (const i of [1,2]) later(s,i*8200,()=>flip(s));
      later(s,25000,()=>finish(s));
    } else {
      const sway=()=>{
        if (s.phase!=='play') return;
        s.view.sway();
        later(s,1333,sway);
      };
      later(s,850,sway);
      later(s,26500,()=>finish(s));
    }
  }

  function flip(s) {
    channel=s.variant=(s.variant+1)%3;
    s.view.change();
  }

  function start(kind,origin='manual') {
    // The hall is a local picker, never a game id in chat or in a save.
    const browse=kind==='hall' && origin==='manual';
    if (browse) kind=prefs.arcade?.last.kind || 'fishing';
    if (kind==='shuffle' && origin==='manual') kind=pickArcade(prefs.arcade?.last.kind,random);
    if (!isParlor(kind)) return 'invalid';
    if (scene || ctx.blocked()) return 'busy';
    const actors=ctx.roles();
    if (!actors.length || (actors.length!==2 && needsPair(kind))) return 'need_pair';
    const first=isArcade(kind)?'host':actors.find(r=>r!==prefs.last?.first) || actors[0];
    const seats=[first,...actors.filter(r=>r!==first)];
    // The two doors in a furnished home leave a five-cell-wide interior.
    const site=meeting(ctx,table,first,seats[1] || first);
    if (!site) return 'no_table';
    const [a,b]=site.targets, f=ctx.field();
    const targets=site.targets.slice(0,seats.length);
    const x=(f.colToX(a.col)+f.colToX(b.col))/2, y=f.tierTopY(a.row-1);
    const s=scene={kind,origin,phase:'invite',browse,seats,x,y,timers:new Set(),
      lastCabinet:prefs.arcade?.last.kind,
      width:Math.min(3.35,b.col-a.col-1.68)*f.cellSize,
      board:isBoard(kind)?createBoard(kind):null,arcade:!browse && isArcade(kind)?createArcade(kind,random):null,variant:channel,fast};
    for (const r of seats) ctx.free(r);
    s.view=ctx.view(s,control);
    s.view.invite();
    const pending=new Set(targets);
    const fail=()=>{
      if (s!==scene) return;
      stop();
      if (origin!=='auto') ctx.notice('没能走到座位，给两边留条路吧。');
    };
    later(s,16000,()=>{ if (pending.size) fail(); });
    later(s,900,()=>{
      s.phase='walk';
      for (const t of targets) {
        if (!valid(s)) return;
        ctx.move(t.role,t.col,t.row,{
          run:Math.abs(ctx.point(t.role).x-f.colToX(t.col))>200,
          onFail:fail,
          onArrive() {
            if (!valid(s) || !pending.delete(t) || pending.size) return;
            for (const {role,col} of targets) {
              const p=ctx.point(role);
              if (Math.hypot(p.x-f.colToX(col),p.y-y)>f.cellSize*.36) return fail();
            }
            if (s.view.arrive) s.view.arrive();
            else play(s);
          },
        });
      }
    });
    return 'started';
  }

  function step() {
    if (scene) { valid(scene); return; }
    if (!prefs.auto || !ctx.enabled() || ctx.now()<nextAt || ctx.roles().length!==2 || !ctx.idle()) return;
    nextAt=ctx.now()+10000;
    const choices=Object.keys(PARLOR).filter(kind=>kind!==previousKind);
    const nextKind=choices[Math.floor(random()*choices.length)];
    if (start(nextKind,'auto')==='started') previousKind=nextKind;
  }
  // The seats stay reserved while walking between machines. A recall, role
  // change or world teardown still calls stop() directly, even mid-transition.
  function leave(s,target) {
    if (!s.view.depart || !s.view.projecting) return stop(target);
    if (s.leaving) return;
    s.leaving=true;
    for (const id of s.timers) ctx.cancel(id);
    s.timers.clear();
    s.view.depart(target,()=>{
      if (!valid(s)) return;
      if (target!=='hall' && target!=='rematch') return stop(target);
      s.leaving=false;
      s.phase='walk';
      s.origin='manual';
      s.browse=target==='hall';
      s.arcade=s.browse?null:createArcade(s.kind,random);
      s.view.arrive();
    });
  }
  function control(id,kind) {
    const s=scene;
    if (!s || !valid(s)) return;
    if (id==='stop') return leave(s,'interrupt');
    if (s.leaving) return;
    if (id==='insert' && s.phase==='walk' && s.view.projecting && isArcade(kind)) {
      if (!s.browse && s.kind!==kind) return;
      s.kind=kind;
      s.browse=false;
      s.arcade ||= createArcade(kind,random);
      return play(s);
    }
    if (id==='hall' && s.arcade && ['play','finish'].includes(s.phase)) return leave(s,'hall');
    if (id==='speed' && s.board) {
      fast=s.fast=!fast;
      s.view.speed();
    }
    if (id==='zoom' && ['play','finish'].includes(s.phase)) s.view.zoom();
    if (id==='channel' && s.kind==='tv' && s.phase==='play') flip(s);
    if (id==='rematch' && (s.board || s.arcade) && s.phase==='finish') {
      if (s.arcade && s.view.depart) return leave(s,'rematch');
      stop('switch');
      if (start(s.kind)!=='started') ctx.notice('等有空地再约一局吧。');
    }
  }
  return {start,step,stop,control,status,snapshot,
    key(e){return !!(scene?.arcade || scene?.browse) && scene.view.key(e);},
    canSeat(){
      const [first,second]=ctx.roles();
      return !!second && !!meeting(ctx,table,first,second);
    },
    get busy() {return !!scene;},
    get projecting() {return !!scene?.view.projecting || (!!scene?.arcade && ['play','finish'].includes(scene.phase));},
    toggle() { prefs.auto=!prefs.auto;ctx.save(); },
  };
}
