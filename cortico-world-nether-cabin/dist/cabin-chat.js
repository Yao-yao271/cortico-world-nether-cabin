// Chat, both controllers and the room share a small, typed game vocabulary.
// Never put window URLs, pet profiles, dialogue, custom names or raw errors in a prompt.
import {commandParams,roomSummary} from './cabin-commands.js';
import {PLACES,planLabel} from '../web/cabin-council.js';
import {PARLOR,isBoard,isArcade,arcadeText} from '../web/cabin-parlor-data.js';
import {OUTINGS} from '../web/cabin-outings.js';

const outcomes={
  status:'木屋近况已核对。',
  ready:'已在木屋里。',
  waiting:'已通过舞台进屋，请再点舞台地狱门原窗跟进。',
  queued:'任务已留在这次舞台来访中，尚未开工。两分钟内再点地狱门原窗跟进才会执行。',
  started:'房间已接单，正在行动，尚未确认完成。',
  paused:'已暂停，已送达的材料和工具保留。',
};
const errors={
  inactive:'这次进屋已经结束。',
  busy:'伙伴正忙，请稍后查询进度，不要重复派工。',
  cancelled:'已取消本次请求。如已开始行动，请先查看状态。',
  invalid:'请核对动作和参数。',
  timeout:'还没收到房间确认，先查进度，别重复执行。',
  blocked:'当前环境不适合行动，请先结束拖拽或其他操作。',
  no_space:'没有足够的空地，请留出七格宽、六格高的空地和两边通道。',
  stock_full:'这一项材料的库存上限是 99，请减少采集量或先使用已有材料。',
  unreachable:'暂时走不到采集点，请先清出通道。',
  no_table:'家具摆不下，请留一段两边都能走到的平地，至少四格宽、三格高。',
  need_pair:'下棋和双人小游戏需要两只桌宠都在屋里。',
  done:'已经有这件工具了。',
  idle:'现在没有可暂停的任务。',
  unavailable:'这个活动当前无法进行，请检查是否有伙伴在屋里。',
  peer:'暂时连不上配对的主位木屋，无法确认进度。请检查两端角色与控制台端口。',
  stowed:'桌宠已收容，请先在对应的传送门唤回。',
  link:'正在确认桌面归属或舞台暂不可用，请从舞台主位检查进屋状态。',
  disabled:'木屋尚未启用。',
  failed:'未能进入木屋，请检查木屋面板与桌面窗口。没有确认开工。',
};
const phases={idle:'自由活动',paused:'已暂停',complete:'房子已落成',collect:'拾取材料',harvest:'采集建材',
  craft:'合成工具',build:'搭建房屋',plan:'出发准备',council:'商量建家',play:'一起玩耍'};
const plain=value=>value && typeof value==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(value));
const count=(value,max)=>Number.isSafeInteger(value) && value>=0 && value<=max ? value:0;

export function cleanCommand(value) {
  if (!plain(value)) return null;
  const cmd=value.action==='status' ? {action:'status'}:commandParams(value);
  if (!cmd || Object.keys(value).some(k=>!Object.hasOwn(cmd,k))) return null;
  return cmd;
}

export function cleanStatus(value) {
  if (!plain(value) || !['outside','entering','inside'].includes(value.room)) return null;
  const summary=roomSummary(value);
  if (!summary) return null;
  return {...summary,room:value.room,
    mode:['linked','standalone','guest','twilight','waiting'].includes(value.mode)?value.mode:'waiting',
    stowed:value.stowed===true,live:value.live===true,queued:value.queued===true,blocks:count(value.blocks,4096),
    blueprints:count(value.blueprints,8),supplyMode:value.supplyMode==='quota'?'quota':'creative'};
}

export function cleanResult(value) {
  if (!plain(value) || typeof value.ok!=='boolean' || typeof value.code!=='string' ||
      !Object.hasOwn(value.ok?outcomes:errors,value.code)) return null;
  const status=cleanStatus(value.status);
  if (value.code==='status' && !status) return null;
  return {ok:value.ok,code:value.code,...(status && {status})};
}

export function cabinSnapshot(world) {
  const server=world.server;
  const live=world.active && server?.chatStatus();
  const saved=server?.cabin?.prefs?.homestead;
  const stock=saved || {wood:0,stone:0,axe:false,pick:false,paused:false,complete:false};
  const state=world.status();
  return cleanStatus({
    ...state,stowed:state.stowed || state.stageStowed,queued:!!world.chat.deferred,
    room:!world.active ? 'outside':server.attached?'inside':'entering',live:!!live,
    ...(live || {phase:stock.complete?'complete':stock.paused?'paused':'idle',placed:0,total:0,duo:false,stock,
      parlor:server?.cabin?.prefs?.parlor,trail:server?.cabin?.prefs?.trail}),
  });
}

function progress(s) {
  const trail=s.trail;
  const place=trail?.scene==='plain'?['在风铃平原','在向阳田野','在星落矿岭'][trail.zone || 0]:
    trail?.scene==='mine'?'在地下矿洞'+(trail.depth==null?'':'第'+(trail.depth+1)+'层'):
    trail?.scene==='home'?'在自建房'+(trail.lit?'，星灯已亮':''):'在屋';
  const location=s.stowed ? '已收容':s.room==='outside'?'尚未进屋':s.room==='entering'?
    (s.mode==='linked'?'舞台已送达，等待跟进':'正在进屋'):s.live?
      (s.duo?'双宠':'一只')+place:'房间已连接，等待近况';
  const activity=s.live?(s.delivered && s.phase==='paused'?'工作台空闲':phases[s.phase])+
    (s.total && ['build','complete'].includes(s.phase)?'（'+s.placed+'/'+s.total+' 块）':''):'上次存档';
  const {wood,stone,axe,pick,plan,lastTrip}=s.stock;
  const gear=[axe && '石斧',pick && '石镐'].filter(Boolean).join('、') || '尚无工具';
  const parts=[location+'，'+activity,'木料 '+wood+'，石料 '+stone+'，'+gear,
    '已存 '+s.blocks+' 块，蓝图 '+s.blueprints+' 套'+(s.supplyMode==='quota'?'，限量模式':'')];
  const order=s.order || s.delivered;
  if(s.live && trail?.choosing)parts.push('两只正在商量接下来做什么');
  else if(s.live && trail?.intention)parts.push('当前打算'+OUTINGS[trail.intention]);
  else if(trail?.recent?.length)parts.push('最近的主意（未必已完成）是'+trail.recent.map(k=>OUTINGS[k]).join('、'));
  if(trail?.planted)parts.push('田里种了 '+trail.planted+' 垄，已成熟 '+trail.ripe+' 垄');
  const seat=r=>r==='host'?'主位':'伙伴';
  if(s.live && trail?.cooperation)parts.push({
    rescue:'正在矿洞里搭梯救援',mining:'正在两侧接力敲矿',water:'正在一起浇水玩闹',picnic:'正在合烤浆果派',
  }[trail.cooperation]);
  if(trail?.team){
    const {rescues,meals,gifts,helper}=trail.team;
    const recent=helper?'，上次由'+seat(helper)+'搭梯救人':'';
    parts.push('累计救援 '+rescues+' 次、送食 '+gifts+' 次、合烤 '+meals+' 次'+recent);
  }
  for (const r of ['host','guest']) if (s.trail?.[r]) {
    const {hp,food,bag}=s.trail[r];
    parts.push(seat(r)+'生命 '+hp+'/20，饱食 '+food+'/20，随身红莓 '+bag.berry+'、麦穗 '+bag.wheat+
      '、浆果派 '+bag.pie+'、木料 '+bag.wood+'、石料 '+bag.stone+'、种子 '+bag.seed+
      '、胡萝卜 '+bag.carrot+'、铜矿 '+bag.copper+'、水晶 '+bag.crystal);
  }
  if (s.live && s.activity) {
    const {kind,phase,first,ply}=s.activity;
    const current=phase==='invite'?'发出邀请':phase==='walk'?'正在入座':phase==='finish'?'已结束':
      isBoard(kind)?seat(first)+'先手，已下 '+ply+' 手':isArcade(kind)?arcadeText(s.activity):'本地节目中';
    parts.push(PARLOR[kind]+' · '+current);
  }
  const game=s.parlor?.arcade?.last;
  if (game) parts.push('上次游戏 · '+PARLOR[game.kind]+'，'+arcadeText(game));
  const last=s.parlor?.last;
  if (last) {
    const {host,guest,draw}=s.parlor;
    parts.push('上局'+PARLOR[last.kind]+' '+last.ply+' 手，'+(last.winner==='draw'?'平局':seat(last.winner)+'胜')+
      '。累计主位 '+host+' 胜，伙伴 '+guest+' 胜，平 '+draw);
  }
  if (order) {
    const product=order.action==='craft' ? (order.tool==='axe'?'石斧':'石镐'):
      order.count+' 份'+(order.material==='wood'?'木料':'石料');
    parts.push((s.order?'本次目标':'本轮已交付')+' '+PLACES[order.place || 'pine'].label+' · '+product);
  }
  if (plan) parts.push('计划 '+planLabel(plan));
  if (lastTrip) parts.push('上次落成 '+planLabel(lastTrip));
  if (s.queued) parts.push('本次来访还有一项任务等原窗跟进，尚未执行');
  return parts.join('。')+'。';
}

export async function chatVars(world) {
  if (!world.running || world.opts.cfg.enabled===false) return null;
  const guest=world.chatPeer.isGuest;
  let status;
  try {
    if (guest) status=(await world.chatPeer.request({action:'status'}))?.status;
    else if (!world.desktop.pair.loan) status=cabinSnapshot(world);
  } catch { /* An offline second controller must not break a normal chat turn. */ }
  if (!world.running) return null;
  return {'cabin.role':guest?'木屋伙伴，与主位共享一间屋':world.council.role==='host'?'木屋主位':'本机木屋的桌宠',
    'cabin.state':status?progress(status):'暂时无法确认木屋近况，不要猜测进度。'};
}

export function chatTools(world,definitions) {
  return definitions.map(def=>{
    if (def.name==='nether_cabin_reply') return {...def,handler:async(args,ctx)=>world.council.turn.reply(args,ctx)};
    const action=def.name.slice('nether_cabin_'.length);
    return {...def,interruptible:true,barrierAfter:true,handler:async(args,ctx)=>{
      if (!plain(args) || Object.hasOwn(args,'action')) return {text:errors.invalid,failed:true};
      const cmd=cleanCommand({...args,action});
      if (!cmd) return {text:errors.invalid,failed:true};
      if (!world.running) return {text:errors.disabled,failed:true};
      let result;
      try {
        result=cleanResult(await (world.chatPeer.isGuest ?
          world.chatPeer.request(cmd,ctx?.signal):world.runCabinChat(cmd,ctx?.signal)));
      } catch { /* No transport diagnostics in model-facing output. */ }
      if (!result?.ok) return {text:errors[result?.code] || errors.failed,failed:true};
      return {text:outcomes[result.code]+(result.status?' '+progress(result.status):'')};
    }};
  });
}

const refuse=code=>({ok:false,code});

// Keep the normal entry path responsible for stage handoff, native window
// ownership and fullscreen. A chat request never synthesizes a click on a pet.
export class CabinChat {
  constructor(world) { this.world=world; }
  start() { this.stopped=false; }
  stop() {
    this.stopped=true;
    this.cancel();
  }
  cancel() {
    this.action?.abort();
    clearTimeout(this.deferred?.timer);
    this.deferred=null;
  }
  attached(server,visit) {
    const job=this.deferred;
    if (!job || server!==this.world.server || server.visit!==visit || job.visit!==visit) return;
    clearTimeout(job.timer);
    this.deferred=null;
    if (Date.now()>=job.expires || this.stopped) return;
    // The page cannot poll for this command until the attach response is sent.
    void server.command(job.cmd).then(result=>{
      if (!result.ok && server===this.world.server && server.visit===visit)
        this.world.error=errors[result.code] || errors.failed;
    });
  }
  async run(input,signal) {
    const world=this.world, server=world.server, cmd=cleanCommand(input);
    if (!cmd) return refuse('invalid');
    if (!world.running || this.stopped || world.opts.cfg.enabled===false) return refuse('disabled');
    if (!server || world.chatPeer.isGuest || world.desktop.pair.loan) return refuse('peer');
    if (signal?.aborted) return refuse('cancelled');
    const report=code=>({ok:true,code,status:cabinSnapshot(world)});
    if (cmd.action==='status') return report('status');
    if (cmd.action==='pause' && this.deferred) {
      this.cancel();
      return report('paused');
    }
    if (this.action || world.fullscreen.session?.closing || this.deferred && cmd.action!=='enter') return refuse('busy');
    if (cmd.action==='pause' && !server.attached) return refuse('idle');
    const attempt=this.action=new AbortController();
    const current=signal?AbortSignal.any([signal,attempt.signal]):attempt.signal;
    try {
      if (!world.active) {
        const link=await world.refreshLink();
        if (current.aborted || this.stopped || server!==world.server) return refuse('cancelled');
        if (world.desktop.stowed || link.stowed) return refuse('stowed');
        if (!['standalone','linked'].includes(link.mode) || world.desktop.pair.loan) return refuse('link');
        if (!world.active) {
          const fullscreen=link.mode==='linked' && world.opts.cfg.fullscreenOnVisit===true && world.fullscreen.available;
          await world.open({requireWindow:true,fullscreen,chat:true});
        }
      }
      if (current.aborted || this.stopped) return refuse('cancelled');
      if (server!==world.server || !world.active) return refuse('inactive');
      if (!server.attached && world.receipt?.embedded && !world.fullscreen.session) {
        if (cmd.action==='enter') return report('waiting');
        // The stage owns the second click. Keep at most one order, tied only to
        // this visit. A recall, pause or timeout must never replay it later.
        const job=this.deferred={cmd,visit:server.visit,expires:Date.now()+120000};
        job.timer=setTimeout(()=>{ if (this.deferred===job) this.deferred=null; },120000);
        job.timer.unref?.();
        return report('queued');
      }
      const result=await server.command(cmd,current);
      return result.ok ? report(result.code):result;
    } catch {
      return refuse(current.aborted?'cancelled':'failed');
    } finally {
      if (this.action===attempt) this.action=null;
    }
  }
}
