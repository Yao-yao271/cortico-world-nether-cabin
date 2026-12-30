import { ITEMS } from './cabin-packs.js';
import { blockSvg, BLOCK_TYPE_MAP } from './cabin-blocks.js';

const labels={axe:'石斧',pick:'石镐',water:'浇水壶',rock:'敲矿石',hand:'徒手',ladder:'救援梯'};
const label=id=>ITEMS[id]?.name || labels[id] || BLOCK_TYPE_MAP[id]?.label || id;
const art={
  carrot:'<path fill="#82c84d" d="M9 1h2v3h2V2h2v5h-4v2H8z"/><path fill="#368b54" d="M11 4h2V2h2v4h-4z"/><path fill="#b44826" d="M1 13h2V9h2V6h2V4h3v2h2v4h-2v2H6v2H4v1H1z"/><path fill="#ff8e37" d="M2 13h1V9h2V6h2V4h2v2h2v3H8v2H5v2z"/><path fill="#ffde68" d="M6 7h2v1H6zM4 10h2v1H4z"/>',
  seed:'<path fill="#a25421" d="M2 11v-1h2V8h4v4H6v2H2zM8 6h2V3h3V2h2v5h-2v1H8zM10 13v-2h2v-1h3v3h-2v1h-3z"/><path fill="#fff69c" d="M2 11h2V9h3v1H5v2H2zM9 5h2V3h3v2h-2v1H9zM10 12h3v1h-3z"/><path fill="#85db45" d="M1 3h3v1h2V1h3v2H7v4H4V5H1z"/>',
  copper:'<path fill="#783a37" d="M1 6h3V4h3V2h6v3h2v6h-2v2h-3v1H4v-2H1Z"/><path fill="#f07d47" d="M2 6h3V4h3V2h5v4h1v3h-4v3H4v-2H2Z"/><path fill="#ffca80" d="M3 6h3V5h2V3h4v1h-2v2H7v2H3Z"/><path fill="#ad4631" d="M7 8h2v4H6v-2h1zM11 6h2v3h-2z"/>',
  crystal:'<path fill="#2f6379" d="M3 4h2V2h2V0h3v2h2v2h2v7h-2v2h-2v2H6v-2H4v-2H2V4Z"/><path fill="#2dd0e9" d="M4 5h2V3h2V1h1v2h2v2h1v6h-2v2H6v-2H4Z"/><path fill="#2872dc" d="M9 6h4v4h-2v2H9Z"/><path fill="#c9fffd" d="M4 5h2V3h2V2h1v4H7v4H5Z"/>',
  water:'<path fill="#396087" d="M1 7h3v1h2V6h4V4h4v2h1v5h-3v3H5v-3H3V9H1z"/><path fill="#76ceea" d="M1 6h2v1h2v1h2V6h5v6H6V9H3V8H1zM12 5h2v4h-1V6h-1z"/><path fill="#ddfbff" d="M7 7h4v1H7zM1 5h3v1H1z"/>',
};
export function fieldIcon(id) {
  return art[id] ? '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+art[id]+'</svg>' :
    Object.hasOwn(BLOCK_TYPE_MAP,id) ? blockSvg(id) : '';
}
export function beltItems(bag,stock) {
  const ids=Object.keys(ITEMS).filter(id=>bag[id]>0);
  for(const id of ['axe','pick'])if(stock[id])ids.push(id);
  return ids;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mod=(x,m)=>(x%m+m)%m;

// These elements live on a separate overlay. Mirroring or clipping a character
// (e.g. getting into bed) must not flip or crop any of the numbers or slots.
export function createSatchel({ui,el,roles,point,hand,icon,petHeight,speaking,reduced,command}) {
  const records={};
  let offset=0,active='host';
  for (const role of ['host','guest']) {
    const anchor=el(ui,'div','pack-anchor');
    anchor.dataset.role=role;
    const vitals=el(anchor,'div','pack-vitals');
    vitals.setAttribute('role','status');
    vitals.hidden=true;
    const meters={};
    for(const kind of ['hp','food']) {
      const row=el(vitals,'div','trip-meter');
      row.dataset.vital=kind;
      const range=el(row,'span','trip-emblems');
      range.innerHTML=icon(kind).repeat(10);
      const fill=el(range,'span','trip-fill');
      fill.innerHTML=icon(kind).repeat(10);
      meters[kind]={row,fill,counter:el(row,'b','')};
    }
    const wheel=el(anchor,'div','pack-wheel');
    wheel.hidden=true;
    const title=el(wheel,'span','pack-label');
    const strip=el(wheel,'div','pack-strip');
    const rail=el(strip,'div','pack-rail');
    const cursor=el(strip,'i','pack-cursor');
    cursor.setAttribute('aria-hidden','true');
    const held=el(ui,'div','pack-in-hand');
    held.dataset.role=role;
    held.hidden=true;
    records[role]={anchor,vitals,meters,wheel,title,rail,held,choice:null,timers:{}};
  }
  function timer(n,key,ms,fn) {
    clearTimeout(n.timers[key]);
    n.timers[key]=setTimeout(fn,ms);
  }
  function position(cam=offset) {
    offset=cam;
    const list=roles();
    let last;
    for (const role of list) {
      const n=records[role];
      if (n.wheel.hidden && n.vitals.hidden && n.held.hidden) continue;
      const p=point(role),h=hand(role),x=p.x-offset;
      const y=p.y-petHeight(role);
      const width=n.wheel.hidden?62:90;
      let lift=speaking(role)?54:0;
      const show=x>-15 && x<innerWidth+15;
      n.anchor.style.visibility=n.held.style.visibility=show?'':'hidden';
      if (!show) continue;
      const high=(n.wheel.hidden?0:65)+(n.vitals.hidden?0:39);
      if(last && Math.abs(x-last.x)<width+last.width && Math.abs(y-last.y)<high+45) lift+=last.high+12;
      const top=Math.max(high+7,y-12-lift);
      const dx=clamp(x,width,innerWidth-width);
      n.anchor.style.transform='translate('+Math.round(dx)+'px,'+Math.round(top)+'px)';
      n.held.style.left=Math.round(h.x-offset)+'px';
      n.held.style.top=Math.round(h.y)+'px';
      n.held.style.transform=h.x<p.x?'scaleX(-1)':'';
      last={x,y,width,high};
    }
  }
  function render(state,role) {
    active=role;
    for (const [seat,n] of Object.entries(records)) {
      const visible=roles().includes(seat);
      n.anchor.hidden=!visible;
      const p=state[seat];
      const changed=n.prev && (p.hp!==n.prev.hp || p.food!==n.prev.food);
      if (visible && changed) {
        for (const [id,{row,counter,fill}] of Object.entries(n.meters)) {
          const v=p[id],delta=v-n.prev[id];
          row.classList.toggle('low',v<=6);
          row.classList.toggle('loss',delta<0);
          row.classList.toggle('gain',delta>0);
          fill.style.clipPath='inset(0 '+(100-v*5)+'% 0 0)';
          counter.textContent=String(v);
          row.setAttribute('aria-label',(id==='hp'?'生命':'饱食')+v+'/20');
        }
        n.vitals.hidden=false;
        n.vitals.dataset.change=p.hp<n.prev.hp?'hurt':p.food<n.prev.food?'hungry':'recover';
        if(!reduced()) n.vitals.animate([{scale:.82},{scale:1.08},{scale:1}],{duration:225});
        timer(n,'health',2650,()=>{n.vitals.hidden=true;position();});
      }
      if (!visible) {
        // The hand is a sibling of the head overlay. A pending reel lift
        // must not draw a floating item after this seat has gone home.
        for (const pending of Object.values(n.timers))clearTimeout(pending);
        n.vitals.hidden=n.wheel.hidden=n.held.hidden=true;
      }
      n.prev={hp:p.hp,food:p.food};
    }
    position();
  }
  function roll(role,id,state,stock,{manual=false,step=0,handItem=true}={}) {
    if(!id || !roles().includes(role))return;
    const n=records[role],bag=state[role].bag;
    const ids=beltItems(bag,stock);
    if(!ids.includes(id))ids.push(id);
    const next=ids.indexOf(id),prev=ids.indexOf(n.choice);
    const advance=step || (prev!==-1 && prev!==next ? clamp(next-prev,-3,3):n.wheel.hidden?2:1);
    n.choice=id;
    n.wheel.hidden=false;
    n.wheel.dataset.item=id;
    n.wheel.dataset.manual=String(manual);
    n.title.textContent=label(id)+(manual?' · R 使用':'');
    if (manual && bag[id] && roles().length===2) {
      const give=el(n.title,'button','pack-give','Q 抛给伙伴');
      give.type='button';
      give.addEventListener('pointerdown',e=>e.stopPropagation());
      give.addEventListener('click',e=>{e.stopPropagation();if(role===active)command('toss');});
    }
    n.rail.replaceChildren();
    for(let at=-5;at<=5;at++) {
      const key=ids[mod(next+at,ids.length)];
      const cell=el(n.rail,'span','pack-slot');
      const repeated=ids.length<5 && (at < -Math.floor((ids.length-1)/2) || at>Math.floor(ids.length/2));
      if (repeated && at>=-2 && at<=2) continue;
      cell.dataset.item=key;
      const image=el(cell,'span','trip-icon');
      image.innerHTML=icon(key);
      if (bag[key]) el(cell,'b','',String(bag[key]));
      if (!at) cell.classList.add('chosen');
      if (manual && Math.abs(at)<=2) {
        cell.addEventListener('pointerdown',e=>e.stopPropagation());
        cell.addEventListener('click',e=>{
          e.stopPropagation();
          if(role===active)command(at?'roll-'+key:'use-held');
        });
      }
    }
    const duration=reduced()?0:manual?175:325;
    n.rail.getAnimations().forEach(a=>a.cancel());
    if (duration) n.rail.animate([{translate:(advance*32)+'px 0'},{translate:'0 0'}],
      {duration,easing:'cubic-bezier(.18,.82,.18,1.05)'});
    n.held.hidden=true;
    clearTimeout(n.timers.lift);
    if(handItem) {
      n.held.innerHTML=icon(id);
      n.held.dataset.item=id;
      timer(n,'lift',duration,()=>{
        n.held.hidden=false;position();
        if(!reduced()) n.held.animate([{translate:'0 -30px',scale:.55},{translate:'0 0',scale:1}],{duration:160,easing:'ease-out'});
      });
    }
    timer(n,'item',manual?2400:1110,()=>{n.wheel.hidden=n.held.hidden=true;position();});
    position();
  }
  function putAway(role) {
    const n=records[role];
    clearTimeout(n.timers.item);clearTimeout(n.timers.lift);
    n.wheel.hidden=n.held.hidden=true;
    position();
  }
  function clear() {
    for (const role of Object.keys(records)) {
      putAway(role);
      clearTimeout(records[role].timers.health);
      records[role].vitals.hidden=true;
    }
  }
  return {roll,position,render,putAway,clear,current:role=>records[role].choice,
    visible:role=>!records[role].wheel.hidden && records[role].wheel.dataset.manual==='true'};
}
