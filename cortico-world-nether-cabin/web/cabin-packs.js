import {newFarm,readFarm} from './cabin-farm.js';
import {newMine,readMine} from './cabin-mine.js';
import {MAX_ROOMS,roomKey} from './cabin-residence.js';
import {newTeam,readTeam} from './cabin-team.js';
import {recentIds} from './cabin-outings.js';

// The active seats own their food and carried supplies. Construction keeps
// its own warehouse. Only deposit() may transfer a stack to that warehouse.
export const LIMIT = 20;
export const ITEMS = {
  berry: {name:'红莓', food:4, heal:1},
  wheat: {name:'麦穗'},
  pie: {name:'浆果派', food:10, heal:6},
  wood: {name:'木料'},
  stone: {name:'石料'},
  seed: {name:'种子'},
  carrot: {name:'胡萝卜',food:6,heal:3},
  copper: {name:'铜矿'},
  crystal: {name:'水晶'},
};
export const PATCHES = ['wood','berry','wheat','stone'];
export const REGROW = {wood:32,stone:38,berry:20,wheat:24};
const seats = ['host','guest'];
const count = (value,lo,hi) => Number.isSafeInteger(value) && value>=lo && value<=hi;
const record = value => value && typeof value==='object' && !Array.isArray(value);
const extra = {seed:3,carrot:0,copper:0,crystal:0};
const fresh = () => ({hp:LIMIT,food:16,effort:0,bag:{berry:2,wheat:0,pie:0,wood:0,stone:0,...extra}});

export function newTrail() {
  return {scene:'plain',zone:0,span:0,residence:null,lights:[],farm:newFarm(),mine:newMine(),team:newTeam(),
    host:fresh(),guest:fresh(),regrow:{wood:0,berry:0,wheat:0,stone:0}};
}

// Shared by the server, game and chat bridge. No names, markup, URLs, or
// client timestamps can get into a save or another companion's context.
export function readTrail(data) {
  if (!record(data) || !['plain','cabin','mine','home'].includes(data.scene) || !record(data.regrow)) return null;
  const result=newTrail();
  result.scene=data.scene;
  if ('farm' in data) result.farm=readFarm(data.farm);
  if ('mine' in data) result.mine=readMine(data.mine);
  if (!result.farm || !result.mine) return null;
  if ('team' in data) result.team=readTeam(data.team,result.mine);
  if (record(data.outings)) {
    const visits=recentIds(data.outings.visits),recent=recentIds(data.outings.recent);
    if(visits.length || recent.length) result.outings={visits,recent};
  }
  if ('zone' in data) {
    if (!count(data.zone,0,2)) return null;
    result.zone=data.zone;
  }
  if ('span' in data) {
    if (data.span!==0 && !count(data.span,22,256)) return null;
    result.span=data.span;
  }
  if (data.residence!=null || result.scene==='home') {
    if (!roomKey(data.residence)) return null;
    result.residence=data.residence;
  }
  if ('lights' in data) {
    if (!Array.isArray(data.lights) || data.lights.length>MAX_ROOMS || !data.lights.every(roomKey)) return null;
    result.lights=[...new Set(data.lights)];
  }
  for (const id of PATCHES) {
    if (!count(data.regrow[id],0,REGROW[id])) return null;
    result.regrow[id]=data.regrow[id];
  }
  for (const role of seats) {
    const person=data[role];
    if (!record(person) || !record(person.bag) || !count(person.hp,1,LIMIT) ||
        !count(person.food,0,LIMIT) || !count(person.effort,0,29)) return null;
    const {hp,food,effort}=person;
    const bag={};
    for (const id of Object.keys(ITEMS)) {
      const n=Object.hasOwn(person.bag,id)?person.bag[id]:extra[id];
      if (!count(n,0,99)) return null;
      bag[id]=n;
    }
    result[role]={hp,food,effort,bag};
  }
  return result;
}

export function exert(person,effort) {
  if (!count(effort,1,90)) return;
  person.effort+=effort;
  while (person.effort>=30) {
    person.effort-=30;
    if (person.food>0) person.food--;
    else person.hp=Math.max(1,person.hp-1);
  }
}

export function land(person,tiles) {
  if (!Number.isFinite(tiles) || tiles<3) return 0;
  const lost=Math.min(person.hp-1,Math.min(6,Math.floor(tiles)-2));
  person.hp-=lost;
  return lost;
}

export function eat(person,id) {
  if (!Object.hasOwn(ITEMS,id)) return false;
  const item=ITEMS[id];
  if (!item.food || !person.bag[id] || (person.food===LIMIT && person.hp===LIMIT)) return false;
  person.bag[id]--;
  person.food=Math.min(LIMIT,person.food+item.food);
  person.hp=Math.min(LIMIT,person.hp+item.heal);
  return true;
}

export function bake(person) {
  const bag=person.bag;
  if (bag.wheat<2 || bag.berry<1 || bag.pie>=99) return false;
  bag.berry--;
  bag.wheat-=2;
  bag.pie++;
  return true;
}

export function share(from,to,id) {
  if (!to || from===to || !Object.hasOwn(ITEMS,id) || !from.bag[id] || to.bag[id]>=99) return false;
  from.bag[id]--;
  to.bag[id]++;
  return true;
}

// Prefer a pie after a bad landing. Never borrow a hidden guest's food.
export function tend(person,other) {
  if (person.food>6 && person.hp>8) return null;
  const cooked=!person.bag.pie && bake(person);
  const foods=cooked || person.hp<=8 || person.food<=3 ? ['pie','carrot','berry'] : ['berry','carrot','pie'];
  const id=foods.find(key=>person.bag[key]) || foods.find(key=>other?.bag[key]);
  if (!id) return null;
  const gift=!person.bag[id];
  if (gift && !share(other,person,id)) return null;
  return eat(person,id) ? {id,gift,...(cooked && {cooked:true})} : null;
}

export function harvest(trail,role,id,tools={}) {
  if (!seats.includes(role) || !PATCHES.includes(id) || trail.regrow[id]) return 0;
  const person=trail[role], bag=person.bag;
  const equipped=(id==='wood' && tools.axe) || (id==='stone' && tools.pick);
  const n=Math.min(99-bag[id],equipped ? 5 : id==='berry' ? 3 : 2);
  if (!n) return 0;
  bag[id]+=n;
  trail.regrow[id]=REGROW[id];
  // The last point never locks someone out of picking their own food.
  exert(person,id==='wood' || id==='stone' ? (equipped ? 18:36) : 12);
  return n;
}

export function deposit(person,stock) {
  const delivered={wood:0,stone:0};
  for (const id of ['wood','stone']) {
    const n=Math.min(99-stock[id],person.bag[id]);
    stock[id]+=n;
    person.bag[id]-=n;
    delivered[id]=n;
  }
  return delivered;
}
