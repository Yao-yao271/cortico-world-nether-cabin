import { randomUUID } from 'node:crypto';
import { CabinTurn, cleanChoice } from './cabin-turn.js';
import { consoleOrigin, originFor, panelAt, SELF, STAGE } from './cabin-link.js';
import { PLACES, PRIORITIES, planOf } from '../web/cabin-council.js';
import { HOUSE_STYLES } from '../web/cabin-homestead-plan.js';

const ROUND_MS=45000;
const isTicket=value=>typeof value==='string' && /^[a-f0-9-]{36}$/.test(value);
const deny=()=>{throw Error('本轮商量不可用');};
const choiceKeys=['place','priority','style'];
const suggestions=(a,b)=>choiceKeys.every(k=>a[k]===b[k]);
const replyMatches=(choice,a,b)=>choiceKeys.every(k=>[a[k],b[k]].includes(choice[k]));

// Model-facing input is rebuilt from local enums. No dialogue, memory snippets,
// names, untrusted prompt templates or provider details travel to the other pet.
function facts(available,stock) {
  const styles=HOUSE_STYLES.map(s=>s.id).filter(s=>Array.isArray(available) && available.includes(s));
  if (!styles.length) deny();
  const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=99 ? n:0;
  return {styles,stock:{wood:count(stock?.wood),stone:count(stock?.stone),axe:stock?.axe===true,
    pick:stock?.pick===true,lastTrip:planOf(stock?.lastTrip)}};
}
function describe(plan) {
  return [plan.place,plan.priority,plan.style].join(' / ');
}
function brief({styles,stock},first,second) {
  const site=Object.entries(PLACES).map(([k,p])=>k+' '+p.label+'（'+p.wood+'、'+p.stone+'）').join('，');
  const types=HOUSE_STYLES.filter(s=>styles.includes(s.id)).map(s=>s.id+' '+s.label+'（木'+s.wood+'石'+s.stone+'）').join('，');
  const priorities=Object.entries(PRIORITIES).map(([id,label])=>id+' '+label).join('，');
  const role=!first ? '你先提议这次去哪、先采什么、盖什么。'
    : !second ? '搭档提议 '+describe(first)+'。你来回应，可以同意，也可以提出自己的方案。'
    : '你的提议 '+describe(first)+'，搭档回应 '+describe(second)+'。请敲定，每一项只从你们刚才的两份选择里取，可折中。';
  return [
    role,'结合你自己平时的喜好和记得的共同经历做决定，不翻查或透露私人信息。给伙伴的 line 只说眼前玩法，36 字以内。',
    '地点 place 可选 '+site+'。采集顺序 priority 可选 '+priorities+'。房型 style 可选 '+types+'。',
    '已交付木'+stock.wood+'石'+stock.stone+'。'+(stock.axe?'已有石斧。':'石斧另需木2石1。')+
    (stock.pick?'已有石镐。':'石镐另需木2石2。')+(stock.lastTrip?'上次建成 '+describe(stock.lastTrip)+'。':''),
  ].join('\n');
}

export class CabinCouncil {
  turn=new CabinTurn();
  instance=randomUUID();
  next=0;
  constructor(world) { this.world=world; }
  get chatOnly() {
    return ['chat-host','chat-guest'].includes(this.world.opts.cfg.councilRole);
  }
  get role() {
    const role=this.world.opts.cfg.councilRole;
    if (this.chatOnly) return role.slice(5);
    return ['host','guest'].includes(role) ? role:'off';
  }
  get mode() {
    return this.role!=='host' || this.chatOnly ? 'off':this.world.opts.demoCouncil ? 'demo':'live';
  }
  // Each side must opt in and specify the other console. Neither a stage HTTP
  // port nor an arbitrary URL received in an invitation can choose a model.
  pair() {
    const {cfg,dataDir}=this.world.opts;
    const own=consoleOrigin(dataDir,cfg.consolePort);
    const peer=originFor(cfg.guestConsolePort);
    if (!own || own===peer || this.role==='off' || this.chatOnly || !this.world.running ||
        typeof this.world.hostApi?.pushEvent!=='function') deny();
    return {own,peer};
  }
  async checkSelf() {
    const pair=this.pair();
    const self=await panelAt(pair.own,SELF+'councilID',[]);
    if (self?.instance!==this.instance) deny();
    return pair;
  }
  async verifyStage(stagePort) {
    if (!stagePort) return;
    const link=await panelAt(this.pair().own,STAGE+'cabinLink');
    if (link?.role!=='guest' || link.pairedPort!==stagePort) deny();
  }
  cancel() {
    this.active?.abort();
    this.outgoing=null;
    this.incoming=null;
    this.turn.cancel();
  }
  async panel(method,arg) {
    try {
      if (method==='councilID') return {instance:this.instance};
      if (method==='councilClaim') {
        const t=this.outgoing;
        if (!t || this.role!=='host' || t.claimed || t.id!==arg?.id || t.target!==arg?.target ||
            this.active?.signal.aborted || !this.world.active) deny();
        t.claimed=true;
        return {ok:true,first:t.first,facts:t.facts,stagePort:t.stagePort};
      }
      if (this.role!=='guest') deny();
      if (method==='councilCancel') {
        if (this.incoming?.id && this.incoming.id===arg?.id) this.cancel();
        return {ok:true};
      }
      if (this.incoming || Date.now()<this.next) deny();
      const {own,peer}=await this.checkSelf();
      if (method==='councilReady') {
        if (arg?.from!==peer || arg?.to!==own) deny();
        await this.verifyStage(arg.stagePort);
        return {ok:true,instance:this.instance};
      }
      if (method!=='councilInvite' || !isTicket(arg?.id) || this.incoming || Date.now()<this.next) deny();
      // A fresh, one-use invitation must also exist in this peer's configured room.
      const current=this.incoming={id:arg.id};
      const controller=this.active=new AbortController();
      try {
        const offer=await panelAt(peer,SELF+'councilClaim',[{id:current.id,target:this.instance}]);
        const first=planOf(offer?.first);
        if (!offer?.ok || !first) deny();
        const safe=facts(offer.facts?.styles,offer.facts?.stock);
        if (!safe.styles.includes(first.style)) deny();
        await this.verifyStage(offer.stagePort);
        if (controller.signal.aborted || this.role!=='guest') deny();
        this.next=Date.now()+60000;
        const answer=await this.turn.ask(this.world.hostApi,brief(safe,first),controller.signal,ROUND_MS);
        if (!safe.styles.includes(answer.style) || controller.signal.aborted) deny();
        return {ok:true,answer};
      } finally {
        if (this.incoming===current) this.incoming=this.active=null;
      }
    } catch { return {ok:false}; }
  }
  async confer(server,available,emit,signal) {
    const visit=server.visit;
    const check=()=>{
      if (signal.aborted || server!==this.world.server || visit!==server.visit ||
          !server.attached || !this.world.active || this.role!=='host' || this.chatOnly) deny();
    };
    check();
    if (this.active || Date.now()<this.next ||
        (server.party ? !server.party.guest:this.world.groupChoice===false)) deny();
    const state=facts(available,server.cabin.prefs.homestead);
    const controller=this.active=new AbortController();
    const abort=()=>controller.abort();
    signal.addEventListener('abort',abort,{once:true});
    let ticket,peer;
    const cancelPeer=()=>{
      if (ticket) void panelAt(peer,SELF+'councilCancel',[{id:ticket}]).catch(()=>{});
    };
    controller.signal.addEventListener('abort',cancelPeer,{once:true});
    try {
      const pair=await this.checkSelf();
      peer=pair.peer;
      const stagePort=server.party ? Number(new URL(server.party.origin).port):0;
      const ready=await panelAt(peer,SELF+'councilReady',[{from:pair.own,to:peer,stagePort}],3000);
      check();
      if (!ready?.ok || !isTicket(ready.instance) || ready.instance===this.instance || controller.signal.aborted) deny();
      // No automatic retries. At most one proposal, one response and one tie-break.
      this.next=Date.now()+60000;
      const ask=async (first,second)=>{
        const raw=await this.turn.ask(this.world.hostApi,brief(state,first,second),controller.signal,ROUND_MS);
        check();
        if (!state.styles.includes(raw.style) || (second && !replyMatches(raw,first,second))) deny();
        return raw;
      };
      const proposal=await ask();
      emit({role:'host',...proposal});
      const first=planOf(proposal);
      ticket=randomUUID();
      this.outgoing={id:ticket,target:ready.instance,stagePort,facts:state,first};
      const peerAnswer=panelAt(peer,SELF+'councilInvite',[{id:ticket}],ROUND_MS+4500);
      const result=await Promise.race([peerAnswer,new Promise((_,reject)=>{
        controller.signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});
      })]);
      check();
      if (!result?.ok || !this.outgoing?.claimed || controller.signal.aborted) deny();
      ticket=this.outgoing=null;
      const answer=cleanChoice(result.answer);
      if (!answer || !state.styles.includes(answer.style)) deny();
      emit({role:'guest',...answer});
      if (suggestions(first,answer)) return first;
      const final=await ask(first,planOf(answer));
      emit({role:'host',...final});
      return planOf(final);
    } finally {
      signal.removeEventListener('abort',abort);
      controller.abort();
      if (this.active===controller) this.outgoing=this.active=null;
    }
  }
}
