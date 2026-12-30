import { ITEMS, LIMIT } from './cabin-packs.js';
import { brush } from './cabin-plains.js';

const seats=['host','guest'];
const tickets=new WeakMap();
const count=(n,min,max)=>Number.isSafeInteger(n) && n>=min && n<=max;
function ready(s) {
  return !!s?.host && !!s.guest && s.host.bag!==s.guest.bag && seats.every(r=>{
    const p=s[r],bag=p.bag;
    return count(p.hp,1,LIMIT) && count(p.food,0,LIMIT) &&
      count(bag?.berry,0,99) && count(bag?.wheat,0,99);
  }) && seats.some(r=>s[r].food<LIMIT || s[r].hp<LIMIT);
}

// A tray belongs to a single live pair and only spans the baking animation.
// Nothing is reserved, spent or persisted while the two walk up to the stove.
export function planPicnic(state) {
  if(!ready(state))return null;
  const a=state.host.bag,b=state.guest.bag;
  if(a.wheat+b.wheat<2 || a.berry+b.berry<1)return null;
  const rotate=state.team?.meals%2===1;
  const baker=a.wheat===b.wheat ? (rotate?'guest':'host') : a.wheat>b.wheat?'host':'guest';
  const helper=baker==='host'?'guest':'host';
  const hostWheat=b.wheat ? Math.min(a.wheat,1) : 2;
  const ingredients={
    host:{wheat:hostWheat,berry:0},
    guest:{wheat:2-hostWheat,berry:0},
  };
  ingredients[state[helper].bag.berry?helper:baker].berry=1;
  for(const r of seats)Object.freeze(ingredients[r]);
  const plan=Object.freeze({baker,helper,ingredients:Object.freeze(ingredients)});
  tickets.set(plan,seats.map(r=>{
    const person=state[r],{bag}=person;
    return {person,bag,wheat:bag.wheat,berry:bag.berry};
  }));
  return plan;
}

// Divide one pie's two effects independently. If both need a share, even
// the less hungry (or less hurt) partner gets at least one point.
function divide(a,b,key,amount) {
  const left=LIMIT-a[key],right=LIMIT-b[key];
  const total=Math.min(left+right,amount);
  const share=left && right ? Math.max(1,Math.min(total-1,Math.round(total*left/(left+right)))) : Math.min(left,total);
  a[key]+=share;
  b[key]+=total-share;
}

export function servePicnic(state,plan) {
  const ticket=tickets.get(plan);
  if(!ticket)return false;
  tickets.delete(plan);
  // Walking may change appetite. Moving ingredients or changing a seat
  // invalidates the old tray, even if the other pack could cover the cost.
  if(!ready(state) || !ticket.every(({person,bag,wheat,berry},i)=>
    state[seats[i]]===person && person.bag===bag && bag.wheat===wheat && bag.berry===berry &&
    ['hp','food'].every(k=>Object.getOwnPropertyDescriptor(person,k)?.writable) &&
    ['wheat','berry'].every(k=>Object.getOwnPropertyDescriptor(bag,k)?.writable)))return false;
  for(const r of seats) {
    const {bag}=state[r],portion=plan.ingredients[r];
    bag.wheat-=portion.wheat;
    bag.berry-=portion.berry;
  }
  // Served directly on two plates, so even full pie stacks are fine.
  divide(state.host,state.guest,'food',ITEMS.pie.food);
  divide(state.host,state.guest,'hp',ITEMS.pie.heal);
  return true;
}

const ink='#311c31',cream='#ffefbb',gold='#ffbd4c',copper='#bd5b2e';
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>1-(1-clamp(n))**2;

function stove({c,r,disc},heat,beat) {
  const halo=c.createRadialGradient(40,46,4,40,46,34);
  halo.addColorStop(0,'#ffbc35eb');halo.addColorStop(1,'#ff982200');
  c.globalAlpha=.3+.7*heat;r(6,12,68,68,halo);c.globalAlpha=1;
  // Enamel stove with hinged brass handles, short feet and a fire grate.
  for(const x of [25,50]){
    r(x,65,6,9,ink);r(x+1,69,3,4,copper);r(x+1,69,2,2,gold);
  }
  for(const x of [18,53]){
    r(x,44,9,9,ink);r(x+1,45,7,7,gold);r(x+2,47,5,4,ink);
    r(x+1,45,4,1,cream);
  }
  r(22,40,36,27,ink);r(24,65,32,5,ink);r(24,43,32,23,'#155060');
  r(24,44,32,16,'#1c9491');r(25,45,30,9,'#42c6a6');
  r(26,46,2,6,'#aff9c2');r(26,53,2,2,'#82f4bf');r(53,46,2,15,'#228487');
  r(26,67,28,1,copper);r(26,66,28,1,gold);
  disc(40,56,11,10,ink);disc(40,56,10,9,copper);disc(40,55,10,8,gold);
  disc(40,56,9,8,ink);disc(40,57,8,6,'#581a27');
  for(let j=0;j<3;j++) {
    const x=35+j*5,y=59-Math.round((j===1?9:5)*heat+Math.sin(beat+j*4)*heat);
    r(x-1,y,3,61-y,'#ff5923');r(x-2,y+2,5,60-y,'#ff8824');
    r(x-1,y+2,3,60-y,'#ffce3a');r(x,y+3,1,59-y,cream);
  }
  r(31,60,19,2,ink);r(34,63,13,1,copper);r(32,60,16,1,'#8e402a');
  r(20,38,40,7,ink);r(21,39,38,4,copper);r(21,39,38,2,gold);
  r(22,39,10,1,cream);r(42,39,6,1,cream);
}

// Draw each side of the same pie through a clip so the two cut faces
// meet without an extra outline until the moment they part.
function pastry({c,r,disc},fruit,toast,lift,gap) {
  for(const d of [-1,1]){
    c.save();
    c.translate(d*gap,-lift);
    c.beginPath();c.rect(d<0?21:40,20,19,21);c.clip();
    r(25,33,30,5,ink);r(27,36,26,4,ink);r(28,35,24,4,copper);
    r(27,34,26,3,toast>.48?'#e97d30':'#e9aa63');
    for(let x=30;x<52;x+=4)r(x,35,2,3,'#ffcb5b');
    disc(40,33,16,5,ink);disc(40,33,15,4,toast>.55?'#e3832c':'#ffd381');
    disc(40,32,13,3,cream);
    if(fruit>0){
      for(let i=0;i<5 && i/5<fruit;i++){
        const x=30+i*5;
        disc(x,32,3,3,'#a4173d');disc(x,31,2,2,'#f93841');r(x-1,30,2,1,'#ffb792');
      }
    }
    if(toast>0){
      for(let j=0;j<5;j++)for(let i=0;i<6;i++){
        r(27+j*5+i,29+i,2,1,toast>.6?'#ffb843':cream);
        r(27+j*5+i,34-i,2,1,toast>.6?'#ffde75':'#ffe5a4');
      }
      r(26,35,28,1,toast>.6?gold:cream);
    }
    if(gap) {
      r(d<0?39:40,29,1,11,ink);
      r(d<0?38:41,32,1,5,'#b81837');
    }
    c.restore();
  }
}

function mix(g,t,side) {
  const {r,disc}=g;
  const roll=clamp(t/.46);
  if(roll===1)pastry(g,clamp((t-.72)/.25),0,0,0);
  else {
    const dough=Math.round(6+roll*9),height=Math.round(7-roll*3);
    disc(40,37-height,dough+1,height+1,ink);disc(40,37-height,dough,height,'#e99048');
    disc(40,36-height,dough-1,height-1,cream);
    const x=40-side*Math.round(Math.sin(roll*2*Math.PI)*6);
    const y=33-2*height;
    r(x-15,y,31,4,ink);r(x-14,y+1,29,2,copper);
    r(x-10,y-2,21,8,ink);r(x-9,y-1,19,6,'#bc642e');
    r(x-9,y,19,3,gold);r(x-7,y,12,1,cream);
  }
  if(t>.46 && t<.79) {
    const q=(t-.46)/.33;
    const x=40+side*Math.round(24*(1-q)),y=Math.round(24-9*Math.sin(q*Math.PI)+q*5);
    disc(x,y,5,5,ink);disc(x,y,4,4,'#b7133a');disc(x-1,y-1,3,3,'#f53144');
    r(x-2,y-2,2,2,'#ffe6b5');r(x,y-7,5,3,'#386036');r(x+1,y-7,3,2,'#a6ea44');
  }
}

function steam({c,r,disc},t) {
  for(let i=0;i<3;i++) {
    const q=(t+.31*i)%1;
    const x=30+i*10+Math.round(2.5*Math.sin(8*q+i)),y=25-Math.round(19*q);
    c.globalAlpha=.8*Math.sin(q*Math.PI);
    disc(x,y,2,2,'#ffefc1');r(x-1,y,2,5,'#fffbd6');
  }
  c.globalAlpha=1;
}

// 44 pixels across the handles, the floor is row 74. When 'share' ends,
// the centres of the two portions are (.27 left/right, .99 up) in stove widths.
export function createPicnic(parent) {
  const canvas=parent.ownerDocument.createElement('canvas');
  canvas.className='picnic-stove';
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',pointerEvents:'none',zIndex:'15',imageRendering:'pixelated'});
  parent.appendChild(canvas);
  const g=brush(canvas,80,82),{c,r,disc}=g;
  function draw({x,ground,size,phase,t,side=1,reduced=false}) {
    const scale=size/44;
    t=reduced ? ({set:1,mix:.64,bake:.88,share:1,tidy:1}[phase]??1) : clamp(t);
    Object.assign(canvas.style,{left:Math.round(x-40*scale)+'px',top:Math.round(ground-74*scale)+'px',
      width:80*scale+'px',height:82*scale+'px'});
    c.clearRect(0,0,80,82);
    // The baker sets it down. After serving, the helper takes it away.
    // The shadow stays on the floor through the handoff and the tiny rebound.
    const appear=phase==='set'?clamp(t/.78):phase==='tidy'?clamp((1-t)/.68):1;
    canvas.style.opacity=String(clamp(appear*3));
    if(appear===0)return;
    c.save();
    const dx=Math.round(side*(phase==='tidy'?16:-16)*(1-ease(appear)));
    const bounce=phase==='set' && t>.78 ? 1.5*Math.sin((t-.78)*Math.PI/.22) : 0;
    const lift=Math.round(8*(1-appear)+4*Math.sin(appear*Math.PI)+bounce);
    disc(40+dx,74,20-lift,2,'#210f22a6');
    c.translate(dx,-lift);
    const heat=phase==='bake'?1:phase==='share'?1-.75*t:phase==='tidy'?.25*(1-t):.32;
    stove(g,heat,reduced?0:t*19);
    if(phase==='mix')mix(g,t,side);
    if(phase==='bake') {
      pastry(g,1,t,0,0);
      steam(g,t*1.6);
    }
    if(phase==='share'){
      const lift=Math.round(4*ease(t/.38)),gap=Math.round(5*ease((t-.32)/.62));
      pastry(g,1,1,lift,gap);
      for(const d of [-1,1]){
        const u=clamp((t-.18)/.82),px=40+d*(15+9*u),py=26-8*u;
        const arm=1+Math.round(2*Math.sin(Math.PI*u));
        r(px-arm,py,arm*2+1,1,gold);r(px,py-arm,1,arm*2+1,cream);
      }
    }
    c.restore();
  }
  return {draw,remove:()=>canvas.remove()};
}
