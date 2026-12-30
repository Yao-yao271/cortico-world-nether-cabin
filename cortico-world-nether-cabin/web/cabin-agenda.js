import { localTalk, optionsFor, remember } from './cabin-outings.js';
import { isArcade } from './cabin-parlor-data.js';

// Exactly one opening per arrival. The rest of a visit is driven by local
// opportunities. A late model answer can never resurrect a dismissed idea.
export function createAgenda(ctx,state,view,accept) {
  let opening=ctx.arrival,meeting=null;
  const clear=()=>{
    for(const r of ctx.roles())ctx.clearBubble?.(r);
    view.discuss(null);
  };
  function cancel(skipOpening=false) {
    if(skipOpening)opening=false;
    if(!meeting)return;
    const old=meeting;
    meeting=null;
    old.controller?.abort();
    clear();
  }
  function show(m) {
    if(m.opening)view.discuss({mode:m.mode,arcade:m.arcade,lines:m.lines.slice(0,m.shown),fallback:m.fallback,
      activity:m.shown===m.lines.length?m.activity:null,waiting:!m.activity});
  }
  function local(m) {
    if(meeting!==m)return;
    if(m.controller){
      m.controller.abort();
      m.controller=null;m.fallback=true;
      // If both proposals arrived but the deciding turn did not, keep
      // their shortlist. No unconfirmed line becomes a saved instruction.
      const choices=[...new Set(m.lines.map(l=>l.activity).filter(id=>m.options.includes(id)))];
      if(choices.length===2)m.options=choices;
      clear();
    }
    m.mode='local';
    const result=localTalk(state,m.seats,m.options,m.env,m.opening);
    m.activity=result.activity;
    m.lines=result.lines;
    m.shown=0;
    m.next=ctx.now();
    show(m);
  }
  async function ask(m) {
    const {signal}=m.controller;
    let result;
    try {
      result=await ctx.consult({topic:'outing',options:m.options},signal,reply=>{
        if(meeting===m && !signal.aborted && m.lines.length<3)m.lines.push(reply);
      });
    } catch { /* No confirmed consensus. Leave both sessions alone. */ }
    if(meeting!==m || signal.aborted)return;
    if(!m.options.includes(result?.activity) || m.lines.length<2)return local(m);
    m.activity=result.activity;
    show(m);
  }
  function begin(seats,env) {
    if(meeting)return;
    const pair=seats.length===2;
    const invite=opening && pair;
    opening=false;
    const mode=invite && ctx.consult && ctx.councilMode?.();
    const now=ctx.now();
    const arcade=invite && ctx.arcadeInvite;
    const options=optionsFor(state,seats,env);
    if(arcade && !options.some(isArcade)){
      ctx.notice?.('这次没法相约游戏厅，请检查客厅自主相约和机台位置。');
      return;
    }
    const m=meeting={opening:invite,arcade,seats:[...seats],env,options:arcade?options.filter(isArcade):options,
      mode,lines:[],shown:0,next:now,deadline:now+145000};
    if(mode==='live' || mode==='demo') {
      m.controller=new AbortController();
      show(m);
      void ask(m);
    } else local(m);
    advance();
  }
  function advance() {
    const m=meeting;
    if(!m)return;
    if(m.seats.length!==ctx.roles().length || !ctx.autoplay() || ctx.panelOpen() ||
       !ctx.canRoll() || m.seats.some(ctx.dragging))return cancel();
    const now=ctx.now();
    if(!m.activity && now>m.deadline)local(m);
    if(now<m.next)return;
    if(m.shown<m.lines.length) {
      const {role,line}=m.lines[m.shown++];
      for(const r of m.seats){
        if(r!==role)ctx.clearBubble?.(r);
        ctx.turn(r,ctx.point(r==='host'?'guest':'host').x);
      }
      ctx.nod(role);
      ctx.say(role,line,m.opening?2350:1850);
      m.next=now+(m.opening?2050:1500);
      show(m);
      return;
    }
    if(!m.activity)return;
    meeting=null;
    clear();
    remember(state,m.activity,m.opening);
    accept(m.activity,m.seats);
  }
  return {begin,advance,cancel,skip(){if(meeting?.controller && !meeting.activity)local(meeting);},
    get pending(){return !!meeting;},get opening(){return opening;}};
}
