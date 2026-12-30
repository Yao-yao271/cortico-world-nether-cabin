// Shared vocabulary for local activities, save files and both chat endpoints.
// Only seat identities survive a visit. The board and the players' names never do.
export const PARLOR = {gomoku:'五子棋',four:'四子棋',tv:'小电视',record:'唱片机'};
export const isBoard = kind => kind==='gomoku' || kind==='four';
export const isParlor = kind => typeof kind==='string' && Object.hasOwn(PARLOR,kind);
const seat = v => v==='host' || v==='guest';
const count = (n,max) => Number.isSafeInteger(n) && n>=0 && n<=max;
const moves = (kind,n) => count(n,kind==='gomoku'?121:42);

export function parlorPrefs(value) {
  const {auto,host,guest,draw,last}=value || {};
  if (typeof auto!=='boolean' || ![host,guest,draw].every(n=>count(n,999999))) return null;
  const prefs={auto,host,guest,draw};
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
  if (!isBoard(kind)) return {kind,phase};
  return seat(first) && moves(kind,ply) ? {kind,phase,first,ply} : null;
}
