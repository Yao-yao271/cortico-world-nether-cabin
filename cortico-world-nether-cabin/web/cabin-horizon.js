import { brush } from './cabin-plains.js';

export const MINE_X=2.73;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

// Keep both the western harvest route and the farm beds still. Each boundary
// has a short ease-in, a constant-speed pan and a matching ease-out. The host
// smooths the result over time so jumps between companions can use it too.
export function cameraTarget(x,width) {
  if (!Number.isFinite(x) || !Number.isFinite(width) || width<=0) return 0;
  const position=x/width;
  const pan=(edge,radius)=>{
    // Return exact anchors even if normalizing the coordinate would round
    // the start of a pan up by a fraction of a pixel.
    if(x<=width*(edge-radius))return 0;
    if(x>=width*(edge+radius))return 1;
    const t=.5+(position-edge)/(2*radius);
    return t<.2 ? t*t/.32 : t>.8 ? 1-(1-t)*(1-t)/.32 : (t-.1)/.8;
  };
  return width*(pan(1,.155)+pan(2,.21));
}

// The coordinate system for the art is around 480 pixels per screen. Large
// canvas textures are painted once. Only the small independent parts move.
function sky({w,y,span,night,cloudy,snow,r,disc,grad,rand,sprite}) {
  const sun=Math.round(.732*w),base=Math.round(.294*y);
  const shades=night ? ['#091340','#1f326c','#665482','#ef9d97'] :
    snow ? ['#6f98bf','#a2c8df','#eeeff2','#ffe6c8'] :
    cloudy ? ['#4b7095','#80a9c5','#bdd2db','#fee9d2'] :
    ['#3b87d5','#60baeb','#a5e9f3','#fff2be'];
  grad(0,y*.77,...shades);
  if (!cloudy && night) {
    for(let i=0;i<span/4;i++) {
      const x=rand(span),b=rand(y*.52);
      r(x,b,1,1,i%3?'#adb9f2':'#fff3c0');
      if (i%17===0) {r(x-1,b,3,1,'#ffefbf');r(x,b-1,1,3,'#f7fac7');}
    }
    disc(sun,base,29,29,'#c1dfff0a');
    disc(sun,base,21,21,'#c1dfff19');
    disc(sun,base,14,14,'#fff2bd');
    disc(sun+5,base-4,12,12,'#263b72');
    const star=sprite(sun+15,base+9,5,5,'glint');
    star.r(2,0,1,5,'#ffffc3');star.r(0,2,5,1,'#fdffd9');
  } else if(!cloudy) {
    for(const [radius,color] of [[48,'#fff3a918'],[36,'#fff4a429'],[28,'#fff3b748'],[20,'#fff6a59c'],[15,'#fffdd2']])
      disc(sun,base,radius,radius,color);
  }
  const cap=night?'#454d82':cloudy?'#d4e1e8':'#fffbe1';
  const low=night?'#333e74':cloudy?'#a2bfd2':'#c0e4ee';
  function cloud(x,cy,s) {
    const band=(a,b,u,v,color)=>r(x+a*s,cy+b*s,Math.ceil(u*s),Math.ceil(v*s),color);
    for(const [dx,dy,a,b] of [[-13,0,97,2],[-3,-3,70,4],[6,-6,42,5],[12,-11,28,7],[16,-15,18,7],
      [23,-18,9,4],[32,-13,11,6],[40,-9,9,8],[49,-6,12,5],[60,-4,12,4],[68,-2,8,3],[7,1,60,3]])
      band(dx,dy,a,b,cap);
    for(const [dx,dy,a,b] of [[4,1,73,2],[13,-1,22,2],[19,-3,7,2],[27,-4,5,3],
      [53,-3,6,4],[59,-1,6,3],[46,4,24,1],[83,-1,7,1]])band(dx,dy,a,b,low);
    if(!cloudy && !night) {
      band(22,-18,10,1,'#fff');band(15,-15,11,2,'#fff');
      band(34,-13,8,1,'#fff');band(-14,5,30,1,'#fffbe3');
    }
  }
  for(const [x,b,s] of [[-.08,.325,1.48],[.16,.207,.67],[.265,.398,1.22],[.51,.247,.64],[.73,.41,.87],[.94,.249,1.38]])
    cloud(x*w,b*y,s);
  if (cloudy) for(const x of [0,.34,.62,.86]) cloud(x*w,.13*y,1.4);
  for(let i=0;i<25;i++)r(rand(span),rand(y*.37)+y*.17,rand(26)+5,1,night?'#b8ccfa33':'#ffffdf55');
}

function mountains({span,w,y,edge,r,rand,night,snow}) {
  const horizon=Math.floor(edge-y*.048);
  for(let x=0;x<span;x+=2) {
    const top=horizon-y*(.184+.032*Math.cos(.053*x)+.047*Math.sin(.027*x))-rand(3);
    r(x,top,2,y-top,night?'#4c538b':'#aedadd');
  }
  // Each mountain has a ridgeline, sunlit facets and a broken snow line.
  const rock=night ? ['#343d76','#414e86','#526096','#485d94','#737eb1','#b4b7d8'] :
    ['#689cc0','#83b7cc','#89c3d1','#9cd3d7','#d7e8ed','#fff7d9'];
  for(const [u,m,a] of [[0,.205,.167],[.155,.17,.245],[.255,.114,.149],[.399,.18,.177],
    [.556,.205,.262],[.657,.121,.15],[.828,.227,.194],[.988,.192,.249],
    [1.126,.15,.179],[1.287,.222,.311],[1.461,.168,.258],[1.60,.182,.156]]) {
    const x=Math.round(w*u),radius=Math.ceil(m*w),height=a*y;
    for(let dx=-radius;dx<=radius;dx+=2) {
      const dist=Math.abs(dx/radius),sun=dx>0;
      const fold=2*Math.sin(dx*.19)+Math.sin(dx*.37)+rand(2);
      const top=Math.floor(horizon-height*(1-dist)+fold),depth=horizon+7-top;
      if(depth<1)continue;
      r(x+dx,top,2,depth,rock[+sun]);
      const facet=clamp(.46*depth+Math.sin(dx*.19)*5,1,depth);
      r(x+dx,top,2,facet,rock[2+(+sun)]);
      if(dx<0 && dist<.43)r(x+dx,top+Math.abs(dx)*.67,2,Math.min(-dx*.6,6),rock[1]);
      if(a>.19 && dist<.50){
        const crust=clamp(height*((snow ? .41 : .27)-dist)+5*Math.sin(dx*.6)+rand(5),0,depth);
        r(x+dx,top,2,crust,rock[4+(+sun)]);
        if(dx>0 && crust>4 && dx%3)r(x+dx,top+crust,1,3,rock[4]);
      }
    }
  }
  for(let x=0;x<span;x+=2) {
    const slope=horizon-y*(.086+.046*Math.sin(.038*x)+.032*Math.sin(.012*x));
    r(x,slope,2,y-slope,night?'#2f4269':'#5395a5');
  }
}

function fir({r},x,base,t,shade,leaf) {
  const n=t>30?5:3;
  r(x-1,base-t,2,t,shade);
  for(let j=0;j<n;j++){
    const depth=Math.round(t*(.39+j*.045)),top=base-t+j*(t*.47/(n-1));
    for(let i=0;i<depth;i+=2){
      const a=Math.floor((i+j)*.38);
      r(x-a,top+i,a*2+1,2,shade);
      if(a>1)r(x+1,top+i,a-1,1,leaf);
      if(a>3 && i%4===0)r(x-a-1,top+i+1,2,2,leaf);
    }
  }
}

function blossom({r,disc,rand,pick},x,b,size) {
  const trunk=Math.ceil(size*.13),side=rand(2)?1:-1;
  disc(x,b,Math.ceil(size*.57),2,'#35547538');
  for(let i=0;i<size;i++){
    const u=x+side*Math.floor(2*Math.sin(i/5));
    r(u-trunk*.5,b-i,trunk,1,'#63324c');
    r(u,b-i,Math.ceil(trunk*.5),1,'#9c5547');
    if(i<size*.57)for(const dx of [-1,1])r(x+i*dx,b-size*.31-i*(.53+side*dx*.18),2,2,'#72334a');
  }
  // A broken edge on the crown, late blossoms and trailing racemes.
  for(const [a,d,e] of [[0,.9,.49],[-.51,.79,.285],[.44,.91,.35],[.1,1.25,.42],[-.35,1.16,.24]]) {
    const u=x+side*a*size,v=b-d*size,n=Math.max(4,Math.ceil(e*size));
    disc(u,v,n,Math.ceil(n*.66),'#ac5668');
    disc(u+1,v-2,n-1,Math.ceil(n*.55),'#e97985');
    for(let dx=-n;dx<=n;dx+=3) {
      const edge=Math.sqrt(n*n-dx*dx),top=v-2-edge*.55-rand(4);
      const depth=Math.ceil(edge*.69)+rand(4),at=u+dx;
      r(at,top,4,depth+2,pick(['#e57683','#e98693','#fa9087']));
      r(at,top,4,Math.ceil(depth*.75),pick(['#ffa19b','#ffac9f','#ffb09e']));
      r(at,top,4,2+rand(3),pick(['#ffd1ab','#ffd7bc','#ffe4c4']));
      if(!rand(3))r(at+1,top+depth+2,2,rand(5)+1,'#fb959d');
    }
    for(let i=0;i<n;i++)r(u-n*.76+rand(n*1.5),v-rand(n*.8),rand(3)+1,2,pick(['#fff2bb','#f28e8b','#ffd2b4']));
  }
}

// Warm white cottages, a flour mill and a millrace at different bends of
// the same river. The wheel and sails have their own tiny pivoted canvases.
function village(p,x,y,size) {
  const {r,night}=p;
  const h=Math.ceil(size*.52);
  r(x,y-h,size,h,'#af6b54');r(x+1,y-h,size-3,h-1,'#ffe6a9');
  r(x+2,y-Math.ceil(h*.6),3,Math.ceil(h*.6),'#834d4b');
  r(x+size-6,y-h+2,2,2,night?'#fff8b0':'#797586');
  for(let i=0;i<=h*.88;i++){
    r(x-2+i,y-h-i,size+3-2*i,1,'#b54841');
    r(x-1+i,y-h-i,size*.45-i,1,'#e57342');
  }
}

function flourMill(p,x,y) {
  const {r,sprite,night}=p;
  for(const [dx,n] of [[-39,12],[-23,15],[14,11],[28,14]])village(p,x+dx,y+1,n);
  r(x-7,y-24,15,25,'#815459');r(x-6,y-23,11,23,'#fff3c0');
  r(x-2,y-5,4,6,'#805348');r(x-4,y-13,3,4,night?'#ffe295':'#72919e');
  for(let i=0;i<11;i++)r(x-10+i,y-24-i,21-2*i,1,i%3?'#b45342':'#c86242');
  const s=sprite(x-20,y-43,41,41,'sails');
  for(let j=0;j<4;j++){
    s.r(19,1,3,20,'#82504b');s.r(19,2,1,16,'#b87753');
    s.r(21,1,6,13,'#bb8264');s.r(21,2,5,11,'#fff2b2');
    s.r(25,2,1,11,'#fff9dc');s.r(21,7,5,1,'#e5b372');
    s.c.translate(41,0);s.c.rotate(Math.PI/2);
  }
  s.disc(20,20,3,3,'#693f45');s.disc(20,20,1,1,'#fdd269');
}

function waterMill(p,x,y) {
  const {r,sprite,night}=p;
  village(p,x-40,y,28);village(p,x-55,y+1,16);
  r(x-39,y-16,23,2,'#8e4f3b');
  r(x-32,y-24,2,23,'#8e4f3b');r(x-24,y-24,2,23,'#8e4f3b');
  r(x-40,y-3,26,3,'#9c6652');r(x-30,y-11,6,11,'#84433f');r(x-29,y-10,4,10,'#b96444');
  r(x-29,y-8,4,1,'#f39854');r(x-30,y-4,6,1,'#874540');
  for(const dx of [-37,-21]) {
    r(x+dx,y-11,4,5,'#514258');r(x+dx+1,y-10,2,3,night?'#fff2b0':'#89c5cb');
  }
  r(x-28,y-21,3,4,night?'#fffcb4':'#547583');
  r(x-21,y-16,27,3,'#a55c45');r(x-20,y-16,26,1,'#ffb865');
  const s=sprite(x-15,y-21,31,31,'wheel');
  for(let i=0;i<12;i++){
    s.r(14,2,3,14,'#7e4537');s.r(14,3,1,10,'#dfa05a');
    s.r(11,1,9,4,'#774333');s.r(11,1,8,2,'#efae64');
    s.c.translate(15.5,15.5);s.c.rotate(Math.PI/6);s.c.translate(-15.5,-15.5);
  }
  s.disc(15,15,3,3,'#633a34');s.disc(15,15,1,1,'#f9bc7b');
}

// The river widens towards the foreground. A solid railing follows the
// shallow arch rather than floating above an arbitrary line in the water.
function stream(p,center,amount,bridge) {
  const {r,w,y,edge,rand,pick,sprite}=p;
  const course=t=>Math.round(w*(center+amount*(.049*Math.sin(t*6)+.063*t)));
  const bank=t=>Math.round(w*(.022+.076*t));
  const n=y-edge;
  for(let i=0;i<n;i++){
    const t=i/n,x=course(t),d=bank(t);
    r(x-d-4,edge+i,d*2+7,1,'#629558');r(x-d-2,edge+i,d*2+6,1,'#f8d97d');
    r(x-d,edge+i,d*2+1,1,'#379aaf');r(x-d+1,edge+i,d*2-2,1,i%7<3?'#67c9cd':'#7ad9d2');
    for(let j=0;j<4;j++)r(x-d+1+rand(d*2-8),edge+i,rand(6)+1,1,pick(['#99e7d8','#fbffcd','#50afc4']));
  }
  const width=bank(.62)*2,light=sprite(course(.62)-width/2,edge+n*.62,width,8,'ripples');
  for(let j=0;j<12;j++)light.r(4+rand(width-14),rand(7),2+rand(7),1,'#ffffc1');
  if(!bridge)return;
  const x=course(.39),d=bank(.39)+7,base=edge+n*.39;
  for(let dx=-d;dx<=d;dx++){
    const b=base-Math.floor(3*Math.cos(dx/d*1.57));
    if(Math.abs(dx)===d-8)r(x+dx-1,b,3,9,'#74544a');
    r(x+dx,b,1,4,'#925744');r(x+dx,b,1,1,'#ffcb87');
    r(x+dx,b-4,1,1,'#804944');
    if(dx%6===0)r(x+dx,b-5,1,6,'#734641');
  }
}

function falls(p,x,b) {
  const {r,w,y,rand,pick,sprite,disc}=p;
  const h=Math.round(y*.235);
  for(const side of [-1,1]){
    for(let i=0;i<10;i++) {
      const u=x+side*(i*9+12),a=Math.round(h*(1.34-i*.121))+rand(11);
      r(u-6,b-a,15,a+3,'#3e6978');r(u-6,b-a,6,a+1,'#598198');
      r(u-2,b-a,3,a*.67,'#6a98a4');r(u-7,b-a,15,4,'#7ba265');
      r(u-7,b-a,15,2,'#a9ca6e');
      if(i%2) fir(p,u+2,b-a,rand(23)+12,'#2e6870','#438370');
      for(let j=0;j<6;j++)r(u-6+rand(12),b-rand(a),rand(6),2,pick(['#568999','#254b68','#618291']));
      const shelf=Math.ceil(a*(.29+rand(34)/100));
      r(u-5,b-shelf,11,3,'#315573');r(u-5,b-shelf,11,1,'#90aa71');
      for(let j=0;j<5;j++)r(u-5+rand(10),b-shelf,2,rand(7),'#659073');
    }
  }
  const d=Math.round(w*.018);
  r(x-d-3,b-h,2*d+6,h,'#376f8f');
  r(x-d,b-h,2*d,h,'#6bcbde');
  for(let dx=-d;dx<d;dx+=2)r(x+dx,b-h,1,h-rand(5),pick(['#bef1df','#79cadd','#9ce3e5']));
  const water=sprite(x-d,b-h,2*d,h-7,'falls');
  for(let i=0;i<17;i++)water.r(rand(2*d),rand(h-15),1,1+rand(8),'#d4fcf1');
  r(x-d-1,b-h-1,2*d+2,2,'#d9fbeb');
  for(let i=0;i<15;i++)disc(x-d+rand(2*d+1),b-rand(5),rand(4)+1,2,pick(['#b2eee3','#fafeef','#d9fcf2']));
  // Narrow footbridge between the two rock faces.
  for(let i=-30;i<=30;i++) {
    const at=b-h*.43-Math.floor(8*(i/30)**2);
    r(x+i,at,1,3,'#60404a');r(x+i,at,1,1,'#df865a');
    r(x+i,at-6,1,1,'#653f3a');
    if(i%5===0)r(x+i,at-6,1,6,'#915549');
    if(Math.abs(i)===29)r(x+i,at-8,2,13,'#5a3f3b');
  }
}

function valley(p) {
  const {r,w,span,y,edge,grad,rand,pick,night}=p;
  // The forest recedes behind the fields, pushing the northern ridge back.
  for(const [rise,body,lit] of [[.08,'#488f99','#78b6ad'],[.033,'#348783','#5ba58f'],[0,'#247274','#448e79']]){
    for(let x=0;x<span;x+=3){
      const top=edge-rise*y-7-6*Math.sin(.038*x+rise*60)-3*Math.sin(.083*x);
      r(x,top,3,edge-top+3,body);
      if(rand(3))fir(p,x,top+6,6+rand(13),body,lit);
      r(x,top+2+rand(6),2,rand(6),lit);
    }
  }
  grad(edge,y-edge,'#8fcb66','#bbdf73','#65a349');
  for(let i=0;i<span*.91;i++)r(rand(span),edge+rand(y-edge),rand(7)+1,1,pick(['#f5f78b66','#558e6266','#deef7680']));
  // A pair of paths and furrows drawn in perspective on the sunny terraces.
  const plot=w*1.095;
  for(let i=0;i<y-edge;i++) {
    const t=i/(y-edge),pitch=Math.round(w*(.016+t*.019));
    for(let j=-5;j<=5;j++) {
      const a=plot+pitch*j,b=edge+i;
      r(a,b,pitch,1,j%4===0?'#cf974c':'#95b943');
      r(a,b,pitch-3,1,j%4===0?'#f2c956':j%3===0?'#e8b142':'#c6d44c');
      r(a+rand(Math.max(1,pitch-4)),b,2,1,pick(['#fff57f','#c7e84d','#9bbc51']));
    }
    const path=Math.round(2+t*8);
    r(w*(.79-.097*t+.032*Math.sin(t*7)),edge+i,path,1,'#e1ca7a');
    r(w*(1.245-.02*t+.031*Math.sin(t*6)),edge+i,path,1,'#f1cf75');
  }
  stream(p,.54,1,true);
  stream(p,1.403,-1,false);
  stream(p,2.024,.69,false);
  falls(p,2.024*w,edge+2);
  flourMill(p,Math.round(w*.78),edge+5);
  waterMill(p,Math.round(w*1.39),edge+9);
  for(const [u,v,n] of [[.03,.44,47],[.325,.03,22],[.425,.13,19],[.92,.11,29],[1.515,.21,16],
    [1.586,.4,21],[1.866,.12,28],[1.823,.35,23],[2.161,.16,15],[2.221,.45,26],[2.56,.20,36]]) {
    const base=edge+(y-edge)*v;
    p.disc(w*u,base+4,24,3,'#32664536');
    for(let j=-3;j<4;j++)fir(p,w*u+j*7,base+rand(5),n-Math.abs(j)*4+rand(9),'#296e61','#4b9060');
  }
  for(const [u,b,t] of [[.88,4,16],[1.009,11,18],[1.24,10,20],[1.47,10,15],[1.57,6,23],[1.67,21,28]])
    blossom(p,w*u,edge+b,t);
  // Light the windows after darkening the valley, keeping the panes warm.
  p.tint();
  if(night) {
    for(const [dx,n] of [[-39,12],[-23,15],[14,11],[28,14]])r(Math.round(w*.78)+dx+n-6,edge+8-Math.ceil(n*.52),2,2,'#ffde81');
    for(const dx of [-37,-21]) r(Math.round(w*1.39)+dx+1,edge-1,2,3,'#fff2b0');
    r(w*1.39-28,edge-12,3,4,'#ffe894');
    r(w*.78-4,edge-8,3,4,'#ffce6e');
  }
}

function railFence({r},x,y,w) {
  for(const h of [10,15]) {
    r(x,y-h,w,3,'#764731');r(x,y-h,w,1,'#e7b368');
  }
  for(let n=x;n<x+w;n+=16) {
    r(n,y-18,4,17,'#68413a');r(n,y-18,2,16,'#bd8046');r(n,y-18,4,2,'#efbd67');
  }
}

function rails({r,pick,disc},x,b) {
  r(x-110,b-4,152,5,'#342c40');r(x-109,b-4,150,1,'#fff2c0');
  for(let i=-109;i<41;i+=6)r(x+i,b-2,4,3,'#9c5e37');
  // A low iron minecart with copper ore in the hold.
  const cx=x-61;
  for(const dx of [-9,9]) {
    disc(cx+dx,b-8,4,4,'#332337');disc(cx+dx,b-8,3,3,'#928785');
    r(cx+dx-1,b-9,3,3,'#483446');
  }
  for(const [dx,a] of [[-12,6],[-3,9],[2,6],[8,7]]) {
    disc(cx+dx,b-21,a-1,a-2,'#673c40');
    disc(cx+dx+1,b-22,a-2,a-3,pick(['#e17147','#b85639','#f08443']));
    r(cx+dx-1,b-20-a,3,2,'#ffbe66');
  }
  for(let i=0;i<13;i++) {
    const a=18-Math.floor(i/3);
    r(cx-a,b-22+i,a*2+1,1,'#282435');
    if(i>0 && i<11)r(cx-a+2,b-22+i,a*2-3,1,i<3?'#b1c1cd':i<8?'#6b7486':'#454b63');
  }
  r(cx-9,b-19,2,8,'#36334a');r(cx+8,b-19,2,8,'#36334a');
  for(const d of [-12,0,12])r(cx+d-1,b-17,2,2,'#bec8bc');
}

function mine(p,x,b) {
  const {r,disc,rand,pick}=p;
  // Layered shale ledges. Moss and copper follow the stepped rock face.
  for(let j=0;j<4;j++) {
    for(let i=-5;i<=5;i++) {
      const a=x+15*i+rand(7)-3;
      const h=Math.round((1-j*.15)*(106-Math.abs(i)*13))+rand(9);
      const dark=pick(['#393450','#363548','#47435d']);
      const sun=pick(['#77778c','#8d8191','#897880']);
      r(a-10,b-h,22,h,dark);
      r(a-8,b-h,17,h-1,'#5b586d');r(a-8,b-h,7,h-2,sun);
      r(a-9,b-h,20,2,'#c2a897');
      for(let n=0;n<11;n++) {
        const top=b-h+rand(h);
        r(a-8+rand(13),top,rand(6)+1,rand(3)+1,pick(['#f7c18f54','#38314b9b','#43344e75']));
      }
      if(j<2 || rand(3)===0) {
        r(a-11,b-h-2,22,6,'#395541');r(a-10,b-h-3,22,3,'#78a948');r(a-9,b-h-4,17,2,'#bcd34d');
        for(let k=0;k<6;k++)r(a-10+rand(18),b-h-1,2,rand(8),pick(['#58873a','#8ab43d']));
      }
      if(Math.abs(i)>2 && rand(3)===0) {
        for(let k=0;k<5;k++) {
          const u=a+rand(9)-6,v=b-h+8+rand(11);
          r(u,v,5,4,'#62414a');r(u,v,4,3,'#ed8958');r(u+1,v,3,1,'#ffcb81');
        }
      }
    }
  }
  disc(x,b-39,37,37,'#302541');r(x-37,b-41,75,41,'#302541');
  disc(x,b-35,29,30,'#140f25');r(x-29,b-36,59,36,'#140f25');
  r(x-22,b-27,45,27,'#211732');
  for(const side of [-1,1]) {
    for(let i=0;i<8;i++) {
      r(x+side*(12+i*2)-2,b-12-i*6,5,12,'#342442');
      r(x+side*(10+i*2)-2,b-13-i*6,5,3,'#533750');
    }
  }
  for(let i=0;i<6;i++) {
    const v=b-i*3;
    r(x-24+i*2,v-4,48-i*4,4,i%2?'#33213b':'#45304b');
    r(x-24+i*2,v-4,48-i*4,1,'#72505a');
  }
  function beam(u,v,a,h) {
    r(u,v,a,h,'#271e2c');r(u+2,v+2,a-4,h-4,'#864830');r(u+2,v+2,a-6,h-6,'#ac6339');
    if(h>a)r(u+2,v+2,2,h-5,'#e8a250');else r(u+2,v+2,a-5,2,'#f4b255');
  }
  for(const side of [-1,1]){
    for(let i=0;i<21;i++) {
      r(x+side*(15+i)-4,b-62+i,9,11,'#35242c');
      r(x+side*(15+i)-2,b-62+i,5,8,'#af6639');
      r(x+side*(15+i)-1,b-62+i,2,5,'#df9146');
    }
    const u=x+side*34-6;
    beam(u,b-68,13,68);
    for(const dy of [13,44]){
      r(u-1,b-dy,15,8,'#27223a');r(u,b-dy+1,13,5,'#6f6e80');
      r(u,b-dy+1,13,1,'#c5b7a0');r(u+5,b-dy+2,3,3,'#332940');
    }
  }
  beam(x-46,b-73,93,15);
  for(const dx of [-39,-29,-10,10,29,39]) {
    r(x+dx-2,b-67,5,5,'#38232e');r(x+dx-1,b-67,3,3,'#b6a99a');
  }
  for(const side of [-1,1]){
    const u=x+side*26;
    r(u,b-59,2,13,'#302238');
    r(u-5,b-51,12,15,'#261c30');r(u-4,b-49,10,11,'#e98532');
    r(u-3,b-48,8,9,'#ffce62');r(u-2,b-47,6,6,'#fff8b7');
    r(u,b-50,1,13,'#974627');
  }
  rails(p,x,b);
}

function lanterns({r,sprite},x,b) {
  for(const side of [-1,1]){
    const u=x+side*26;
    r(u-3,b-48,8,9,'#fdbd53');r(u-1,b-47,4,6,'#fff5a1');
    const light=sprite(u-19,b-63,41,41,'torch');
    for(const size of [19,15,11,8,6])light.disc(20,20,size,size,'#ffa52525');
  }
}

function ground(p) {
  const {r,rand,pick,grad,w,span,y,h,night,snow,sprite}=p;
  const east=(x)=>x>2.19*w+Math.sin(x*.12)*7;
  for(let x=0;x<span;x+=3) {
    const b=y-14-Math.round(3*Math.sin(x/18))-rand(4);
    const cliff=east(x);
    r(x,b,3,y-b,cliff?'#577559':'#74b147');
    r(x,b,3,2,cliff?'#7f995d':'#a1d858');
    if(!rand(4))r(x,b-1,1,2,'#e6ef77');
  }
  for(const u of [0,.995,2.006,2.972]) {
    for(let j=-5;j<=5;j++) {
      const t=86-Math.abs(j)*12+rand(14);
      fir(p,u*w+j*9,y-4-rand(7),t,'#184f54','#2b7462');
    }
  }
  blossom(p,w*.935,y-8,36);
  for(let j=0;j<3;j++) {
    const petal=sprite(w*.935+rand(31)-14,y-44+rand(13),3,2,'petal');
    petal.r(0,0,2,2,'#ffb0a8');petal.r(1,0,2,1,'#ffe3cb');
  }
  railFence(p,w*.036,y,w*.19);railFence(p,w*.69,y,w*.197);
  for(let i=0;i<span*.121;i++){
    const x=rand(span),base=y-rand(8),a=2+rand(5);
    if(east(x)) { r(x,base-2,rand(5),2,'#9aa385');continue; }
    r(x,base-a,1,a,'#39724a');r(x-1,base-a+2,3,1,'#42834b');
    r(x-1,base-a,3,1,pick(['#fb9782','#ffed81','#fffaca','#e6c8ff']));
    r(x,base-a-1,1,2,'#fff6b1');
  }
  grad(y,h-y,'#c07e46','#74483b','#442d3f');
  for(let x=0;x<span;x+=2) {
    const d=5+rand(5),cliff=east(x);
    if(cliff)r(x,y,2,h-y,'#3b3a57a0');
    r(x,y,2,d+2,'#554133');r(x,y,2,d,cliff?'#6d676c':'#448443');
    r(x,y,2,d-3,cliff?'#a18e7b':'#6aac37');
    r(x,y,2,2,snow?'#f4faff':cliff?'#dbb98b':'#d5ec68');
    if(!rand(3))r(x,y-2,1,3,snow?'#cee6ef':cliff?'#937954':'#abdf4f');
  }
  for(let i=0;i<span*1.6;i++){
    const x=rand(span),top=y+12+rand(Math.max(1,h-y-12));
    r(x,top,rand(5)+1,rand(3)+1,pick(['#f7ae5840','#ffd78634','#41263b4f','#21233855']));
  }
  const step=w*.235;
  r(step-22,y-1,44,4,'#603635');r(step-22,y-2,44,3,'#f0b569');
  for(let x=step-20;x<=step+20;x+=6)r(x,y-2,1,3,'#995330');
  const entry=Math.round(w*MINE_X);
  mine(p,entry,y);
  p.tint();
  lanterns(p,entry,y);
  if(night)for(let i=0;i<42;i++)r(rand(entry-90),y-8-rand(25),1,1,'#faff99');
}

// The landmarks, the hit target and the stationary frame all share the
// ground plane. Resizing can rebuild the canvas art without replacing the
// focused button or adding listeners to the host window.
export function createHorizon({parent,command}) {
  function make(container,tag,name) {
    const node=container.ownerDocument.createElement(tag);
    node.className=name;
    container.append(node);
    return node;
  }
  const scene=make(parent,'div','horizon-scene');
  const planes=[[.06,sky],[.30,mountains],[.785,valley],[1,ground]].map(([rate,paint])=>{
    const node=make(scene,'div','horizon-plane');
    const art=make(node,'div','horizon-art');
    art.setAttribute('aria-hidden','true');
    return {rate,paint,node,art};
  });
  const door=make(planes.at(-1).node,'button','horizon-mine');
  door.type='button';
  door.dataset.horizon='mine';
  door.setAttribute('aria-label','进入矿洞');
  door.addEventListener('click',event=>{ event.stopPropagation();command('mine'); });
  make(door,'span','trip-caption').textContent='下矿洞';
  let size=0,current=0,cache='';
  function scroll(offset) {
    const x=clamp(Number.isFinite(offset)?offset:0,0,2*size);
    if(current===x)return;
    current=x;
    for(const {node,rate} of planes)node.style.transform='translate3d('+(-x*rate)+'px,0,0)';
    door.tabIndex=x>size*1.79?0:-1;
  }
  function resize({width,height,floor,night=false,weather='clear'}) {
    if(!Number.isFinite(width) || !Number.isFinite(height) || !(width>0 && height>floor && floor>=0))return;
    const key=[width,height,floor,night,weather].join('/');
    if(cache===key)return;
    const offset=size?current*width/size:0;
    size=width;
    const s=clamp(Math.min(width/480,height/258),1,6);
    const w=Math.round(width/s),h=Math.round(height/s);
    const y=Math.round(h*(1-floor/height)),edge=Math.round(y*.728);
    const cloudy=weather!=='clear',snow=weather==='snow';
    scene.dataset.night=String(night);
    for(const {node,art,rate,paint} of planes) {
      const wide=1+2*rate,span=Math.round(w*wide);
      node.style.width=width*wide+'px';
      art.replaceChildren();
      const paper=brush(make(art,'canvas','horizon-base'),span,h);
      function sprite(x,b,a,n,kind) {
        const canvas=make(art,'canvas','horizon-'+kind);
        Object.assign(canvas.style,{
          left:100*x/span+'%',top:100*b/h+'%',width:100*a/span+'%',height:100*n/h+'%',
        });
        return brush(canvas,a,n);
      }
      // Source-atop shades the painted pixels without filling the transparent sky.
      function tint() {
        if(!night && !cloudy)return;
        paper.c.globalCompositeOperation='source-atop';
        if(night)paper.grad(0,h,'#14368670','#10296883','#071445a4');
        else paper.r(0,0,span,h,snow?'#9eb8df55':'#294c824e');
        paper.c.globalCompositeOperation='source-over';
      }
      paint({...paper,w,h,span,y,edge,night,cloudy,snow,sprite,tint});
    }
    Object.assign(door.style,{
      left:MINE_X*width+'px',bottom:floor+'px',width:50*width/w+'px',height:57*height/h+'px',
    });
    cache=key;
    current=-1;
    scroll(offset);
  }
  return {resize,scroll,remove:()=>scene.remove()};
}
