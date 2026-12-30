import { createBoard, chooseMove, playMove } from './cabin-board.js';
import { isParlor, isBoard, parlorPrefs } from './cabin-parlor-data.js';
import { meeting } from './cabin-moments.js';
import { createPocketBridge } from './cabin-pocket.js';

// One reservation, one scheduler. The room owns both local seats even when
// two consoles are watching. Routes may synchronously fail while being freed.
export function createParlor(ctx,saved) {
  const prefs=parlorPrefs(saved) || {auto:true,host:0,guest:0,draw:0};
  const bridge=createPocketBridge(ctx.pocketAdapter);
  const random=ctx.random || Math.random;
  let scene, nextAt=ctx.now()+23500, channel=0, fast=false;
  let nextKind=prefs.last?.kind==='four'?'gomoku':'four';

  const snapshot=()=>({...prefs,...(prefs.last && {last:{...prefs.last}})});
  function status() {
    if (!scene) return null;
    const {kind,phase,board,seats}=scene;
    return {kind,phase,...(board && {first:seats[0],ply:board.ply})};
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
    ctx.end();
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
    s.view.finish();
    later(s,board?6400:2100,()=>stop('finish'));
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
    if (!isParlor(kind)) return 'invalid';
    if (scene || ctx.blocked()) return 'busy';
    const actors=ctx.roles();
    if (!actors.length || (actors.length!==2 && isBoard(kind))) return 'need_pair';
    const first=actors.find(r=>r!==prefs.last?.first) || actors[0];
    const seats=[first,...actors.filter(r=>r!==first)];
    // The two doors in a furnished home leave a five-cell-wide interior.
    const site=meeting(ctx,{furniture:true,gaps:[5,4,3]},first,seats[1] || first);
    if (!site) return 'no_table';
    const [a,b]=site.targets, f=ctx.field();
    const targets=site.targets.slice(0,seats.length);
    const x=(f.colToX(a.col)+f.colToX(b.col))/2, y=f.tierTopY(a.row-1);
    const s=scene={kind,origin,phase:'invite',seats,x,y,timers:new Set(),
      width:Math.min(3.35,b.col-a.col-1.68)*f.cellSize,
      board:isBoard(kind)?createBoard(kind):null,variant:channel,fast};
    for (const r of seats) ctx.free(r);
    s.view=ctx.view(s);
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
            play(s);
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
    if (start(nextKind,'auto')==='started') {
      nextKind={four:'tv',tv:'gomoku',gomoku:'record',record:'four'}[nextKind];
    }
  }
  function control(id) {
    const s=scene;
    if (!s || !valid(s)) return;
    if (id==='stop') return stop();
    if (id==='speed' && s.board) {
      fast=s.fast=!fast;
      s.view.speed();
    }
    if (id==='zoom' && ['play','finish'].includes(s.phase)) s.view.zoom();
    if (id==='channel' && s.kind==='tv' && s.phase==='play') flip(s);
    if (id==='rematch' && s.board && s.phase==='finish') {
      stop('switch');
      if (start(s.kind)!=='started') ctx.notice('棋桌先收起来了，等有空地再约一局。');
    }
  }
  return {start,step,stop,control,status,snapshot,
    get busy() {return !!scene;},
    toggle() { prefs.auto=!prefs.auto;ctx.save(); },
  };
}
