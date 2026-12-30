import { randomUUID } from 'node:crypto';
import { planOf, PLACES, PRIORITIES } from '../web/cabin-council.js';
import { HOUSE_STYLES } from '../web/cabin-homestead-plan.js';
import { isParlor, needsPair, parlorPrefs, parlorStatus } from '../web/cabin-parlor-data.js';
import { ITEMS } from '../web/cabin-packs.js';
import { readFarm, farmTargets } from '../web/cabin-farm.js';
import { isOuting, recentIds } from '../web/cabin-outings.js';

const phases = ['idle','paused','complete','collect','harvest','craft','build','plan','council','play'];
const refusals = ['busy','blocked','no_space','stock_full','unreachable','done','idle','invalid','unavailable','no_table','need_pair'];
const integer = (n,max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const failure = code => ({ok:false,code});

// Only copy game parameters. Neither side of this bridge accepts conversation text.
export function commandParams(cmd) {
  if (!cmd || typeof cmd !== 'object') return null;
  const {action,material,count,tool,place,style,priority,game} = cmd;
  const result = {action};
  if (action === 'enter' || action === 'pause') return result;
  if (action === 'play') return ['ball','read','nap'].includes(game) || isParlor(game) ? {action,game} : null;
  if (place !== undefined) {
    if (typeof place !== 'string' || !Object.hasOwn(PLACES,place)) return null;
    result.place = place;
  }
  if (action === 'gather' && ['wood','stone'].includes(material) && integer(count,8) && count)
    return {...result,material,count};
  if (action === 'craft' && ['axe','pick'].includes(tool)) return {...result,tool};
  if (action !== 'build') return null;
  if (style !== undefined) {
    if (!HOUSE_STYLES.some(s => s.id === style)) return null;
    result.style = style;
  }
  if (priority !== undefined) {
    if (typeof priority !== 'string' || !Object.hasOwn(PRIORITIES,priority)) return null;
    result.priority = priority;
  }
  return result;
}

export function roomSummary(data) {
  if (!data?.stock) return null;
  const {phase,placed,total,duo} = data;
  const {wood,stone,axe,pick,paused,complete} = data.stock;
  if (!phases.includes(phase) || !integer(total,240) || !integer(placed,total) ||
      !integer(wood,99) || !integer(stone,99) ||
      ![duo,axe,pick,paused,complete].every(v => typeof v === 'boolean')) return null;
  const stock = {wood,stone,axe,pick,paused,complete};
  for (const key of ['plan','lastTrip']) {
    const plan = planOf(data.stock[key]);
    if (plan && (key === 'lastTrip' || !complete)) stock[key] = plan;
  }
  const safe={phase,placed,total,duo,stock};
  const trail=data.trail;
  if (['plain','cabin','home','mine'].includes(trail?.scene)) {
    const vitals={scene:trail.scene};
    const recent=recentIds(trail.outings?.recent ?? trail.recent);
    if(recent.length)vitals.recent=recent;
    if(phase==='play' && duo && trail.choosing===true)vitals.choosing=true;
    else if(phase==='play' && isOuting(trail.intention))vitals.intention=trail.intention;
    // The guest controller rechecks this already condensed summary. Never
    // pass raw plot coordinates, ore arrays or home identifiers into chat.
    if (trail.scene==='plain' && [1,2].includes(trail.zone)) vitals.zone=trail.zone;
    if (trail.scene==='mine') {
      const depth=trail.mine?.depth ?? trail.depth;
      if (integer(depth,2))vitals.depth=depth;
    }
    if (trail.scene==='home') vitals.lit=Array.isArray(trail.lights)?
      trail.lights.includes(trail.residence):trail.lit===true;
    const farm=readFarm(trail.farm);
    const planted=farm?farm.plots.filter(p=>p.age).length:trail.planted;
    const ripe=farm?farmTargets(farm).filter(t=>t.kind==='harvest').length:trail.ripe;
    if(integer(planted,3) && planted>0 && integer(ripe,planted))Object.assign(vitals,{planted,ripe});
    if(duo){
      // Both the original page and the guest relay go through this allowlist.
      // Actor positions, accident coordinates and unfinished jobs stay local.
      const {team,cooperation}=trail;
      const allowed=trail.scene==='mine'?['rescue','mining']:trail.scene==='plain'?['water']:['picnic'];
      if(phase==='play' && allowed.includes(cooperation))vitals.cooperation=cooperation;
      if(team && [team.meals,team.gifts,team.rescues].every(n=>integer(n,999999)) &&
          (team.meals || team.gifts || team.rescues)){
        const {meals,gifts,rescues,helper}=team;
        vitals.team={meals,gifts,rescues};
        if(rescues && ['host','guest'].includes(helper))vitals.team.helper=helper;
      }
    }
    for (const role of (duo?['host','guest']:['host'])) {
      const {hp,food,bag}=trail[role] || {};
      if (integer(hp,20) && hp && integer(food,20) && Object.keys(ITEMS).every(k=>integer(bag?.[k],99))) {
        vitals[role]={hp,food,bag:Object.fromEntries(Object.keys(ITEMS).map(k=>[k,bag[k]]))};
      }
    }
    if (vitals.host && (!duo || vitals.guest)) safe.trail=vitals;
  }
  const activity=parlorStatus(data.activity), parlor=parlorPrefs(data.parlor);
  if (phase==='play' && activity && (duo || !needsPair(activity.kind))) safe.activity=activity;
  if (parlor) safe.parlor=parlor;
  for (const key of ['order','delivered']) {
    const task=commandParams(data[key]);
    if (task && ['gather','craft'].includes(task.action)) safe[key]=task;
  }
  return safe;
}

// One pending operation per visit, including time spent waiting for the page
// to attach. Only the page that attached can claim it or report a result.
export class CabinCommands {
  attach() {
    this.sequence = 0;
    this.page = randomUUID();
    return this.page;
  }

  cancel() {
    this.pending?.finish(failure('inactive'));
    this.latest = null;
  }

  reset() {
    this.cancel();
    this.page = null;
  }

  status() {
    return this.latest && Date.now()-this.updated < 5000 ? structuredClone(this.latest) : null;
  }

  request(input,signal) {
    const cmd = commandParams(input);
    if (!cmd) return Promise.resolve(failure('invalid'));
    if (signal?.aborted) return Promise.resolve(failure('cancelled'));
    if (this.pending) return Promise.resolve(failure('busy'));
    return new Promise(resolve => {
      const job = this.pending = {cmd,id:randomUUID(),expires:Date.now()+12000};
      const cancel = () => job.finish(failure('cancelled'));
      const timer = setTimeout(() => job.finish(failure('timeout')),12000);
      job.finish = result => {
        if (this.pending !== job) return;
        this.pending = null;
        clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
        resolve(result);
      };
      signal?.addEventListener('abort',cancel,{once:true});
    });
  }

  poll({seq,status,claim,ack}) {
    if (!Number.isSafeInteger(seq) || seq <= this.sequence) return {};
    this.sequence = seq;
    const state = roomSummary(status);
    if (state) {
      this.latest = state;
      this.updated = Date.now();
    }
    const job = this.pending;
    if (!job) return {};
    if (Date.now() >= job.expires) job.finish(failure('timeout'));
    else if (job.sent) {
      if (ack?.id === job.id) {
        const expected = job.cmd.action === 'pause' ? 'paused' : 'started';
        if (ack.ok === true && ack.code === expected) job.finish({ok:true,code:expected});
        else job.finish(failure(ack.ok === false && refusals.includes(ack.code) ? ack.code : 'invalid'));
      }
    } else if (state) {
      if (job.cmd.action === 'enter') job.finish({ok:true,code:'ready'});
      else if (claim === job.id) {
        // A late reply to the first poll cannot start a cancelled action.
        job.sent = true;
        return {command:{id:job.id,cmd:job.cmd,expires:job.expires}};
      } else return {offer:job.id};
    }
    return {};
  }
}
