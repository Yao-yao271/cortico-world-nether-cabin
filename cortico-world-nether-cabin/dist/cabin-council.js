import { randomUUID } from 'node:crypto';
import { CabinTurn, cleanChoice } from './cabin-turn.js';
import { consoleOrigin, originFor, panelAt, SELF, STAGE } from './cabin-link.js';
import { PLACES, PRIORITIES, planOf } from '../web/cabin-council.js';
import { HOUSE_STYLES } from '../web/cabin-homestead-plan.js';
import { OUTINGS, isOuting, recentIds } from '../web/cabin-outings.js';
import { isArcade } from '../web/cabin-parlor-data.js';
import { newTrail, readTrail } from '../web/cabin-packs.js';
import { farmTargets } from '../web/cabin-farm.js';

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
function outingFacts(input) {
  const options=Object.keys(OUTINGS).filter(id=>Array.isArray(input?.options) && input.options.includes(id));
  if(!options.length)deny();
  const count=(n,max=20)=>Number.isSafeInteger(n) && n>=0 && n<=max?n:0;
  const seat=p=>({hp:count(p?.hp),food:count(p?.food)});
  return {topic:'outing',options,host:seat(input.host),guest:seat(input.guest),
    scene:['plain','mine','cabin','home'].includes(input.scene)?input.scene:'plain',
    weather:['rain','snow'].includes(input.weather)?input.weather:'clear',
    ripe:count(input.ripe,3),pick:input.pick===true,home:input.home===true,
    visits:recentIds(input.visits),recent:recentIds(input.recent)};
}
function arrival(options,prefs) {
  const s=readTrail(prefs.trail) || newTrail();
  return outingFacts({options,host:s.host,guest:s.guest,scene:s.scene,weather:prefs.sky,
    ripe:farmTargets(s.farm).filter(t=>t.kind==='harvest').length,
    pick:prefs.homestead?.pick,home:prefs.homestead?.complete,
    visits:s.outings?.visits,recent:s.outings?.recent});
}
function idea(choice,state) {
  if(state.topic!=='outing')return planOf(choice);
  return isOuting(choice?.activity)?{activity:choice.activity}:null;
}
function allows(state,p) {
  return p && (state.topic==='outing'?state.options.includes(p.activity):state.styles.includes(p.style));
}
function outingBrief(s,a,b) {
  const name=p=>OUTINGS[p.activity]+'（'+p.activity+'）';
  const options=s.options.map(id=>id+' '+OUTINGS[id]).join('、');
  const role=!a?'你先提个想玩的点子。':!b?'伙伴提议'+name(a)+'。你可以赞成，也可以提一个自己更想做的活动。':
    '你提议'+name(a)+'，伙伴想'+name(b)+'。请敲定，只从这两项里选一个。';
  const location={plain:'原野',mine:'矿洞',home:'自建房',cabin:'初始小屋'}[s.scene];
  const weather={rain:'下雨',snow:'下雪',clear:'晴天'}[s.weather];
  const stats=p=>'生命'+p.hp+'、饱食'+p.food;
  const history=ids=>ids.map(k=>OUTINGS[k]).join('、') || '暂无';
  const outing=s.options.every(isArcade)?'这次约好去星灯游戏厅，两人一起挑一台玩一局。':'';
  return ['进门商量。'+outing+role+'按自己的性格和记得的共同经历选一件事，留意伙伴状态，试试最近没玩过的。',
    '你们在'+location+'，'+weather+'。主位'+stats(s.host)+'，伙伴'+stats(s.guest)+'，满值均为20。'+
    '菜园成熟'+s.ripe+'垄。'+(s.pick?'已有石镐。':'')+(s.home?'已建过家。':''),
    '前几次进门提议（新到旧）是'+history(s.visits)+'。最近安排过'+history(s.recent)+'。',
    '可选 activity 为 '+options+'。只选一个意愿，路程、材料、意外和互助由木屋处理，不预演结果。',
    '只填 requestId、activity 和一句给伙伴的中文短句 line（不超过36字）。不要填写 place、style 或 priority，不谈私事。'].join('\n');
}
function brief(state,first,second) {
  if(state.topic==='outing')return outingBrief(state,first,second);
  const {styles,stock}=state;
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
        return {ok:true,instance:this.instance,...(arg.topic==='outing' && {topic:'outing'})};
      }
      if (method!=='councilInvite' || !isTicket(arg?.id) || this.incoming || Date.now()<this.next) deny();
      // A fresh, one-use invitation must also exist in this peer's configured room.
      const current=this.incoming={id:arg.id};
      const controller=this.active=new AbortController();
      try {
        const offer=await panelAt(peer,SELF+'councilClaim',[{id:current.id,target:this.instance}]);
        if (!offer?.ok) deny();
        const outing=offer.facts?.topic==='outing';
        const safe=outing?outingFacts(offer.facts):facts(offer.facts?.styles,offer.facts?.stock);
        const first=idea(offer.first,safe);
        if (!allows(safe,first)) deny();
        await this.verifyStage(offer.stagePort);
        if (controller.signal.aborted || this.role!=='guest') deny();
        this.next=Date.now()+60000;
        const answer=await this.turn.ask(this.world.hostApi,brief(safe,first),controller.signal,ROUND_MS,outing,
          choice=>allows(safe,choice));
        if (!allows(safe,answer) || controller.signal.aborted) deny();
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
    const outing=available?.topic==='outing';
    const state=outing?arrival(available.options,server.cabin.prefs):facts(available,server.cabin.prefs.homestead);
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
      const ready=await panelAt(peer,SELF+'councilReady',[{from:pair.own,to:peer,stagePort,...(outing && {topic:'outing'})}],3000);
      check();
      if (!ready?.ok || (outing && ready.topic!=='outing') || !isTicket(ready.instance) || ready.instance===this.instance || controller.signal.aborted) deny();
      // No automatic retries. At most one proposal, one response and one tie-break.
      this.next=Date.now()+60000;
      const ask=async (first,second)=>{
        const eligible=choice=>allows(state,choice) && (!second || (outing?
          [first.activity,second.activity].includes(choice.activity):replyMatches(choice,first,second)));
        const raw=await this.turn.ask(this.world.hostApi,brief(state,first,second),controller.signal,ROUND_MS,outing,eligible);
        check();
        if (!eligible(raw)) deny();
        return raw;
      };
      const proposal=await ask();
      emit({role:'host',...proposal});
      const first=idea(proposal,state);
      ticket=randomUUID();
      this.outgoing={id:ticket,target:ready.instance,stagePort,facts:state,first};
      const peerAnswer=panelAt(peer,SELF+'councilInvite',[{id:ticket}],ROUND_MS+4500);
      const result=await Promise.race([peerAnswer,new Promise((_,reject)=>{
        controller.signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});
      })]);
      check();
      if (!result?.ok || !this.outgoing?.claimed || controller.signal.aborted) deny();
      ticket=this.outgoing=null;
      const answer=cleanChoice(result.answer,outing);
      if (!allows(state,answer)) deny();
      emit({role:'guest',...answer});
      if (outing?first.activity===answer.activity:suggestions(first,answer)) return first;
      const final=await ask(first,idea(answer,state));
      emit({role:'host',...final});
      return idea(final,state);
    } finally {
      signal.removeEventListener('abort',abort);
      controller.abort();
      if (this.active===controller) this.outgoing=this.active=null;
    }
  }
}
