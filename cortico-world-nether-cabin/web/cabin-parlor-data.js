// Shared vocabulary for local activities, save files and both chat endpoints.
// Only seat identities survive a visit. The board and the players' names never do.
export const ARCADE = Object.freeze({volley:'云顶排球',bridge:'双灯过桥',berries:'莓果接接乐',
  snowball:'雪团对战',fishing:'月湾钓鱼',bakery:'双人烘焙坊',paint:'彩砖抢地盘'});
export const PARLOR = {gomoku:'五子棋',four:'四子棋',tv:'小电视',record:'唱片机',...ARCADE};
export const isArcade = kind => typeof kind==='string' && Object.hasOwn(ARCADE,kind);
export const isVersus = kind => kind==='volley' || kind==='snowball' || kind==='paint';
export const isBoard = kind => kind==='gomoku' || kind==='four';
export const needsPair = kind => isBoard(kind) || isArcade(kind);
export const isParlor = kind => typeof kind==='string' && Object.hasOwn(PARLOR,kind);
const seat = v => v==='host' || v==='guest';
const count = (n,max) => Number.isSafeInteger(n) && n>=0 && n<=max;
const moves = (kind,n) => count(n,kind==='gomoku'?121:42);

// Projection games keep only the completed score. No keystrokes, positions,
// random seeds or unfinished games are persisted or passed through chat.
export const BRIDGE_ROUNDS=7, BRIDGE_GOAL=5, BERRY_GOAL=34, VOLLEY_GOAL=3;
export const SNOW_GOAL=4, FISH_GOAL=45, CAKE_GOAL=5, CAKE_ORDERS=8, PAINT_COLS=13;
const scoreLimits={volley:VOLLEY_GOAL,bridge:BRIDGE_ROUNDS,berries:80,snowball:SNOW_GOAL,
  fishing:96,bakery:CAKE_ORDERS,paint:PAINT_COLS*2};

export function pickArcade(last,random=Math.random){
  const available=Object.keys(ARCADE).filter(k=>k!==last);
  return available[Math.floor(random()*available.length)];
}
export function arcadeScore(value) {
  const {kind,host,guest,pairs}=value || {};
  if (!isArcade(kind)) return null;
  const limit=scoreLimits[kind];
  if (!count(host,limit) || !count(guest,limit)) return null;
  if ((kind==='volley'||kind==='snowball') && host===limit && guest===limit) return null;
  if (kind==='paint' && host+guest>limit) return null;
  if (kind==='bakery' && guest>host) return null;
  if (kind==='bridge') {
    if (!count(pairs,Math.min(host,guest)) || host+guest-pairs>BRIDGE_ROUNDS) return null;
    return {kind,host,guest,pairs};
  }
  return {kind,host,guest};
}

export function arcadeText({kind,host,guest,pairs}) {
  if (kind==='bridge') return '一起点亮 '+pairs+' / '+BRIDGE_GOAL+' 对灯';
  if (kind==='bakery') return '接到 '+host+' 份料，出炉 '+guest+' / '+CAKE_GOAL+' 份';
  if (kind==='fishing') return '合钓 '+(host+guest)+' / '+FISH_GOAL+' 分';
  if (kind==='paint') return '主位 '+host+' 块，伙伴 '+guest+' 块';
  if (kind==='berries') return '合计 '+(host+guest)+' / '+BERRY_GOAL+' 分';
  return '主位 '+host+' 比 '+guest+' 伙伴';
}

export function parlorPrefs(value) {
  const {auto,host,guest,draw,last}=value || {};
  if (typeof auto!=='boolean' || ![host,guest,draw].every(n=>count(n,999999))) return null;
  const prefs={auto,host,guest,draw};
  if (value.arcade!==undefined) {
    const rounds=value.arcade?.rounds, result=arcadeScore(value.arcade?.last);
    if (!count(rounds,999999) || !rounds || !result) return null;
    prefs.arcade={rounds,last:result};
  }
  if (last!==undefined) {
    const {kind,first,winner,ply}=last || {};
    if (!isBoard(kind) || !seat(first) || !(seat(winner) || winner==='draw') ||
        !moves(kind,ply) || ply<(kind==='gomoku'?9:7) || !prefs[winner] ||
        (winner==='draw' ? ply!==(kind==='gomoku'?121:42) : (winner===first)!==!!(ply%2))) return null;
    prefs.last={kind,first,winner,ply};
  }
  return prefs;
}

export function parlorStatus(value) {
  const {kind,phase,ply,first}=value || {};
  if (!isParlor(kind) || !['invite','walk','play','finish'].includes(phase)) return null;
  if (isArcade(kind)) {
    if (phase==='invite' || phase==='walk') return {kind,phase};
    const score=arcadeScore(value);
    return score && {...score,phase};
  }
  if (!isBoard(kind)) return {kind,phase};
  return seat(first) && moves(kind,ply) ? {kind,phase,first,ply} : null;
}
