import { brush } from './cabin-plains.js';

const floors=[
  {name:'赤铜廊',veins:['stone','copper','copper']},
  {name:'萤光潭',veins:['copper','stone','crystal']},
  {name:'星晶窟',veins:['crystal','copper','crystal']},
];
const ores={
  stone:{name:'石料',hardness:1,yield:2},
  copper:{name:'铜矿',hardness:2,yield:1},
  crystal:{name:'水晶',hardness:3,yield:1},
};
const sites=[.35,.51,.67],lift=.105,ladder=.213,stairs=.835;
const slots=sites.length*floors.length;
const int=(n,max)=>Number.isSafeInteger(n) && n>=0 && n<=max;
const material=(s,i)=>floors[Math.floor(i/sites.length)].veins[(i+s.runs)%sites.length];
const mined=(s,i)=>s.hits[i]===ores[material(s,i)].hardness;
const complete=s=>s.hits.every((_,i)=>mined(s,i));
const at=(s,n)=>s.depth*sites.length+n;
const veinId=(s,n)=>'vein-'+s.runs+'-'+at(s,n);
const stairsId=(s,dir)=>dir+'-'+s.depth;
export const mineName=s=>floors[s.depth].name;

// Stable seam numbers are shared by the miners and the patched stretch of
// track. Never trust a coordinate or a requested number of hits from a save.
export function seamAt(s,index) {
  if(!int(index,slots-1))return null;
  const ore=ores[material(s,index)];
  return {x:sites[index%sites.length],level:Math.floor(index/sites.length),
    remaining:ore.hardness-s.hits[index]};
}

export function newMine() {
  return {depth:0,hits:Array(slots).fill(0),runs:0};
}

// The save contains only strike counts. Positions, costs, unlocks and rewards
// are derived here rather than read from the browser or trusted in the save.
export function readMine(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw) ||
      !int(raw.runs,999999) || !int(raw.depth,floors.length-1) ||
      !Array.isArray(raw.hits) || raw.hits.length!==slots) return null;
  const s={depth:raw.depth,hits:[],runs:raw.runs};
  let unlocked=true;
  for(let depth=0;depth<floors.length;depth++){
    if(!unlocked && s.depth>=depth)return null;
    const start=depth*sites.length;
    for(let i=start;i<start+sites.length;i++){
      const n=raw.hits[i];
      if(!int(n,ores[material(s,i)].hardness) || (!unlocked && n)) return null;
      s.hits.push(n);
    }
    unlocked=sites.every((_,j)=>mined(s,start+j));
  }
  return s;
}

export function mineTargets(s) {
  const out=[{id:'exit',name:'回地面',x:lift,kind:'exit'}];
  if(s.depth>0) out.push({id:stairsId(s,'up'),name:'上一层',x:ladder,kind:'up'});
  let blocked=false;
  for(const [n,x] of sites.entries()){
    const i=at(s,n);
    if(mined(s,i)) continue;
    blocked=true;
    out.push({id:veinId(s,n),name:ores[material(s,i)].name,x,kind:'dig',index:i});
  }
  if(!blocked && s.depth<floors.length-1) out.push({id:stairsId(s,'down'),name:'下一层',x:stairs,kind:'down'});
  return out;
}

const fits=(room,id)=>int(room?.[id],99) && room[id]>=ores[id].yield;

// Reconsider capacity just before each strike. The other seat may have
// finished the same seam or filled this pack while the miner was walking.
export function workMine(s,id,{pick=false,room}={}) {
  const target=mineTargets(s).find(t=>t.id===id);
  if(!target) return {ok:false,message:'这里已经挖完啦。'};
  if(target.kind==='exit'){
    if(complete(s)){
      s.runs=(s.runs+1)%1000000;
      s.depth=0;
      s.hits.fill(0);
      return {ok:true,exit:true,message:'满载而归！下次换条矿脉。'};
    }
    return {ok:true,exit:true,message:'坐升降机回去吧！'};
  }
  if(target.kind!=='dig'){
    s.depth+=target.kind==='down'?1:-1;
    return {ok:true,message:'到'+mineName(s)+'了！',effort:4};
  }
  const i=at(s,sites.indexOf(target.x)),item=material(s,i),ore=ores[item];
  if(!fits(room,item)) return {ok:false,message:ore.name+'装不下啦，换伙伴试试。'};
  const effort=pick===true ? 8 : 13;
  s.hits[i]=Math.min(ore.hardness,s.hits[i]+(pick===true?2:1));
  if(!mined(s,i)) return {ok:true,message:'还差'+(ore.hardness-s.hits[i])+'下！',effort};
  const news=complete(s)?'，满载而归！':sites.every((_,n)=>mined(s,at(s,n)))?'，矿道开了！':'';
  return {ok:true,message:ore.name+' +'+ore.yield+news,reward:{[item]:ore.yield},effort};
}

export function nextMine(s,{room}={}) {
  const points=mineTargets(s);
  // Don't spend a turn walking to an ore that cannot fit in the pack.
  const dig=points.find(t=>t.kind==='dig' && fits(room,material(s,at(s,sites.indexOf(t.x)))));
  return dig?.id ?? points.find(t=>t.kind==='down')?.id ?? 'exit';
}

// Layered pixel art. The backdrop is stable for the whole floor. Each
// breakable outcrop has a small separate surface for cracks and fragments.
const palettes={
  stone:['#191831','#354061','#617599','#9fbdcd','#e2f2f1'],
  copper:['#391a32','#a34535','#f8883f','#ffd165','#fff3b1'],
  crystal:['#241b5a','#4953bf','#2bb4f6','#65fbff','#f2ffff'],
  violet:['#292060','#692db7','#a365fb','#f8a9ff','#fff3ff'],
};
const themes=[
  ['#160f26','#5d2c42','#ff9750','#74333a','#3c2339','#271831','#161426','#ffc370'],
  ['#0d1931','#155074','#46e7de','#1d6785','#173854','#172743','#100f28','#74fff0'],
  ['#160c31','#422886','#ff9be6','#644599','#3c2767','#281c45','#171332','#f9b6ff'],
];
function pixels(canvas,w,h,seed){
  const g=brush(canvas,w,h,seed);
  const {c,r}=g;
  function line(x,y,ex,ey,color,size=1){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(ex-x),Math.abs(ey-y))));
    for(let i=0;i<=n;i++)r(x+(ex-x)*i/n,y+(ey-y)*i/n,size,size,color);
  }
  function glow(x,y,rad,color) {
    const halo=c.createRadialGradient(x,y,0,x,y,rad);
    halo.addColorStop(0,color);
    halo.addColorStop(1,color.slice(0,7)+'00');
    r(x-rad,y-rad,rad*2,rad*2,halo);
  }
  // Triangular faces with no anti-aliased seams when the canvas scales.
  function face(a,b,d,color){
    const [p,q,s]=[a,b,d].sort((u,v)=>u[1]-v[1]);
    const across=(u,v,y)=>u[0]+(v[0]-u[0])*(y-u[1])/(v[1]-u[1]||1);
    for(let y=Math.ceil(p[1]);y<=s[1];y++){
      const left=Math.round(across(p,s,y));
      const right=Math.round(y<q[1]?across(p,q,y):across(q,s,y));
      r(Math.min(left,right),y,Math.abs(left-right)+1,1,color);
    }
  }
  return {...g,line,glow,face};
}

function crystal(g,x,y,len,tilt,palette) {
  const {face,line}=g,[base,shadow,tone,lit,shine]=palette;
  const w=Math.max(2,Math.round(len*.19));
  const tip=[x+tilt,y-len],a=[x+tilt*.72-w,y-len*.72],b=[a[0]+w*2,a[1]];
  const seam=[a[0]+w*.8,a[1]+w*.62],l=[x-w,y],m=[x-w*.25,y],r=[x+w,y];
  face(a,b,tip,tone);face(a,seam,tip,shine);face(b,seam,tip,lit);
  face(a,b,m,base);face(m,r,b,shadow);face(m,l,a,tone);
  face(a,seam,m,lit);face(b,seam,m,tone);face(a,b,seam,lit);
  line(...tip,...a,shine);line(...a,...l,lit);line(...b,...r,base);
  line(...seam,...m,shine);
}
function lantern(g,x,y) {
  const {disc,glow,r}=g;
  glow(x,y,29,'#ff943066');
  disc(x,y,8,9,'#ff94301c');
  r(x-4,y-5,9,11,'#34172a');r(x-3,y-4,7,9,'#f98030');
  r(x-2,y-3,5,6,'#ffdc59');r(x-1,y-2,3,4,'#fffadb');
  r(x-5,y-6,11,2,'#824633');r(x-3,y-7,7,1,'#e19b5a');
  r(x-5,y+4,11,2,'#854932');r(x-3,y+5,7,1,'#fbb250');
  glow(x,y,18,'#ffb43066');
}

function horizon(g,w,y,level) {
  const {r,grad,rand,pick,line,disc,glow}=g;
  const [sky,mid,bright,distant,far,near,,accent]=themes[level];
  const lake=Math.round(y*.71),center=Math.round(w*.515);
  grad(0,lake+1,sky,mid,bright);
  glow(center,lake-12,y*.5,accent+'80');
  for(let i=0;i<50;i++){
    const x=rand(w),top=rand(lake*.3);
    line(x,top,x-y*.18,lake,bright+'0a',rand(5)+1);
  }
  for(const [hue,wallHeight,frequency] of [[distant,.34,17],[far,.23,28]]){
    for(let x=-24;x<w;){
      const side=Math.abs(x/w-.52);
      const span=rand(frequency)+6;
      const rise=Math.round((.12+side*1.75+rand(56)/100)*wallHeight*y);
      for(let d=0;d<span;d+=2){
        const h=Math.min(rise,Math.round(rise*(1.25-Math.abs(d/span-.35))))+rand(3);
        r(x+d,lake-h,2,h+1,hue);r(x+d,lake-h,2,1,bright+'4a');
        if(d<span*.3)r(x+d,lake-h+2,2,h*.62,sky+'25');
      }
      x+=span;
    }
  }
  grad(lake,y-lake,mid,sky);
  for(let j=0;j<y-lake;j++){
    const half=.135*w*(1-j/(y-lake)*.8);
    r(center-half,lake+j,half*2,1,accent+'36');
    for(let i=0;i<16;i++){
      const x=rand(w);
      r(x,lake+j,rand(13)+1,1,Math.abs(x-center)<half?pick([bright+'bb',accent+'88',sky+'68']):pick([mid,bright+'44',near+'55']));
    }
  }
  if(level<2) {
    // Molten copper on the first ledge, a cold waterfall in the lower grotto.
    const water=level===1;
    for(const [frac,radius,h] of (water?[[.39,7,.75],[.51,15,.78],[.58,3,.77]]:[[.38,3,.34],[.49,2,.26],[.65,5,.45]])){
      const x=w*frac,top=Math.round(lake-y*h);
      if(!water){
        const rim=radius*3+4;
        r(x-rim,top,rim*2,lake-top,distant);r(x-rim,top,rim,lake-top,far);
        r(x-rim-3,top,2*rim+6,4,far);
        for(let i=-rim;i<rim;i+=3)r(x+i,top-rand(4),3,4,far);
        disc(x,top+1,radius+3,2,'#ffb344');
      }
      for(let i=-radius;i<=radius;i++){
        const lip=water?top+rand(8):top+1;
        r(x+i,lip,1,lake-lip,water?pick(['#47c3d5','#75f1e9','#2890ae']):pick(['#f55a2a','#ff8534','#ffc045']));
        for(let k=0;k<8;k++)r(x+i,lip+rand(lake-lip),1,rand(10)+2,water?'#cbfff955':'#fff386ac');
      }
      for(let i=0;i<16;i++)disc(x-radius+rand(2*radius),lake+rand(4),rand(7)+2,rand(4)+1,water?'#befff9aa':'#ffc34e99');
      glow(x,lake-6,radius*3+6,water?'#92ffff77':'#ff803386');
    }
  } else {
    for(const [dx,angle,ratio,kind] of [[-36,-15,.32,'violet'],[32,27,.37,'crystal'],[4,-5,.45,'violet'],
      [-17,-20,.24,'crystal'],[19,13,.33,'violet'],[1,2,.21,'crystal']]){
      glow(center+dx,lake-y*ratio,27,'#ffc9ff66');
      crystal(g,center+dx,lake,y*ratio,angle,palettes[kind]);
    }
    disc(center,lake,69,5,far);disc(center,lake+2,52,3,near);
    glow(center,lake-y*.3,y*.42,'#ffbff627');
  }
  for(let i=0;i<78;i++){
    const x=rand(w),top=rand(lake);
    r(x,top,1,1,accent);
    if(i%13===0){r(x-2,top,5,1,accent+'bb');r(x,top-2,1,5,accent+'bb');}
  }
}

function trestle(g,w,y,level){
  const {r,line,rand}=g;
  const [, , , ,far,near,dark,accent]=themes[level];
  const base=Math.round(y*(level===2 ? .665 : .535)),span=Math.round(w*.18);
  const path=x=>Math.round(base+Math.cos(x/w*5.9-3)*y*.025);
  for(let x=0;x<w;x+=span) {
    const top=path(x);
    r(x-4,top-20,8,y-top+20,near);r(x-2,top-20,2,y-top+20,far);
    r(x-6,top-21,12,3,near);r(x-6,top-21,12,1,accent+'a6');
    line(x+2,top+28,x+26,path(x+26),near,3);
    line(x-26,path(x-26),x-1,top+28,near,3);
    for(let i=0;i<span;i++){
      const yy=path(x+i),sag=Math.sin(i/span*Math.PI)*12;
      r(x+i,yy-18+sag,1,1,near);
      if(!(i%7))r(x+i,yy-18+sag,1,18-sag,near);
      r(x+i,yy,1,6,near);
      r(x+i,yy,1,1,accent+'a8');
      if(!(i%5))r(x+i,yy+3,2,4+rand(2),dark);
    }
  }
}
function paintCart(canvas){
  const {r,disc,rand}=pixels(canvas,32,22);
  for(const x of [9,23]){disc(x,18,3,3,'#1f152b');disc(x,18,1,1,'#ffbf6a');}
  for(let j=0;j<11;j++)r(6-Math.floor(j/3),16-j,21+Math.floor(j/3)*2,1,'#312137');
  for(let i=4;i<=24;i+=3)r(i,4-rand(3),4,4,'#603148');
  r(2,5,29,2,'#1f152b');r(2,5,29,1,'#ffbf6a');
  r(7,9,17,2,'#753b3e');r(1,8,3,3,'#ffb557');r(2,8,1,2,'#fff3c1');
}

// Timber framing follows the rock faces. The central opening stays clear
// for the falls, suspension track and the two real characters below it.
function framing(g,w,y,level) {
  const {r,line,rand,disc,glow}=g;
  const [sky,,,,far,near,dark,accent]=themes[level];
  for(const sign of [-1,1]){
    for(let i=0;i<Math.ceil(w*.34);i+=3){
      const x=sign<0?i:w-i-3;
      const height=Math.round(y*(.11+.77*Math.max(0,1-i/(w*.34))**2+.015*Math.sin(i/4)))+rand(6);
      r(x,y-height,3,height,near);
      r(x,y-height,3,2,far);
      if(rand(5)===0){r(x,y-height-2,2,3,accent);glow(x,y-height,9,accent+'44');}
    }
    for(let i=0;i<Math.ceil(w*.23);i+=4){
      const x=sign<0?i:w-i-4;
      const height=Math.round(y*(.12+.76*Math.max(0,1-i/(w*.23))**3))+rand(7);
      r(x,y-height,4,height,dark);
      r(x,y-height,4,2,near);
      if(rand(4))r(x,y-height+rand(8)+4,3,rand(18)+3,near);
    }
  }
  for(const [tint,cap,roughness] of [[far,.2,12],[near,.15,9],[dark,.1,5]]){
    const edge=x=>Math.round(y*(cap+Math.abs(x/w-.51)**2*.96)+Math.sin(x*.12)*3);
    for(let x=0;x<w;x+=2)r(x,0,2,edge(x)+rand(roughness),tint);
    for(let i=0;i<w/18;i++){
      const x=rand(w),base=edge(x),length=rand(y*.17)+8;
      for(let j=0;j<length;j+=2){
        const wide=Math.round((length-j)*.16);
        r(x-wide,base+j-5,wide*2+1,3,tint);r(x+wide,base+j-4,1,2,accent+'2b');
      }
    }
  }
  for(const x of [.155,.295,.706,.875]) {
    const post=Math.round(w*x),reach=Math.round(Math.min(y*.16,w*.076));
    const cross=Math.round(y*(x<.2||x>.8 ? .405 : .245));
    const end=x<.5?post+reach:post-reach;
    line(post,cross+reach,end,cross,'#251623',6);
    line(post+1,cross+reach,end+1,cross,'#824737',3);
    r(post-5,cross-4,11,y-cross+4,'#281627');r(post-3,cross-4,7,y-cross+4,'#764033');
    r(post-2,cross+1,2,y-cross-1,'#af6737');
    for(let h=cross+3;h<y;h+=7)r(post+rand(6)-3,h,1,rand(5)+1,'#401e28');
    for(const dy of [cross+8,y-12]){
      r(post-6,dy,13,6,'#292733');r(post-6,dy,13,2,'#726064');r(post-1,dy+2,2,2,'#d7a467');
    }
    const left=x<.5?0:post-reach;
    const span=x<.5?post+reach:w-left;
    r(left,cross-5,span,10,'#281627');r(left,cross-4,span,6,'#754036');r(left,cross,span,2,'#b5733e');
    for(let k=0;k<span;k+=12)r(left+k,cross-3,rand(7)+3,1,'#b5683e');
    const lx=post+(x<.5?1:-1)*Math.round(reach*(x===.155 && level ? .16 : .7));
    const ly=cross+Math.round(y*.18);
    r(lx,cross+3,1,ly-cross-3,sky);
    for(let h=cross+5;h<ly-7;h+=5) r(lx-1,h,3,2,'#8d5a3f');
    lantern(g,lx,ly);
  }
  // Tinted crystals, phosphorescent mushrooms or tiny copper flecks.
  for(let i=0;i<30;i++){
    const x=rand(w),v=y-rand(y*.07)-2;
    if(level===1){
      const radius=rand(5)+2;
      r(x,v-radius,2,radius+3,'#4ca5a2');
      disc(x+1,v-radius,radius,Math.ceil(radius*.6),'#20acd1');
      r(x+1-radius,v-radius,radius*2+1,2,'#a0fff2');
      glow(x,v-radius,12,'#19ffef44');
    }else if(level===2){
      crystal(g,x,v+5,5+rand(9),rand(11)-5,[dark,near,far,'#7751b4','#9662bd']);
    }else{
      r(x,v,5,2,'#732f37');r(x+1,v-1,2,2,'#cb5a3b');r(x+2,v-1,2,1,'#ffa954');
    }
  }
}

function finishFloor(g,w,h,y,level){
  const {r,rand,pick,grad}=g;
  const [,,,,far,near,dark,accent]=themes[level];
  for(let i=0;i<w;i+=4){
    const band=rand(5)+5;
    r(i,y-band,4,band,dark);r(i,y-band,4,2,near);
  }
  grad(y,h-y,far,near,dark);
  for(let j=y+8;j<h;j+=11){
    for(let i=-rand(12);i<w;){
      const span=rand(15)+8;
      r(i,j,span,1,dark+'80');r(i,j,1,11,dark+'80');
      r(i+2,j+1,rand(span-2)+1,1,accent+'23');
      r(i+2,j+4,rand(span-4)+2,2,dark+'44');
      if(rand(7)===2)for(let k=0;k<5;k++)
        r(i+2+rand(span-4),j+1+rand(8),rand(3)+1,2,pick([accent+'80',near+'cc',dark+'cc']));
      i+=span;
    }
  }
  r(0,y-1,w,8,'#171321');
  for(let x=0;x<w;x+=13){
    r(x,y,8,8,'#783f31');r(x+1,y+4,6,2,'#ae7046');r(x+3,y+3,2,2,'#272434');
  }
  r(0,y-1,w,4,'#4f4856');r(0,y,w,1,'#ffda99');
  r(0,y+6,w,3,'#292432');r(0,y+6,w,1,'#92847e');
}

function paintCavern(canvas,w,h,y,level){
  const g=pixels(canvas,w,h,52+level);
  horizon(g,w,y,level);
  trestle(g,w,y,level);
  framing(g,w,y,level);
  finishFloor(g,w,h,y,level);
  const x=Math.round(w*lift);
  for(const dx of [-12,12]){
    g.r(x+dx,0,3,y-51,'#271727');
    for(let j=0;j<y-54;j+=4)g.r(x+dx,j,1,3,'#b47848');
  }
  if(level){
    const u=Math.round(w*ladder);
    for(const dx of [-6,6])g.r(u+dx,0,2,y-43,'#b47746');
    for(let i=y-46;i>0;i-=7){
      g.r(u-8,i,18,3,'#5b2e2f');g.r(u-8,i,18,1,'#de8f4c');
    }
  }
}

function paintLift(canvas,level) {
  const g=pixels(canvas,46,66),{r,line,disc}=g;
  r(3,10,40,56,'#231323');r(6,14,34,47,'#4d2632');
  for(let i=0;i<8;i++){
    r(8+4*i,17,3,43,'#6e3935');r(8+4*i,17,2,43,'#894632');
  }
  for(const i of [4,37]){
    r(i,9,5,56,'#2d2532');r(i,10,4,54,'#745c57');r(i+1,10,1,54,'#c9a07b');
    disc(i+2,9,5,5,'#241e2c');disc(i+2,9,3,3,'#af8060');disc(i+2,9,1,1,'#36273c');
  }
  r(12,13,22,8,'#391b25');
  for(let i=0;i<=level;i++)r(22-(level*3)+i*6,14,2,5,'#ffe695');
  for(const j of [10,60]){
    r(0,j,46,5,'#312330');r(1,j+1,44,2,'#9e7250');
    for(let i=2;i<44;i+=7)r(i,j+2,2,2,'#e5b670');
  }
  for(let x=9;x<35;x+=8){
    line(x,41,x+7,57,'#362832',2);line(x,57,x+7,41,'#96765c',2);
  }
  r(2,39,42,3,'#302133');r(3,39,40,1,'#c89d78');
  lantern(g,23,30);
}
function paintLadder(canvas) {
  const {r}=pixels(canvas,22,58);
  for(const x of [4,16]){
    r(x,0,3,58,'#432334');r(x,0,2,56,'#e8a660');
  }
  for(let i=5;i<58;i+=7){
    r(2,i,19,4,'#562e2a');r(2,i,19,2,'#af5f33');r(3,i,17,1,'#ffcc70');
  }
}
function paintGate(canvas,bolts,level){
  const g=pixels(canvas,56,60),{r,line,disc,glow,grad}=g;
  const end=level===floors.length-1;
  const hue=themes[level][7];
  if(end){
    // A trio of lamps replaces the stair at the end of the line.
    r(7,48,42,11,'#171523');r(9,48,38,3,'#686087');r(6,40,44,9,'#403762');
    r(5,40,46,2,'#8577ab');
    for(let i=0;i<3;i++){
      const x=13+i*15;
      const active=i<3-bolts;
      disc(x,34,6,6,active?'#825de9':'#402d73');
      disc(x,34,4,4,active?'#76fffe':'#59409a');
      if(active){glow(x,33,13,'#9df4ffa6');r(x-2,32,2,3,'#fffef0');}
    }
    if(!bolts){glow(28,20,24,'#b18bff99');crystal(g,28,28,25,-2,palettes.crystal);}
    return;
  }
  grad(12,46,'#211229','#522635','#f39450');
  for(let i=0;i<6;i++){
    r(13+i*2,55-i*4,31-i*2,5,'#4c3946');r(13+i*2,55-i*4,31-i*2,2,'#efa45f');
  }
  for(const x of [1,43]){
    r(x,9,12,51,'#2b1a2a');
    for(let j=0;j<4;j++){
      r(x+1,10+j*12,10,11,'#766172');r(x+1,10+j*12,10,2,'#af9490');r(x+1,16+j*12,4,5,'#4b4054');
    }
  }
  r(0,5,56,10,'#311728');r(2,6,52,6,'#8a5336');r(2,6,52,1,'#db965a');
  if(bolts){
    for(let i=0;i<bolts;i++){
      const y=44-10*i;
      line(10,y,44,y-6,'#2c1920',7);line(11,y+1,44,y-5,'#a35432',5);line(11,y+1,44,y-5,'#ffc375');
      r(14,y+1,2,2,'#3e2930');r(42,y-4,2,2,'#3e2930');
    }
    r(20,4,16,12,'#3e2930');r(23,4,10,10,'#bd8b72');r(25,6,6,6,'#221626');
    r(21,9,14,8,'#e7923c');r(21,9,14,2,'#ffe393');r(27,12,2,4,'#49242a');
  }else{
    glow(28,29,24,hue+'66');lantern(g,28,18);
  }
}
function paintRock(canvas,item,damage,index){
  const g=pixels(canvas,58,50,719+index),{r,rand,pick,line,glow,disc}=g;
  const shades=palettes[item],stone=palettes.stone;
  const spent=damage>=ores[item].hardness;
  disc(29,48,27,2,'#120f2077');
  if(!spent){
    glow(29,26,26,shades[3]+'77');
    for(const [x,y,width,ht] of [[14,46,11,14],[36,47,16,21],[25,45,14,29]]){
      for(let j=0;j<=ht;j++){
        const edge=Math.ceil(width*(j<ht*.74 ? 1 : 1-(j/ht-.74)*2));
        r(x-edge,y-j,2*edge+1,1,stone[0]);
        r(x-edge+2,y-j,2*edge-3,1,stone[1]);
        r(x-edge+2,y-j,edge+Math.floor(j*.17),1,stone[2]);
        if(j>ht*.7)r(x-edge+2,y-j,2*edge-3,1,stone[3]);
      }
      r(x-width+4,y-ht,Math.round(width*1.1),1,stone[4]);
    }
    for(let i=0;i<22;i++)r(rand(29)+13,rand(14)+28,rand(4)+1,2,pick(stone.slice(0,3)));
    if(item==='crystal'){
      for(const v of [[19,32,17,-9],[33,29,26,3],[40,37,16,8],[29,38,14,-3]])crystal(g,...v,shades);
      glow(27,26,22,'#5defff44');
    } else if(item==='copper'){
      const ore=index%2?[[14,36,4],[21,22,4],[27,31,6],[35,19,3],[38,39,4],[45,31,3]]:
        [[15,34,5],[26,21,3],[26,40,4],[39,28,6],[31,32,3],[44,39,3]];
      for(const [x,y,k] of ore){
        disc(x,y,k+1,k+1,shades[0]);disc(x,y,k,k,shades[1]);disc(x-1,y-1,k-1,k-1,shades[2]);
        r(x-k,y-1,2*k-1,2,shades[3]);r(x-1,y-2,2,2,shades[4]);
      }
      glow(28,31,14,'#ff853446');
    }
    if(damage){
      const fracture=(...p)=>line(...p,'#1b132e',2);
      fracture(26,16,30,23);fracture(30,23,21,32);fracture(21,32,27,41);
      fracture(27,26,38,29);
      if(damage>1){fracture(38,29,46,23);fracture(36,29,34,41);fracture(23,34,13,36);}
    }
  }
  for(let i=0;i<(spent?16:7);i++){
    const x=rand(49)+3,y=rand(4)+45;
    r(x,y,5,2,stone[0]);r(x+1,y-1,3,2,stone[2]);r(x+1,y-2,2,1,stone[3]);
  }
}

export function createMineView({parent,command}){
  const doc=parent.ownerDocument;
  function add(to,tag,cls) {
    const n=doc.createElement(tag);
    n.className=cls;
    to.append(n);
    return n;
  }
  const root=add(parent,'div','mine-room');
  root.setAttribute('role','group');
  const backdrop=add(root,'canvas','mine-cavern');
  backdrop.setAttribute('aria-hidden','true');
  const track=add(root,'div','mine-track');
  track.setAttribute('aria-hidden','true');
  paintCart(add(track,'canvas',''));
  const dust=add(root,'div','mine-dust');
  for(let j=0;j<22;j++){
    const blink=add(dust,'i','');
    blink.style.left=(23+(j*47)%54)+'%';
    blink.style.bottom=(23+(j*37)%40)+'%';
    blink.style.animationDelay=-(j*.47)+'s';
    blink.style.animationDuration=(3+j%4)+'s';
  }
  function marker(x,w,h,cls) {
    const button=add(root,'button','mine-site '+cls);
    button.type='button';
    button.style.left=x*100+'%';
    button.style.width='calc(var(--mine-pixel) * '+w+')';
    button.style.height='calc(var(--mine-pixel) * '+h+')';
    const canvas=add(button,'canvas','');
    canvas.setAttribute('aria-hidden','true');
    const label=add(button,'span','mine-label');
    button.addEventListener('click',e=>{
      e.stopPropagation();
      if(button.dataset.mine)command(button.dataset.mine);
    });
    return {canvas,button,label};
  }
  const elevator=marker(lift,46,66,'mine-lift');
  const rope=marker(ladder,22,58,'mine-rope');
  const gate=marker(stairs,56,60,'mine-gate');
  const patches=sites.map(x=>marker(x,58,50,'mine-rock'));
  paintLadder(rope.canvas);
  let layer='',size='',last='',scale=1;

  function clearStrikes() {
    for(const shard of root.querySelectorAll('.mine-chip'))shard.remove();
    for(const {canvas} of patches)for(const motion of canvas.getAnimations())motion.cancel();
  }

  function update(marker,target,caption){
    const {button,label}=marker;
    button.disabled=!target;
    if(target) {
      button.dataset.mine=target.id;
      button.removeAttribute('aria-hidden');
      label.textContent=caption||target.name;
      button.setAttribute('aria-label',label.textContent);
      button.dataset.kind=target.kind;
    } else {
      delete button.dataset.mine;
      delete button.dataset.kind;
      button.removeAttribute('aria-label');
      button.setAttribute('aria-hidden','true');
      label.textContent='';
    }
  }
  function render(s,{width,height,floor}) {
    // Minimized windows can report a nearly empty viewport. Keep the last
    // bitmap until restore instead of allocating an extreme aspect ratio.
    if(!(width>=64 && height-floor>=32 && floor>=0))return;
    const bounds=[width,height,floor,s.depth].join('/');
    if(size!==bounds){
      size=bounds;
      scale=Math.max(.65,Math.min(6,width/480,height/258));
      const w=Math.round(width/scale),h=Math.round(height/scale);
      paintCavern(backdrop,w,h,Math.round(h*(1-floor/height)),s.depth);
      root.style.setProperty('--mine-pixel',scale+'px');
      root.style.setProperty('--mine-floor',floor+'px');
      root.style.setProperty('--mine-ground',(height-floor)+'px');
      root.style.setProperty('--mine-run',(width*.41)+'px');
    }
    const progress=s.depth+'/'+s.runs+'/'+s.hits.join('');
    if(last===progress)return;
    last=progress;
    const points=mineTargets(s);
    const target=kind=>points.find(t=>t.kind===kind);
    const bolts=points.filter(t=>t.kind==='dig').length;
    const here=s.depth+'/'+s.runs;
    if(layer!==here){
      if(layer)clearStrikes();
      layer=here;
      root.dataset.depth=s.depth;
      root.setAttribute('aria-label',mineName(s));
      root.style.setProperty('--mine-accent',themes[s.depth][7]);
      paintLift(elevator.canvas,s.depth);
      rope.button.hidden=s.depth===0;
      update(rope,target('up'));
      for(const p of patches)p.key='';
      gate.key='';
    }
    update(elevator,target('exit'));
    elevator.button.classList.toggle('mine-cleared',complete(s));
    if(gate.key!==bolts){
      gate.key=bolts;
      paintGate(gate.canvas,bolts,s.depth);
      update(gate,target('down'));
    }
    patches.forEach((p,n)=>{
      const i=at(s,n),damage=s.hits[i],item=material(s,i);
      if(p.key===damage)return;
      p.key=damage;
      p.id=veinId(s,n);
      const point=points.find(t=>t.id===p.id);
      const num=ores[item].hardness;
      paintRock(p.canvas,item,damage,i);
      p.button.classList.toggle('mine-chipped',!!damage && !!point);
      p.button.dataset.ore=item;
      p.button.style.setProperty('--glint',palettes[item][3]);
      update(p,point,damage?ores[item].name+' '+damage+'/'+num:'');
    });
  }
  function effect(id) {
    const win=doc.defaultView;
    if(win.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const n=patches.findIndex(p=>p.id===id);
    if(n<0)return;
    const {button}=patches[n],colors=palettes[button.dataset.ore];
    button.firstElementChild.animate([{rotate:'0deg'},{rotate:'-6deg'},{rotate:'3deg'},{rotate:'0deg'}],
      {duration:225,easing:'ease-out'});
    for(let i=0;i<10;i++){
      const shard=add(root,'i','mine-chip');
      const dx=(i%2?1:-1)*(9+3*i)*scale,dy=(12+(i*17)%19)*scale;
      shard.style.left=button.style.left;
      shard.style.background=colors[1+i%4];
      const burst=shard.animate([
        {translate:'0 0'},
        {translate:dx*.52+'px '+(-dy)+'px',rotate:'80deg',offset:.41},
        {translate:dx+'px '+15*scale+'px',rotate:'143deg',opacity:0},
      ],{duration:385+i*16,easing:'ease-out'});
      burst.onfinish=burst.oncancel=()=>shard.remove();
    }
  }
  return {render,effect,remove(){clearStrikes();root.remove();}};
}
