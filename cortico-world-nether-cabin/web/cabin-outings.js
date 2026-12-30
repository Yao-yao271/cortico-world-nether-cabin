import { ARCADE, isArcade } from './cabin-parlor-data.js';

// The two seats decide on an intention. Travel, supplies and accidents belong
// to the simulation. No activity includes an automatic sequel.
export const OUTINGS=Object.freeze({
  roam:'逛平原',farm:'照看菜园',mine:'探矿',picnic:'烤浆果派',board:'下棋',
  read:'读书',ball:'玩球',tv:'看电视',record:'听唱片',build:'搭新家',lamp:'点亮星灯',
  ...ARCADE,
});
export const isOuting=id=>typeof id==='string' && Object.hasOwn(OUTINGS,id);
export const recentIds=ids=>Array.isArray(ids)?ids.slice(0,3).filter(isOuting):[];
export function remember(s,id,arrival) {
  if(!isOuting(id))return;
  const push=items=>[id,...recentIds(items).slice(0,2)];
  s.outings={visits:arrival?push(s.outings?.visits):recentIds(s.outings?.visits),recent:push(s.outings?.recent)};
}

const together=(s,seats,item)=>seats.reduce((n,r)=>n+s[r].bag[item],0);
const readyForPie=(s,seats)=>together(s,seats,'wheat')>=2 && together(s,seats,'berry')>=1;
const peckish=p=>p.food<20 || p.hp<20;
const hungry=p=>p.food<=6 && !p.bag.pie && !p.bag.carrot && !p.bag.berry;
export function needsFood(s,seats) {
  return seats.find(r=>hungry(s[r]));
}

// Only expose feasible activities. In particular a hidden guest is never
// counted for a meal or a lamp. Turning off invitations also hides the TV.
export function optionsFor(s,seats,{build,parlor,lamp,farm}) {
  const pair=seats.length===2,options=[];
  if(pair && build)options.push('build');
  if(farm)options.push('farm');
  if(seats.every(r=>s[r].hp>=4 && s[r].food>2) &&
     seats.some(r=>['stone','crystal','copper'].some(k=>s[r].bag[k]<98)))options.push('mine');
  if(pair && seats.some(r=>peckish(s[r])))options.push('picnic');
  if(lamp && ['copper','crystal'].every(k=>together(s,seats,k)))options.push('lamp');
  if(pair && parlor)options.push('board','tv','record',...Object.keys(ARCADE));
  options.push('roam','read','ball');
  // List nearby opportunities first. The weighted draw can still select
  // any legal activity, including leaving a mine or walking out of a room.
  const nearby=s.scene==='mine'?'mine':s.scene==='plain'?(s.zone===1?'farm':s.zone===2?'mine':null):
    readyForPie(s,seats)?'picnic':null;
  if(options.includes(nearby))options.unshift(...options.splice(options.indexOf(nearby),1));
  return options;
}

// Two local preferences, used in the standalone game and when no model pair
// is available. Each seat sees its own pack and appetite. Recent suggestions
// lose weight, and an immediate repeat is excluded when alternatives exist.
function preference(id,s,role,env) {
  const {bag,food,hp}=s[role];
  const inside=['cabin','home'].includes(s.scene);
  const indoors=inside || env.rain;
  switch(id) {
    case 'mine':return s.scene==='mine'?14:food<8?1:s.zone===2?7:bag.crystal?2:4;
    case 'lamp':return bag.crystal?10:6;
    case 'picnic':return (food<13 || hp<15?7:1)+(readyForPie(s,['host','guest'])?4:0);
    case 'roam':return hungry(s[role])?18:env.rain?1:bag.berry<2?5:3;
    case 'farm':return env.ripe?8:s.zone===1?7:bag.seed?3:2;
    case 'board':return (indoors?5:2)+(env.lastWinner===role?0:1);
    case 'read':return indoors?4:1;
    case 'ball':return food<7?1:3;
    case 'tv':case 'record':return indoors?2:1;
    case 'volley':return indoors && food>9?3:1;
    case 'bridge':return env.rain?4:inside?2:1;
    case 'berries':return indoors && bag.berry?3:1;
    case 'snowball':return food>12?3:1;
    case 'fishing':return env.rain || inside?3:2;
    case 'bakery':return bag.berry || indoors?4:1;
    case 'paint':return indoors && food>9?3:1;
    case 'build':return bag.wood || bag.stone?7:4;
  }
}

const invites={
  roam:['去平原找找好吃的？','出门跑一圈，看谁先找到果子！'],
  farm:['一起去看看菜园吧？','去田里转转？我来拿水壶。'],
  mine:['去矿洞碰碰运气？','想去地下找几块闪闪发光的石头。'],
  picnic:['我们烤个浆果派分着吃吧！','今天想吃热乎的派，一起做吗？'],
  board:['来盘棋？我想试个新招！','棋盘拿出来，咱俩比一局？'],
  read:['陪我翻两页故事书吧？','想跟你挤在一起看书。'],
  ball:['接球吗？我刚想出一个新招！','一起玩球吧，这次轻点扔。'],
  tv:['小电视里会放什么呀？','找个舒服的位置一起看电视吧。'],
  record:['一起听张唱片怎么样？','想听点音乐，你陪我吗？'],
  volley:['来打一局云顶排球？','试试谁能接住我的扣球！'],
  bridge:['一起跑过桥，点亮两排灯吧。','高灯要跳，低灯就直走，来吗？'],
  berries:['我拿好篮子啦，一起来接莓果？','我们这次能接几颗金果呀？'],
  snowball:['比比谁的雪球扔得准？','雪场开门啦！去打场雪仗吧。'],
  fishing:['去月湾钓鱼吧，我带两条船！','你看，月亮底下有金鱼。要去钓吗？'],
  bakery:['去烘焙坊烤一盘蛋糕吧？','咱俩开家甜品店怎么样？'],
  paint:['去抢地盘？小心我把你的砖全踩走！','彩砖上有星星，来比谁占得多？'],
  build:['一起搭一间新房子吧？','想亲手搭个家，你来帮忙吗？'],
  lamp:['把带回来的水晶做成星灯吧！','带上铜矿和水晶，去新家点灯吧？'],
};
const agree={
  roam:'好呀！找到的东西一人一半。',farm:'好，看看有哪一垄需要照料。',mine:'走，我跟紧你。听见碎石响就停下！',
  picnic:'好，我先数数还缺什么。',board:'好，棋盘交给我。',read:'好，翻页的时候等我一下。',ball:'来吧，看我的！',
  volley:'你先发，我来接！',bridge:'我走下面，咱俩一起点亮！',berries:'好，看到紫刺就躲开哦。',
  snowball:'等我把围巾系好！',fishing:'我盯着深水，你小心水母。',bakery:'来，分头传料看火！',paint:'好呀，上下两层我都要！',
  tv:'好呀，给你留个位置。',record:'好呀，我去摆好唱片机。',build:'好，我去看哪儿适合打地基。',lamp:'走，让家里也有星星。',
};
const suggestion=id=>isArcade(id)?'玩一局'+OUTINGS[id]:OUTINGS[id];
export function localTalk(s,seats,options,env,arrival,rng=Math.random) {
  const recent=recentIds(s.outings?.recent),visits=arrival?recentIds(s.outings?.visits):[];
  const candidates=options.filter(k=>k!==recent[0] && k!==visits[0]);
  const choices=candidates.length?candidates:options;
  const pick=role=>{
    // Adding cartridges shouldn't crowd out the farm, mine and building.
    const weights=choices.map(k=>preference(k,s,role,env)*
      (recent.includes(k) ? .24:1)*(visits.includes(k) ? .35:1));
    const arcadeTotal=weights.reduce((sum,w,i)=>sum+(isArcade(choices[i])?w:0),0);
    if(arcadeTotal){
      const budget=env.rain?8:['cabin','home'].includes(s.scene)?6:3;
      const played=isArcade(recent[0]) || isArcade(visits[0]);
      const share=budget*(played?.6:1)/arcadeTotal;
      choices.forEach((k,i)=>{if(isArcade(k))weights[i]*=share;});
    }
    let roll=rng()*weights.reduce((a,b)=>a+b,0);
    return choices.find((_,i)=>(roll-=weights[i])<0) || choices.at(-1);
  };
  if(seats.length<2)return {activity:pick(seats[0]),lines:[]};
  const [a,b]=rng()<.5?seats:[...seats].reverse();
  const first=pick(a),second=pick(b);
  const proposal=invites[first][rng()<.5?0:1];
  const lines=[{role:a,line:proposal}];
  if(first===second || rng()<.36) {
    lines.push({role:b,line:agree[first]});
    return {activity:first,lines};
  }
  lines.push({role:b,line:'我倒想先'+suggestion(second)+'，怎么样？'});
  const activity=rng()<.52?second:first;
  lines.push({role:a,line:activity===second?agree[second]:'我还是想'+suggestion(first)+'，一起吧！'});
  return {activity,lines};
}

// Recompute the next *single* action against the real world after each job.
// The plan owns no materials, teleport targets or delayed follow-up actions.
export function nextAction(id,s,seats,env) {
  const outside=s.scene==='plain',below=s.scene==='mine',indoors=!outside && !below;
  const toPlain={kind:'door',target:'plain'};
  const goto=zone=>({kind:'travel',zone});
  const room=target=>below?toPlain:{kind:'door',target};
  const need=needsFood(s,seats);
  if(need) {
    if(!outside)return toPlain;
    if(s.zone!==0)return goto(0);
    return s.regrow.berry?{kind:'wait'}:{kind:'harvest',role:need,item:'berry'};
  }
  if(id==='mine') {
    if(below)return {kind:'dig'};
    if(!outside)return toPlain;
    return s.zone===2?{kind:'door',target:'mine'}:goto(2);
  }
  if(id==='farm' || id==='roam' || id==='build') {
    if(!outside)return toPlain;
    const zone=id==='farm'?1:0;
    return s.zone===zone?{kind:id}:goto(zone);
  }
  if(id==='picnic') {
    if(seats.length!==2 || !seats.some(r=>peckish(s[r])))return {kind:'done'};
    if(!readyForPie(s,seats)) {
      if(!outside)return toPlain;
      if(s.zone!==0)return goto(0);
      const missing=['wheat','berry'].filter(k=>together(s,seats,k)<(k==='wheat'?2:1));
      const item=missing.find(k=>!s.regrow[k]);
      if(!item)return {kind:'wait'};
      return {kind:'harvest',item,role:seats.find(r=>!s[r].bag[item]) || seats[0]};
    }
    return indoors?{kind:'picnic'}:room(env.home);
  }
  if(id==='lamp') {
    if(!env.lamp)return {kind:'done'};
    if(indoors && (s.scene!=='home' || s.residence!==env.lamp))return toPlain;
    if(!indoors)return room(env.lamp);
    const role=seats.find(r=>s[r].bag.crystal && s[r].bag.copper);
    if(role)return {kind:'lamp',role};
    const from=seats.find(r=>s[r].bag.copper);
    return from && seats.some(r=>s[r].bag.crystal)?{kind:'pass',role:from,item:'copper'}:{kind:'done'};
  }
  const paired=isArcade(id) || ['board','tv','record'].includes(id);
  if(!paired && !['ball','read'].includes(id))return {kind:'done'};
  if(paired && (!env.parlor || seats.length!==2))return {kind:'done'};
  return indoors?{kind:'play',game:id}:room(env.home);
}
