import {seamAt} from './cabin-mine.js';

const seats=['host','guest'];
const other=r=>r==='host'?'guest':'host';
const max=999999;
const count=n=>Number.isSafeInteger(n) && n>=0 && n<=max;
export const bump=n=>Math.min(n+1,max);
export const newTeam=()=>({rescues:0,meals:0,gifts:0,helper:null,incident:null});

// Keep only established facts. A fall is recorded when the miner lands,
// not on the first crack. Loading a save never puts a pet below the floor.
export function readTeam(value,mine) {
  const data=newTeam();
  if(!value || typeof value!=='object' || Array.isArray(value))return data;
  for(const key of ['rescues','meals','gifts'])if(count(value[key]))data[key]=value[key];
  if(data.rescues && seats.includes(value.helper))data.helper=value.helper;
  const hit=value.incident;
  if(hit && hit.run===mine.runs && typeof hit.repaired==='boolean' &&
     seamAt(mine,hit.index)?.remaining===0)
    data.incident={run:mine.runs,index:hit.index,side:hit.side===-1?-1:1,repaired:hit.repaired};
  return data;
}

// The gallery is eligible only underground. Roll ONCE when a seam actually
// breaks, never on idle frames or when restoring an already broken seam.
export function looseFloor(s) {
  return s.mine.depth>0 && s.team.incident?.run!==s.mine.runs;
}
export function floorGivesWay(s,roles,role,index,rng=Math.random) {
  if(s.scene!=='mine' || !looseFloor(s) || !seats.includes(role) ||
     !seats.every(r=>roles.includes(r)) || s[role].hp<4)return false;
  const seam=seamAt(s.mine,index);
  return seam?.level===s.mine.depth && seam.remaining===0 && rng()<(s.mine.depth===1 ? .085:.135);
}
export function rescuePlan(s,roles,strikes) {
  if(s.scene!=='mine' || !seats.every(r=>roles.includes(r)) || !looseFloor(s))return null;
  const eligible=strikes.filter(({role,run,index})=>{
    const seam=seamAt(s.mine,index);
    return seats.includes(role) && run===s.mine.runs && seam?.level===s.mine.depth &&
      !seam.remaining && s[role].hp>=4;
  });
  if(!eligible.length)return null;
  // Last time's rescuer gets to be helped if both just mined a seam.
  const {role,index,run}=eligible.find(t=>t.role===s.team.helper) || eligible[0];
  const helper=other(role);
  const timber=[helper,role].find(r=>s[r].bag.wood>0) || null;
  return {role,helper,index,run,timber};
}

export function registerFall(s,plan,side) {
  if(!looseFloor(s) || s.scene!=='mine' || s.mine.runs!==plan.run)return false;
  const seam=seamAt(s.mine,plan.index);
  if(!seam || seam.level!==s.mine.depth || seam.remaining!==0)return false;
  s.team.incident={run:plan.run,index:plan.index,side:side===-1?-1:1,repaired:false};
  return true;
}
export function finishBridge(s,plan) {
  const {team,mine}=s,hit=team.incident;
  if(!hit || hit.repaired || hit.run!==mine.runs || hit.run!==plan.run || hit.index!==plan.index ||
      s.scene!=='mine' || seamAt(mine,hit.index)?.level!==mine.depth ||
      !seats.includes(plan.role) || plan.helper!==other(plan.role))return false;
  // In an empty mine the emergency ladder uses the recovered pit props.
  // Personal wood is only used for a permanent repair, never for an attempt.
  if(seats.includes(plan.timber) && s[plan.timber].bag.wood>0)s[plan.timber].bag.wood--;
  hit.repaired=true;
  team.rescues=bump(team.rescues);
  team.helper=plan.helper;
  return true;
}

export function carePlan(s,roles,injured=null) {
  if(!seats.every(r=>roles.includes(r)))return null;
  const foods=['carrot','berry','pie'];
  const urgency=r=>s[r].hp*2+s[r].food;
  for(const to of seats.toSorted((a,b)=>urgency(a)-urgency(b))){
    const patient=s[to],from=other(to),donor=s[from];
    const fresh=injured===to && patient.hp<20;
    if(!fresh && (patient.hp>8 && patient.food>6 || foods.some(k=>patient.bag[k])))continue;
    const order=patient.hp<=8 || patient.food<4?['pie','carrot','berry']:foods;
    const id=order.find(key=>donor.bag[key]>0 && patient.bag[key]<99);
    if(!id)continue;
    const atRisk=donor.hp<=8 || donor.food<=6;
    if(atRisk && urgency(from)<=urgency(to) && foods.reduce((n,k)=>n+donor.bag[k],0)<2)continue;
    return {from,to,id};
  }
  return null;
}
