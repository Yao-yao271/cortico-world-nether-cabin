import { brush } from './cabin-plains.js';

// One shared garden. Age zero is bare earth, age one is a seed. A single
// watering (or rain) carries it through to harvest. No wall-clock catch-up.
const rows=[
  {item:'carrot',title:'胡萝卜',x:.27,seconds:18,yield:3},
  {item:'wheat',title:'小麦',x:.50,seconds:24,yield:4},
  {item:'berry',title:'红莓',x:.73,seconds:30,yield:4},
];
const stall={id:'seeds',name:'领种子',x:.10,kind:'seeds',item:'seed'};
const record=v=>v && typeof v==='object' && !Array.isArray(v);
const bare=()=>({age:0,wet:false});
export function newFarm() {
  return {plots:rows.map(bare)};
}

export function readFarm(raw) {
  if(!record(raw) || !Array.isArray(raw.plots) || raw.plots.length!==rows.length)return null;
  const plots=[];
  for(const [i,crop] of rows.entries()){
    const p=raw.plots[i];
    if(!record(p) || !Number.isSafeInteger(p.age) || p.age<0 || p.age>crop.seconds+1 ||
      typeof p.wet!=='boolean' || (!p.age && p.wet) || (p.age>1 && !p.wet))return null;
    plots.push({age:p.age,wet:p.wet});
  }
  return {plots};
}

function task({item,title,x,seconds},{age,wet}) {
  const kind=!age?'sow':!wet?'water':age>seconds?'harvest':null;
  if(!kind)return null;
  const name=kind==='water'?'浇水':(kind==='sow'?'种':'收')+title;
  return {id:kind+'-'+item,name,x,kind,item};
}

export function farmTargets(state) {
  return [{...stall},...rows.map((crop,i)=>task(crop,state.plots[i])).filter(Boolean)];
}

export function tickFarm(state,{rain=false}={}) {
  let changed=false;
  for(const [i,crop] of rows.entries()){
    const p=state.plots[i];
    if(!p.age || p.age>crop.seconds || (!p.wet && !rain))continue;
    p.wet=true;
    p.age++;
    changed=true;
  }
  return changed;
}

const count=(bag,item)=>bag[item] ?? 0;
const fits=(bag,crop)=>count(bag,crop.item)+crop.yield<=99;
const failed=message=>({ok:false,message});

// The verb is part of the id. If both pets set out for the same job, the
// second arrival must not spend a seed or accidentally do the next job.
export function workFarm(state,id,bag) {
  const target=farmTargets(state).find(t=>t.id===id);
  if(!target)return failed('这垄已经有人照料过啦。');
  const {kind,item}=target;
  if(kind==='seeds'){
    if(count(bag,'seed'))return failed('先把手里的种子种下吧。');
    bag.seed=3;
    return {ok:true,message:'领到三粒种子！',effort:2,item:'seed'};
  }
  const index=rows.findIndex(c=>c.item===item);
  const crop=rows[index],p=state.plots[index];
  if(kind==='sow'){
    if(!count(bag,'seed'))return failed('去左边的种子摊领种子吧。');
    bag.seed--;
    p.age=1;
    return {ok:true,message:'种下'+crop.title+'，该浇水啦。',effort:9};
  }
  if(kind==='water'){
    p.wet=true;
    return {ok:true,message:'喝饱水，快快长！',effort:6};
  }
  if(!fits(bag,crop))return failed('背包里留出 '+crop.yield+' 个位置再来收吧。');
  bag[item]=count(bag,item)+crop.yield;
  state.plots[index]=bare();
  return {ok:true,item,message:crop.title+' +'+crop.yield,effort:10};
}

export function nextFarm(state,bag) {
  let water,sow;
  for(const [i,crop] of rows.entries()){
    const t=task(crop,state.plots[i]);
    if(!t)continue;
    if(t.kind==='water')water??=t.id;
    if(!fits(bag,crop))continue;
    if(t.kind==='harvest')return t.id;
    // A short crop should not starve out another bed on slow outings.
    if(t.kind==='sow' && (!sow || count(bag,t.item)<count(bag,sow.item)))sow=t;
  }
  if(water)return water;
  if(!sow)return null;
  return count(bag,'seed')?sow.id:stall.id;
}

// Draw small, deterministic sprites only on growth boundaries. The soil
// stays planted while the upper leaves and seed heads move in the breeze.
const ink='#392338',wood='#964934',edge='#e79845',light='#ffcf73';
function plank(r,x,y,w,h) {
  r(x,y,w,h,ink);r(x+1,y+1,w-2,h-2,wood);
  r(x+1,y+1,w-3,h-3,edge);
  if(h>w)r(x+1,y+1,1,h-3,light);else r(x+1,y+1,w-3,1,light);
}

function paintBed(canvas,item,phase,wet) {
  const {r,pick,rand,disc}=brush(canvas,96,48,731);
  disc(48,45,47,2,'#23182277');
  for(let i=0;i<8;i++){
    const x=7-Math.floor(i*.62);
    r(x,34+i,96-2*x,2,ink);
    r(x+2,34+i,92-2*x,1,i%2?wood:edge);
    if(i>0)r(x+4,34+i,88-2*x,1,wet?'#4a3141':'#874731');
  }
  for(let i=0;i<84;i++)r(12+rand(72),35+rand(7),rand(3)+1,1,
    pick(wet?['#392339','#604356','#583747']:['#9b542e','#6a3432','#c77d40']));
  for(let x=11;x<87;x+=12){
    disc(x+1,38,4,1,wet?'#2d1c34':'#562833');
    if(phase===1){
      r(x,36,3,2,'#dc8032');r(x+1,36,2,1,'#ffe68c');
    }
    if(wet && phase<5)r(x-3,40,3,1,'#80cfcb');
  }
  plank(r,3,41,90,5);
  for(const x of [4,31,61,87]){
    plank(r,x,40,5,7);r(x+2,42,2,2,ink);r(x+2,42,1,1,'#ffe68b');
  }
  for(const x of [14,38,70])r(x,43,6,1,'#b75d31');
  // An illustrated seed marker identifies even a completely fallow bed.
  if(phase>=3)return;
  plank(r,9,25,4,12);plank(r,3,16,16,14);
  r(5,18,11,9,'#683637');
  if(item==='carrot'){
    for(let j=0;j<5;j++)r(7+j,25-j,1+j,1,'#ff8324');
    r(12,19,3,2,'#98de3e');r(10,22,2,1,'#ffcc47');
  }else if(item==='wheat'){
    for(let j=0;j<6;j++)r(7+j,25-j,2,1,'#ffba3f');
    for(let j=0;j<3;j++)r(8+j*2,21-j,2,3,'#ffec6f');
  }else {
    disc(10,23,3,2,'#f72f46');r(9,21,2,1,'#ffdd9a');r(11,19,3,2,'#a0df49');
  }
}

function paintPlants(canvas,item,phase) {
  const {r,disc,rand,pick}=brush(canvas,96,48,23);
  const ready=phase===5,shade='#205441',green='#56a838',sun='#a6de40',shine='#e4ef69';
  function leaves(x,y,n) {
    r(x-1,y-n,3,n,shade);
    for(const side of [-1,1]){
      const h=Math.max(3,Math.round(n*.66)+rand(3));
      for(let i=0;i<h;i++){
        const dx=x+Math.round(i*.69+1)*side;
        r(dx-2,y-i-3,5,2,shade);
        r(dx-1,y-i-3,3,2,side===1?green:sun);
        if(i%3===0)r(dx-1,y-i-2,2,1,side===1?sun:shine);
      }
    }
    r(x,y-n,1,n-2,sun);
    r(x-1,y-n-2,3,3,green);r(x,y-n-2,2,1,sun);
  }
  if(phase===2){
    for(let x=11;x<87;x+=12)leaves(x,39,3+rand(2));
    return;
  }
  if(item==='carrot'){
    for(let x=11;x<87;x+=12){
      const y=39-(ready?8:phase===4?4:1);
      if(phase>=4){
        disc(x,y+3,5,4,'#922c24');r(x-3,y,7,6,'#fa651e');r(x-3,y,3,6,'#ff9229');
        r(x-3,y+1,2,2,'#ffdc6b');r(x+1,y+3,3,1,'#bd3f24');
        if(ready){r(x-3,y+6,6,3,'#f66c1a');r(x-3,y+6,2,1,'#b83c22');r(x-2,y+6,1,3,'#ff9e27');}
      }
      leaves(x,y,[0,0,0,6,10,15][phase]+rand(4));
    }
    return;
  }
  if(item==='wheat'){
    for(let x=9;x<90;x+=5){
      const top=40-[0,0,0,9,17,25][phase]-rand(8);
      r(x-1,top,3,40-top,ready?'#985422':shade);
      r(x,top,1,40-top,ready?'#ffb82a':sun);
      for(let j=0;j<6;j++)r(x+(x%2===1?1:-1)*j,36-j,2,3,ready?'#e99627':green);
      if(phase<4)continue;
      for(let j=0;j<5;j++){
        const xx=x+(j%2===0?0:-2),yy=top+j*2;
        r(xx,yy,3,3,ready?'#c36e26':green);
        r(xx,yy,2,2,ready?pick(['#ffdd48','#fff293','#ffba2e']):sun);
      }
      r(x,top-3,1,4,ready?'#fff5be':shine);
    }
    return;
  }
  const ry=phase===3?5:phase===4?9:12;
  for(let x=13;x<87;x+=14){
    const y=38-ry-rand(3);
    disc(x,y+1,10,ry+2,shade);disc(x,y,9,ry,green);
    for(let j=0;j<20;j++)r(x-7+rand(12),y-ry+rand(ry+1),3,2,pick([sun,green,'#347b37']));
    r(x-4,y-ry,6,1,shine);r(x+1,y-ry+2,4,1,sun);
  }
  if(phase<4)return;
  for(let x=9;x<89;x+=6){
    const y=38-ry*2+4+rand(5)+(x%12===3?ry:0);
    if(ready){
      disc(x,y,3,3,'#8c2440');disc(x,y-1,2,2,'#ff304a');r(x-1,y-2,2,1,'#ffce92');
      r(x+1,y-4,2,2,shade);
    }else{
      r(x-2,y,5,2,'#ffeac3');r(x,y-2,2,5,'#fff3d4');r(x,y,1,1,'#ed9534');
    }
  }
}

function paintStall(canvas) {
  const {r,disc,rand,pick}=brush(canvas,64,72,544);
  const sea='#177277',mint='#40caad',ivory='#fff3bd';
  disc(32,69,31,2,'#241a3077');
  for(const x of [9,49])plank(r,x,22,6,47);
  // Little sprout above a striped canvas awning.
  plank(r,30,9,4,10);
  for(let i=0;i<9;i++){
    r(29-i,11-i,4,4,'#254e31');r(30-i,10-i,3,3,'#9ddb45');
    r(31+i,11-i,5,5,'#254e31');r(32+i,10-i,3,4,'#5eb83e');r(33+i,10-i,2,1,'#cff560');
  }
  plank(r,10,13,44,5);
  for(let i=0;i<13;i++){
    const x=8-Math.floor(i*.5);
    r(x-1,16+i,66-x*2,2,ink);
    for(let j=0;j<7;j++){
      const w=(64-2*x)/7;
      r(x+j*w,16+i,Math.ceil(w),1,j%2?(i<8?ivory:'#eabb6c'):(i<8?mint:sea));
    }
  }
  for(let j=0;j<7;j++){
    const x=4+j*8;
    r(x-1,28,10,6,ink);r(x+1,34,6,2,ink);
    r(x,28,8,5,j%2?ivory:mint);r(x+1,32,6,2,j%2?'#ffe195':'#2ca387');
    r(x,28,8,1,j%2?'#fffad0':'#97f3c5');
  }
  plank(r,8,50,48,18);
  for(let i=0;i<3;i++){
    const x=11+i*15;
    plank(r,x,54,13,11);
    r(x+2,57,8,1,wood);r(x+4,60,6,1,wood);
    disc(x+7,47,7,5,ink);disc(x+7,47,6,4,pick(['#dab776','#bf6a3a','#ab6034']));
    for(let j=0;j<12;j++)r(x+3+rand(8),42+rand(4),2,2,pick([ivory,'#ffaf2e','#ffde72']));
    r(x+1,46,12,2,wood);r(x+2,47,10,1,light);
  }
  plank(r,5,50,54,5);
  // Hanging brass lamp.
  r(1,36,9,2,ink);r(4,37,2,6,ink);r(1,41,8,10,ink);r(2,43,6,6,'#f77922');
  r(3,43,4,5,'#ffef7a');r(4,43,2,3,ivory);
}

function paintScarecrow(canvas) {
  const {r,disc,rand}=brush(canvas,48,66,938);
  disc(24,63,19,2,'#201e3477');
  plank(r,21,32,5,32);plank(r,3,33,42,4);
  r(14,31,20,20,ink);r(16,32,16,16,'#38617c');
  for(const x of [5,32]){
    r(x,30,11,11,ink);r(x+1,32,9,7,'#27587d');r(x+1,32,9,3,'#5eb2bc');
    for(let i=0;i<6;i++)r((x===5?1:42)+rand(4),32+rand(7),3,1,light);
  }
  for(let i=0;i<14;i++)r(15+i,49,1,2+rand(6),i%2?'#ffc34c':'#a05523');
  r(18,34,2,13,edge);r(27,34,2,13,edge);r(18,39,11,9,edge);
  r(20,41,7,4,wood);r(19,39,1,2,light);r(27,39,1,2,light);
  disc(24,22,11,10,ink);disc(24,21,10,9,'#ffc46c');
  r(18,21,2,3,ink);r(28,21,2,3,ink);r(23,24,2,2,wood);r(21,27,6,1,ink);
  r(13,6,22,14,ink);r(15,7,18,11,edge);r(17,7,13,8,light);
  r(13,12,22,4,'#a84530');
  plank(r,6,15,36,5);
  r(14,30,20,5,ink);r(15,31,18,3,'#e44529');
  for(let i=0;i<9;i++)r(16-i,32+i,4,4,i%4?'#cd372d':'#ff803d');
  // The bird has decided the hat is its nest.
  r(26,2,6,5,ink);r(29,4,9,4,'#2b4765');r(35,3,5,2,ink);
  r(26,2,2,1,'#edf6ff');r(23,4,3,2,light);r(30,5,5,1,'#608394');
}

export function paintCan(canvas) {
  const {r,disc}=brush(canvas,29,21);
  const aqua='#49d6ca',sea='#2681a0';
  disc(21,11,7,7,ink);disc(21,11,5,5,aqua);disc(21,11,3,3,ink);
  r(9,2,11,10,ink);r(11,3,7,10,aqua);r(12,5,6,5,ink);
  for(let i=0;i<9;i++){
    r(3+i,6+i,4,4,ink);r(3+i,6+i,3,2,aqua);
  }
  r(0,7,5,5,ink);r(1,7,4,3,'#ffda74');
  r(8,9,15,12,ink);r(9,10,13,9,sea);r(10,11,8,7,aqua);
  r(10,10,10,2,'#a6f8df');
}

export function createFarmView({parent,command}) {
  const add=(into,tag,cls)=>{
    const node=parent.ownerDocument.createElement(tag);
    node.className=cls;
    if(tag==='canvas')node.setAttribute('aria-hidden','true');
    into.append(node);
    return node;
  };
  const yard=add(parent,'div','farm-yard');
  const lot=(cls,x)=>{
    const node=add(yard,'div','farm-lot '+cls);
    node.style.left=(x*100)+'%';
    return node;
  };
  function action(box){
    const button=add(box,'button','farm-action');
    button.type='button';
    button.addEventListener('click',e=>{
      e.stopPropagation();
      const id=button.dataset.farm;
      if(id)command(id);
    });
    return button;
  }
  const shop=lot('farm-shop',stall.x);
  paintStall(add(shop,'canvas','farm-stall'));
  const seeds=action(shop);
  seeds.dataset.farm=stall.id;
  seeds.textContent=stall.name;
  seeds.title='种子用完了？来领三粒吧。';
  paintScarecrow(add(lot('farm-guard',.9),'canvas','farm-scarecrow'));
  const beds=rows.map(crop=>{
    const box=lot('farm-bed',crop.x);
    return {box,crop,soil:add(box,'canvas','farm-soil'),leaves:add(box,'canvas','farm-leaves'),
      button:action(box)};
  });
  let lastSize='',sizeInfo;
  function render(state,{width,height,floor,cellSize=30,night=false,rain=false}){
    const size=[width,height,floor,cellSize,night,rain].join('/');
    if(size!==lastSize){
      lastSize=size;
      const px=Math.max(.5,Math.min(6,width/500,(height-floor)/170));
      sizeInfo={width,ground:height-floor+px,px,cellSize};
      const lift=Math.max(40,Math.min(height-floor-100,Math.max(45*px,cellSize*2+45)));
      yard.style.fontSize=px+'px';
      yard.style.top=(height-floor)+'px';
      yard.style.setProperty('--farm-lift',lift+'px');
      yard.style.setProperty('--stall-height',77*px+'px');
      yard.style.setProperty('--stall-width',64*px+'px');
      yard.style.setProperty('--plot-width',96*px+'px');
      yard.classList.toggle('farm-night',!!night);
      yard.classList.toggle('farm-rain',!!rain);
    }
    for(const [i,b] of beds.entries()){
      const plot=state.plots[i],{age,wet}=plot;
      if(age===b.age && wet===b.wet)continue;
      const {crop,box,button}=b;
      const phase=age<=1?age:2+Math.floor((age-2)*3/(crop.seconds-1));
      if(b.phase!==phase || b.wet!==wet){
        paintBed(b.soil,crop.item,phase,wet);
        b.leaves.hidden=phase<2;
        if(phase>=2)paintPlants(b.leaves,crop.item,phase);
        box.dataset.stage=phase;
        b.phase=phase;
      }
      b.age=age;b.wet=wet;
      const t=task(crop,plot);
      button.disabled=!t;
      if(t){
        button.dataset.farm=t.id;
        button.textContent=t.name;
        button.title=t.kind==='water'?'给'+crop.title+'浇水，下雨也能浇透':t.name;
      }else{
        delete button.dataset.farm;
        const remaining=crop.seconds+1-age;
        button.textContent=crop.title+' '+remaining+'s';
        button.title=crop.title+'还有 '+remaining+' 秒成熟';
        button.style.setProperty('--sprout',(age-1)*100/crop.seconds+'%');
      }
    }
  }
  function effect(id,hand,foreground){
    if(!sizeInfo || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const [kind,item]=id.split('-');
    const lot=kind==='seeds'?{box:shop,crop:stall}:beds.find(b=>b.crop.item===item);
    if(!lot)return;
    const {width,ground,px,cellSize}=sizeInfo;
    // The garden occupies the second screen. Keep a tool relative to the
    // actor's hand in world coordinates even as the camera follows them.
    const x=(1+lot.crop.x)*width;
    const dx=Number.isFinite(hand?.x)?hand.x-x:23*px;
    const dy=Number.isFinite(hand?.y)?hand.y-ground:-29*px;
    const water=kind==='water',scatter=kind==='sow';
    const burst=add(foreground || lot.box,'div','farm-burst');
    if(foreground)Object.assign(burst.style,{bottom:'auto',left:x+'px',top:ground+'px',fontSize:px+'px'});
    let sx=dx,sy=dy;
    if(water){
      const scale=cellSize/27;
      const lift=Math.min(dy-4*px,-13*px-10*scale);
      const dir=dx<0?1:-1;
      const pivot=add(burst,'div','farm-pivot');
      Object.assign(pivot.style,{left:dx+'px',top:lift+'px',fontSize:scale+'px',scale:(-dir)+' 1'});
      const can=add(pivot,'canvas','farm-can');
      paintCan(can);
      can.animate([{rotate:'14deg'},{rotate:'-32deg',offset:.25},{rotate:'-30deg',offset:.78},{rotate:'0deg'}],830);
      sx+=dir*19*scale;
      sy=lift+10*scale;
    }
    const pair=(x,y)=>x+'px '+y+'px';
    for(let i=0;i<12;i++){
      const dot=add(burst,'i','');
      const tx=((i%6)*8-20)*px;
      const ty=(kind==='seeds'?-26:-9)*px;
      const arc=water?3:scatter?13:19;
      dot.style.background=water?'#b2fbff':i%2?'#ffbe3e':'#ffffa1';
      dot.animate([
        {translate:water||scatter?pair(sx,sy):pair(tx,ty),opacity:0},
        {translate:pair((sx+tx)/2,(sy+ty)/2-arc*px),opacity:1,offset:.45},
        {translate:water||scatter?pair(tx,ty):pair(sx,sy),opacity:0}
      ],{duration:water?330:450,delay:i*30+(water?160:0),fill:'both'});
    }
    burst.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],900).onfinish=()=>burst.remove();
  }
  return {render,effect,remove:()=>yard.remove()};
}
