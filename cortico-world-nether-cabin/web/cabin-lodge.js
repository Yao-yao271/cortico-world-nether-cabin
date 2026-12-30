import { brush } from './cabin-plains.js';

const homes={
  hearth:{
    boards:['#984c30','#984b2d','#a65b36','#b36134'],cloth:['#123c49','#226874','#54aa93'],
    rug:['#18424a','#21636b','#66b7a3'],trim:'#ffcf77',glass:'#ffc8524a',
  },
  watch:{
    boards:['#494468','#524d71','#434364','#474862'],cloth:['#412558','#743886','#b078ad'],
    rug:['#231539','#34285b','#787bc4'],trim:'#edb76c',glass:'#88afff58',
  },
  garden:{
    boards:['#60714a','#5d7953','#6d804d','#677a49'],cloth:['#a64b26','#e78a32','#ffe38c'],
    rug:['#284531','#488349','#a9c34e'],trim:'#ffeca2',glass:'#c3ee7b59',
  },
};

// The architecture is behind the block grid. Anchor the hearth to the walking
// floor and fit the two windows between the posts, even in a wide stage frame.
export function paintLodge(canvas,width,height,floor,night,weather,style) {
  const home=typeof style==='string' && Object.hasOwn(homes,style)?homes[style]:null;
  const px=Math.max(1,Math.min(width/480,(height-floor)/238,6));
  const w=Math.round(width/px),h=Math.round(height/px),base=Math.round((height-floor)/px);
  const mid=Math.round(w/2),wall=base-24;
  const {c,r,disc,grad,rand,pick}=brush(canvas,w,h,773);
  const dark='#351d22',edge='#4a2421',light='#cf8344',brass='#e6a854';
  function glow(x,y,size,rgba){
    const g=c.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,rgba);g.addColorStop(1,'#ff9f2800');
    r(x-size,y-size,2*size,2*size,g);
  }
  function beam(x,y,a,b) {
    r(x-1,y-1,a+2,b+3,dark);
    r(x,y,a,b,'#663325');
    r(x,y,a,2,'#a86335');r(x,y+b-3,a,3,'#472326');
    r(x,y+2,2,Math.max(0,b-4),'#91512c');
    for(let i=0;i<a/9;i++)r(x+rand(a-6),y+2+rand(Math.max(1,b-5)),4,1,'#44232799');
    if (b>a) for(let i=0;i<b/13;i++)r(x+rand(a-4)+2,y+rand(b-9),1,7,'#37182570');
  }
  function nail(x,y) {
    r(x,y,3,3,'#49201a');r(x,y,2,2,'#b27844');r(x,y,1,1,'#eda452');
  }
  function leaves(x,y,n,hang=false) {
    for(let i=0;i<n;i++){
      const a=x+rand(15)-7,b=y+(hang?1:-1)*rand(hang?22:13);
      r(a,b,2,y-b,hang?'#47704a':'#4d662e');
      disc(a,b,3,2,pick(['#38614d','#397350','#56813c','#778a38']));
      r(a-2,b-1,3,1,'#abb448');
      if(!hang && i%3===0) {
        const flower=pick(['#e88453','#ffc366','#ea7061']);
        r(a-1,b-3,3,4,flower);r(a-2,b-2,5,2,flower);r(a,b-2,1,2,'#ffe8a3');
      }
    }
  }
  function pot(x,y,body,top) {
    disc(x,y-5,6,5,dark);disc(x,y-5,5,4,body);
    r(x-3,y-12,6,5,body);r(x-4,y-13,8,2,top);r(x-3,y-7,2,4,top);
  }
  function bookcase(x,y) {
    r(x,y,49,45,'#361921');r(x+2,y+3,45,39,'#4b2520');
    for(const row of [y+19,y+39]){
      for(let i=x+4;i<x+43;){
        const a=3+rand(4),b=9+rand(6);
        const color=pick(['#ab4c31','#d88d40','#b15146','#48847a','#52698c','#cf7645','#818c4c']);
        r(i,row-b,a,b,color);r(i,row-b+2,a,1,'#ffc66893');r(i,row-3,a,1,'#ffce7f89');
        r(i,row-b,1,b,'#351b2f55');i+=a+1;
      }
      beam(x,row,49,5);
    }
    beam(x-2,y-3,53,5);
    pot(x+10,y-4,'#ab5731',brass);leaves(x+9,y-15,12);
    pot(x+31,y-3,'#397576','#91b888');pot(x+40,y-3,'#ca8345','#efb65d');
  }
  function lantern(x,y) {
    r(x-1,39,2,y-39,'#3c2223');
    glow(x,y,47,'#ffb03366');
    r(x-6,y-8,12,17,dark);r(x-8,y-7,16,2,brass);
    r(x-5,y-5,10,12,'#d6772a');r(x-4,y-4,8,10,'#ffc244');
    r(x-2,y-3,4,8,'#fff0a1');r(x-7,y+7,14,2,light);
    r(x-5,y+9,10,2,'#4c2522');r(x-1,y+11,2,3,brass);
    glow(x,y,22,'#ffbb4166');
  }
  // Tongue-and-groove walls, nails, angled braces and a string of lights.
  grad(0,h,'#492024','#925033','#693127');
  for(let j=0;j<wall;j+=13) {
    r(0,j,w,13,pick(home?.boards || ['#76402b','#80442c','#874a31','#78402d']));
    r(0,j,w,1,home?'#28152d9c':'#502821');r(0,j+1,w,1,home?'#ffdd8b4a':'#b8733877');r(0,j+12,w,1,'#572a2788');
    for(let x=rand(52);x<w;x+=style==='watch'?25+rand(12):72+rand(56)) {
      r(x,j,1,13,home?'#311b32b9':'#52262b');r(x+2,j+6,1,1,'#33181a');
      for(let i=0;i<5;i++)r(x+rand(80),j+3+rand(8),4+rand(14),1,i%2?'#4a1d192b':'#eda14e20');
    }
  }
  beam(0,wall-9,w,10);
  for(const side of [-1,1]) {
    const x=mid+Math.round(side*w*.185);
    beam(x-6,0,13,wall);
    beam(side<0?8:w-22,0,14,wall);
    for(const a of [-1,1])for(let i=0;i<31;i++) {
      r(x+a*i-5,68-i,11,6,'#49211e');r(x+a*i-4,68-i,9,3,'#884627');
    }
    for (const y of [65,wall-19]) nail(x-1,y);
  }
  grad(0,75,'#290e1dc4','#37212a00');
  beam(0,29,w,11);
  for(let i=0;i<4;i++) {
    for(let j=0;j<w/4;j++){
      const x=Math.round(i*w/4)+j,t=j*4/w;
      const y=40+Math.round(15*(1-Math.pow(2*t-1,2)));
      r(x,y,1,2,'#452820');
      if(j%17===8){
        r(x-1,y+1,3,3,brass);r(x,y+2,1,2,'#fff8bb');
        glow(x,y+2,8,'#ffcc5180');
      }
    }
  }
  const panes=[],curtain=home?.cloth || ['#782631','#ad4035','#ed8450'];
  const top=Math.max(60,Math.round(wall*.36));
  for(const side of [-1,1]){
    const x=mid+side*Math.round(w*.30);
    glow(x,top+26,75,night?'#5065c237':'#ffdc714d');
    r(x-37,top-4,74,63,dark);r(x-35,top-2,70,59,'#b66d3c');
    const amber=style==='hearth' && weather==='clear' && !night;
    const sky=amber?'#d57a85':weather==='clear'?'#76c4eb':'#8daec4';
    r(x-32,top,64,54,night?'#233663':sky);
    r(x-32,top+20,64,32,night?'#374984':amber?'#ffc271':'#b2e6e8');
    if(!night) {
      r(x-24,top+12,12,3,'#fff1d7');r(x-19,top+9,5,4,'#fff1d7');
      r(x+5,top+17,22,2,'#fff8db');
    } else for(let i=0;i<23;i++)r(x-30+(i*17)%59,top+2+(i*19)%20,1,1,'#ffed9c');
    // Only the centre skylight of a built home faces the sun or moon.
    if (!home && side===1 && weather==='clear') {
      disc(x+17,top+10,6,6,'#fff3aa');
      if(night)disc(x+20,top+8,5,5,'#233663');
    }
    for(let i=-32;i<32;i++){
      const d=Math.round(8*Math.cos((i+15)*.14)+Math.cos(i*.84));
      r(x+i,top+26-d,1,20+d,night?'#34517a':amber?'#ac6172':'#7baec3');
      const tree=7+Math.round(4*Math.sin(i*.8))+rand(3);
      r(x+i,top+46-tree,1,tree,night?'#1c3146':'#3b827b');
    }
    r(x-32,top+46,64,8,night?'#395665':'#9bbe50');
    if (weather==='snow')r(x-32,top+46,64,3,night?'#8bb3cd':'#fff8e2');
    for(const u of [-1,1]) {
      for(const v of [0,1])panes.push({x:x+(u<0?-30:2),y:top+1+v*28,w:28,h:24});
      for(let i=0;i<55;i++){
        const cut=6+Math.round(8*Math.pow((i-33)/33,2));
        const a=u<0?x-38:x+38-cut;
        r(a,i+top,cut,1,curtain[0]);r(a+2,i+top,cut-4,1,curtain[1]);
        r(u<0?a+cut-3:a+1,i+top,1,1,curtain[2]);
      }
      r(x+u*35-5,top+32,10,3,brass);
    }
    r(x-2,top,4,55,edge);r(x-32,top+25,64,4,edge);
    r(x-1,top,1,54,light);r(x-30,top+26,60,1,light);
    beam(x-41,top-7,82,6);beam(x-41,top+54,82,6);
    const a=x+side*21;
    r(a-5,top+46,10,8,'#9e4928');r(a-6,top+44,12,3,'#ec9950');
    leaves(a,top+45,10);
    const hanger=mid+side*Math.round(w*.436);
    r(hanger,38,1,35,dark);
    r(hanger-6,72,13,8,'#733026');r(hanger-7,72,15,2,'#ea9e49');
    leaves(hanger,76,12,true);
  }
  const y=wall-4;
  function layout() {
    const cssBox=({x,y,w:a,h:b})=>({left:x/w*100+'%',top:y/h*100+'%',width:a/w*100+'%',height:b/h*100+'%'});
    return {panes:panes.map(cssBox),hearth:cssBox({x:mid-14,y:y-30,w:28,h:24})};
  }
  if(home) {
    const starBottom=Math.ceil(h*.164+Math.min(72,Math.max(28,.04*width))*31/24/px);
    paintLoft({c,r,disc,grad,pick,rand,beam,leaves,pot,glow,lantern,nail,
      w,h,mid,wall,night,weather,style,home,starBottom});
    return layout();
  }
  // Recessed stone fireplace, logs, candles and tools.
  const stone=(x,b,a,d)=>{
    r(x,b,a-1,d-1,pick(['#755255','#6b4747','#876354','#694344']));
    r(x+1,b,a-3,1,'#be8862');r(x,b+1,1,d-3,'#96654f');
    r(x+a-5,b+d-4,3,1,'#53343c');
  };
  r(mid-24,38,48,y-40,dark);
  for(let i=40;i<y-48;i+=7) {
    let a=mid-23;
    while(a<mid+23) {const n=Math.min(46-(a-mid+23),11+rand(8));if(n>3)stone(a,i,n,7);a+=n;}
  }
  r(mid-15,y-117,30,30,edge);r(mid-13,y-115,26,26,'#c4804a');
  r(mid-11,y-113,22,22,'#37374c');disc(mid,y-102,7,7,'#48665f');
  for(let i=0;i<7;i++)r(mid-i,y-110+2*i,1+2*i,2,'#c3ae58');
  r(mid-1,y-98,3,4,brass);
  for(const s of [-1,1]){
    lantern(mid+s*61,101);
    bookcase(mid+s*65-24,y-43);
  }
  r(mid-35,y-62,70,63,dark);
  for(let i=0;i<7;i++) for(let j=0;j<6;j++)stone(mid-33+j*11,y-56+i*8,11,8);
  beam(mid-40,y-66,80,9);
  for (const s of [-1,1]) {
    const a=mid+s*22;
    if (s===1)pot(a,y-67,'#65867f','#e1ad61');
    else {
      r(a-2,y-77,4,10,'#f4b755');r(a-1,y-81,2,4,'#fff3ae');
      glow(a,y-81,13,'#ffc03f95');
    }
  }
  r(mid-22,y-36,44,35,dark);r(mid-17,y-41,34,6,dark);
  r(mid-19,y-33,38,30,'#30151d');r(mid-16,y-38,32,7,'#30151d');
  for (let i=-2;i<=2;i++) {
    const a=mid+i*5;
    disc(a,y-12,6,10-Math.abs(i)*2,'#bf3824');
    disc(a,y-11,4,8-Math.abs(i)*2,'#ff9226');
    disc(a,y-8,3,4,'#ffea72');
  }
  for(let i=0;i<6;i++){
    disc(mid+6*i-15,y-5,3,3,'#642925');disc(mid+6*i-15,y-5,2,2,'#cc682e');
  }
  beam(mid-39,y-1,78,6);
  // A woven runner at the pets' feet.
  for(let i=0;i<h-wall;i+=6) {
    r(0,wall+i,w,6,i%12?'#94532d':'#7e452b');
    r(0,wall+i,w,1,'#5c3226');
    for(let x=rand(40);x<w;x+=58+rand(39))r(x,wall+i,1,6,'#582d23');
  }
  for(let j=0;j<17;j++){
    const d=94+2*j;
    r(mid-d,wall+6+j,d*2,1,'#702b31');r(mid-d+3,wall+6+j,d*2-6,1,[2,14].includes(j)?brass:'#a04335');
    r(mid-d+5,wall+6+j,2,1,brass);r(mid+d-7,wall+6+j,2,1,brass);
    if (Math.abs(j-8)<=4)for(let i=-5;i<=5;i++){
      const a=5-Math.abs(j-8);
      r(mid+17*i-a,wall+6+j,2*a,1,i%2?'#803332':'#cc7944');
    }
  }
  if(night)r(0,0,w,h,'#1a133a56');
  glow(mid,y-16,78,night?'#ff811984':'#ff962f6a');
  glow(mid,y-12,35,'#ffb52359');
  return layout();
}

// Wood, glass and brass share a grid with the starter lodge. The central
// window has its own clipped vista and the two side windows keep the same
// weather panes, so room changes don't move rain or snow onto the woodwork.
function loftWindow(p,top,bottom,radius) {
  const {c,r,disc,grad,rand,pick,glow,night,weather,style,home,mid}=p;
  const watch=style==='watch',garden=style==='garden',height=bottom-top,cy=Math.round((top+bottom)/2);
  const half=watch?Math.floor(height/2):radius;
  const sections=garden?[-1,0,1]:[0];
  const a=garden?Math.floor(half/3)-2:half;
  function outline(pad,color) {
    if(!color)c.beginPath();
    for(const i of sections) {
      const x=mid+i*(a*2+5);
      const b=watch?a:Math.min(a,Math.round(height*.44));
      for(let dx=-a-pad;dx<=a+pad;dx++){
        const arc=Math.round((b+pad)*Math.sqrt(1-(dx/(a+pad))**2));
        const y=top+b-arc+(i?10:0);
        const d=watch?2*arc+1:bottom+pad-y;
        if(color)r(x+dx,y,1,d,color);
        else c.rect(x+dx,y,1,d);
      }
    }
    if(!color)c.clip();
  }
  glow(mid,cy,half+43,night?'#637fe862':home.glass);
  for(const [pad,color] of [[8,'#241826'],[6,'#80452f'],[5,home.trim],[4,'#894c33'],[2,'#3a2330']])outline(pad,color);
  c.save();
  outline(0);
  const snow=weather==='snow',clear=weather==='clear',skyline=top+Math.floor(height*.64);
  const sky=night?['#101940','#313a82','#965d9e','#facb91']:
    !clear?['#4c83b5','#8bb7cb','#d0e5ec','#ffedda']:
    garden?['#38aed7','#7bf3ed','#f7ffc7','#f6d575']:
    watch?['#3575cd','#66bcff','#addfeb','#f2f1dc']:
    ['#745bb4','#ea8085','#ffc36b','#ffeba0'];
  grad(top-2,skyline-top+4,...sky);
  const sunX=mid+Math.round(half*(garden ? .66 : .35)),sunY=top+Math.round(height*.31);
  if(night && clear)for(let i=0;i<half*1.6;i++){
    const x=mid-half+rand(2*half),y=top+rand(skyline-top);
    r(x,y,1,1,i%3?'#e3cbff':'#fffec3');
    if(i%15===0){r(x-1,y,3,1,'#ffdf98');r(x,y-1,1,3,'#fffbe3');}
  }
  if(clear) {
    glow(sunX,sunY,night?21:33,night?'#dadfff99':'#ffef929c');
    disc(sunX,sunY,night?7:9,night?7:9,'#fff7ce');
    if(night)disc(sunX+3,sunY-2,6,6,'#383f86');
  }
  if(!night || !clear)for(let i=0;i<9;i++){
    const x=mid-half+rand(half*2),b=top+rand(height*.31)+height*.11;
    r(x,b,rand(15)+7,1,night?'#6986be80':'#fffbe1bd');
    if(i%3){r(x+2,b-2,12,2,'#effff672');r(x+4,b-4,6,2,'#fffff479');}
  }
  const palette=night?['#3b3973','#595285','#7379b6','#c1b7db','#1b2854']:
    style==='hearth'?['#9a5981','#c97b79','#f3a275','#fff7cc','#674466']:
    ['#4689b2','#88bfd6','#d0e8ed','#ffffec','#2c6f85'];
  for(const [u,scale] of [[-.66,.195],[-.23,.34],[.14,.22],[.8,.31]]) {
    const peak=mid+Math.round(half*u),altitude=Math.round(height*scale);
    for(let dx=-altitude;dx<=altitude;dx++){
      const rise=altitude-Math.abs(dx)+Math.floor(Math.sin(dx*.62))+rand(2);
      const b=skyline-rise;
      r(peak+dx,b,1,rise+2,palette[dx>0?1:0]);
      if(dx>0)r(peak+dx,b,1,Math.ceil(rise*.34),palette[2]);
      if(scale>.24 || snow) {
        const cap=Math.max(0,rise-Math.floor(altitude*(snow ? .46 : .69))+rand(3));
        r(peak+dx,b,1,cap,palette[dx>0?3:2]);
      }
    }
  }
  grad(skyline,bottom-skyline+2,night?'#57559b':sky[2],
    night?'#244486':garden?'#44baa9':watch?'#679edb':'#e48d71',palette[0]);
  for(let i=0;i<height*.45;i++){
    r(sunX-4+rand(8),skyline+i,rand(12)+1,1,night?'#afe5ff80':'#fff9bfb3');
    r(mid-half+rand(half*2),skyline+i,rand(11),1,'#f5f8ff69');
  }
  for(const side of [-1,1])for(let i=0;i<half*.86;i+=4) {
    const x=mid+side*(half-i),b=skyline+9+rand(2)-Math.floor(i*.11);
    const tree=Math.max(3,Math.floor((half-i)*.29)+rand(5));
    r(x-2,b,5,2,palette[4]);r(x-2,b+2,4,1,palette[0]);
    for(let j=0;j<tree;j++) {
      const spread=Math.floor((j%5)*.44+j*.18);
      r(x-spread,b-tree+j,spread*2+1,1,palette[4]);
      if(spread>1)r(x-spread,b-tree+j,1,1,palette[0]);
    }
  }
  if(!clear)for(let i=0;i<half;i++)r(mid-half+rand(half*2),top+rand(height),1,snow?1:3,snow?'#ffffffe3':'#def1ff77');
  if(!watch){
    if(!garden)for(const side of [-1,1]) {
      const x=mid+side*Math.round(half*.59);
      r(x,top,3,height,'#473140');r(x,top,1,height,home.trim);
    }
    r(mid-half,cy-7,half*2+1,3,'#523139');
    r(mid-half,cy-7,half*2+1,1,home.trim);
    r(mid-half,bottom-12,half*2+1,2,'#542c2d');
  }
  c.restore();
  if(watch){
    for(let i=0;i<36;i++){
      const angle=i*Math.PI/18,x=mid+Math.round((a+5)*Math.sin(angle)),y=cy+Math.round((a+5)*Math.cos(angle));
      if(i%9)disc(x,y,1,1,'#ffcd7b');
      else {disc(x,y,3,3,'#533039');disc(x,y,2,2,'#6ffff8');}
    }
  } else p.beam(mid-half-9,bottom+2,half*2+18,6);
}

// Glowing finds from the mine, cut with flat faces instead of soft gradients.
function crystal({r,glow},x,b) {
  glow(x,b-9,24,'#53deff72');
  for(const [dx,h] of [[-6,13],[4,16],[0,21]]){
    for(let i=0;i<h;i++){
      const edge=Math.min(4,Math.floor(i*.76)),u=x+dx+Math.floor(dx*(h-i)/h),y=b-h+i;
      r(u-edge,y,edge*2+1,1,'#242958');
      r(u-edge+1,y,edge,1,i<6?'#e5ffef':'#6cf4eb');
      r(u+1,y,edge-1,1,i<6?'#98f4ee':'#479add');
      if(i>4)r(u-2,y,1,1,'#bafff5');
    }
  }
  r(x-13,b-2,26,4,'#38223b');r(x-11,b-3,22,3,'#926040');r(x-10,b-3,19,1,'#f9ca66');
}

function journal({r,rand},x,y) {
  r(x-16,y-2,32,3,'#43212b');
  for(const side of [-1,1])for(let i=0;i<14;i++){
    const b=y-Math.floor(3*Math.sin(i/5));
    r(x+side*i,b-10,1,10,side===1?'#ffe4a1':'#ffcf81');
    r(x+side*i,b-10,1,1,'#fff8c6');r(x+side*i,b,1,2,'#8a5136');
    if(i>2 && i<12)for(let j=0;j<3;j++)if(rand(4))r(x+side*i,b-7+2*j,1,1,'#a66b45');
  }
  r(x,y-9,1,12,'#aa4033');
}

function telescope({r,disc},x,b) {
  for(const direction of [-1,0,1])for(let i=0;i<26;i++){
    const u=x+Math.round(direction*i*.58);
    r(u-2,b-26+i,4,1,'#342133');r(u-1,b-26+i,2,1,'#df9040');
  }
  for(let i=-19;i<=27;i++){
    const a=i<0?4:i<19?6:9,bottom=b-30-Math.round(i*.51)+a;
    r(x+i,bottom-a*2,1,2*a+1,'#321f2a');
    if(i===-19 || i===27 || i===19 || i===1)continue;
    r(x+i,bottom-a*2+1,1,2*a-2,i<0?'#7a6e78':i>24?'#59def7':'#bb6f36');
    r(x+i,bottom-a*2+2,1,2,i>24?'#efeffd':'#ffe49d');
    r(x+i,bottom-3,1,2,'#79504c');
    if(i===-16 || i===-1 || i===17 || i===21)r(x+i,bottom-a*2+1,1,2*a-1,'#f6b454');
  }
  disc(x,b-26,5,5,'#501e2b');disc(x,b-26,3,3,'#f6b861');r(x-1,b-27,2,2,'#53344e');
}

function paintLoft(p) {
  const {r,disc,grad,pick,rand,beam,leaves,pot,glow,lantern,nail,
    w,h,mid,wall,night,style,home,starBottom}=p;
  const watch=style==='watch',garden=style==='garden';
  // A minimized or still-opening app may briefly report a tiny viewport.
  // Let its canvas clip the scene while keeping all arch radii positive.
  const desk=wall-34,post=Math.round(w*.185),span=Math.max(24,Math.min(89,Math.floor(w*.134)));
  const clear=Math.max(66,starBottom+6),space=Math.max(42,desk-clear-11);
  const viewHeight=Math.min(space,watch?span*2:Math.round(span*2.11));
  const top=clear+Math.floor((space-viewHeight)*.45),bottom=top+viewHeight;
  const trim=home.trim;
  // The centre beam is the mooring point for the owner's optional star.
  r(mid-2,36,5,Math.ceil(h*.164)-34,'#321b29');r(mid-1,38,2,Math.ceil(h*.164)-36,trim);
  r(mid-4,37,9,3,'#4a2527');r(mid-3,38,7,1,trim);nail(mid-1,Math.ceil(h*.164));
  for(const side of [-1,1]){
    const x=mid+side*post;
    beam(x-3,43,7,wall-49);
    for(let y=49;y<wall-10;y+=34){r(x-5,y,11,4,'#412436');r(x-5,y,11,1,trim);nail(x-1,y+1);}
    for(let i=0;i<post-16;i++){
      const a=mid+side*(16+i),b=41+Math.floor(i*.55);
      r(a,b,1,8,'#402331');r(a,b+1,1,5,'#834332');r(a,b+2,1,1,trim);
    }
    const hanger=mid+side*(post-11);
    lantern(hanger,Math.round(top+.29*viewHeight));
    // Wall-mounted shelves sit above the bed, chest and actual workbench.
    const shelf=mid+side*Math.round(w*.373),at=wall-52;
    beam(shelf-27,at,54,6);
    for(const d of [-1,1])beam(shelf+d*20-2,at+6,5,9);
    if(side===-1 && !garden) {
      for(let i=0;i<7;i++){
        const height=12+rand(11),u=shelf-23+i*5;
        r(u,at-height,5,height,pick(['#624058','#2c766f','#ce622e','#a74338','#2c496a']));
        r(u,at-height,1,height,'#38192d');r(u+1,at-height+2,4,1,trim);r(u+1,at-4,4,1,trim);
      }
      pot(shelf+17,at,'#60948c','#acd796');
    } else if (side===1) {
      if(garden)crystal(p,shelf,at-1);
      else if(watch){
        // A brass model of the heavens atop a wooden stand.
        beam(shelf-9,at-4,18,4);r(shelf-1,at-12,2,8,trim);
        disc(shelf,at-16,10,10,trim);disc(shelf,at-16,9,9,'#483456');
        disc(shelf,at-16,6,6,'#3773a5');disc(shelf-1,at-17,4,4,'#77c3be');
        for(let i=-13;i<=13;i++)r(shelf+i,at-16-Math.round(i*.38),1,2,trim);
      }else{
        r(shelf-11,at-22,23,22,'#4a2925');r(shelf-10,at-21,21,20,trim);
        r(shelf-9,at-20,19,18,'#76b8d1');r(shelf-9,at-9,19,7,'#659561');
        r(shelf-6,at-11,12,7,'#e6914b');r(shelf-1,at-8,3,4,'#793633');
        for(let j=0;j<8;j++)r(shelf-j,at-18+j,2*j+1,1,'#a33a35');
      }
      pot(shelf-18,at,'#b05942',trim);pot(shelf+18,at,'#5b8494','#93cfbd');
    } else for(const dx of [-15,0,15]){
      pot(shelf+dx,at,'#bc5c3b',trim);leaves(shelf+dx,at-10,10);
    }
  }
  loftWindow(p,top,bottom,span);
  if(garden) {
    // Leafy awnings, two trailing baskets and the seedling bench.
    for(const side of [-1,1]){
      for(let i=0;i<6;i++)leaves(mid+side*(post-i*12),46+Math.round(8*Math.sin(i*.62)),10,true);
      for(let y=63;y<desk-25;y+=22){
        const vine=mid+side*post;
        leaves(vine,y,8,true);
        if(rand(3)!==0){disc(vine+3,y+6,3,2,'#f08171');r(vine+2,y+5,2,2,'#fff3af');}
      }
      for(const u of [.078,.269,.33])leaves(mid+side*Math.floor(w*u),41,17,true);
      const x=mid+side*(span-8);
      pot(x,desk,'#b25032','#ffbe75');leaves(x,desk-12,16);
    }
  } else if(watch) {
    for(const side of [-1,1]){
      const u=mid+side*Math.round(w*.435),b=Math.max(125,Math.round(wall*.56));
      beam(u-11,b-27,22,4);
      for(let dx=-8;dx<=8;dx++){
        const length=39-Math.abs(dx);
        r(u+dx,b-23,1,length,'#e49f50');r(u+dx,b-22,1,length-3,Math.abs(dx)===8?'#5b3156':'#4a2a65');
      }
      for(let dy=-7;dy<=7;dy++){
        const a=Math.floor(5/(1+Math.abs(dy)));
        r(u-a,b-8+dy,a*2+1,1,trim);
      }
      r(u-3,b-17,1,1,'#b2dbff');r(u+4,b+1,1,1,'#b2dbff');
    }
  }
  // In portrait windows hang an extra pair of shelves in the open wall space.
  if(desk-bottom>54){
    for(const side of [-1,1]) {
      const x=mid+side*39,y=Math.round((bottom+desk)/2)-3;
      beam(x-26,y,53,5);
      for(const dx of [-14,0,14]){pot(x+dx,y,'#b45b3f',trim);leaves(x+dx,y-12,11);}
    }
  }
  const deskWidth=Math.max(61,span);
  for(const side of [-1,1]) {
    const x=mid+side*(deskWidth-15);
    beam(x-13,desk+4,26,30);
    for(let j=0;j<3;j++){
      r(x-10,desk+6+j*8,20,7,'#421f26');r(x-9,desk+6+j*8,18,6,'#ad6534');
      r(x-9,desk+6+j*8,18,1,'#dda253');r(x-2,desk+8+j*8,4,2,trim);
    }
  }
  beam(mid-deskWidth-3,desk,deskWidth*2+6,7);
  if(watch) {
    telescope(p,mid-26,desk-1);
    journal(p,mid+22,desk-2);
    crystal(p,mid+49,desk-1);
  } else if(garden){
    r(mid-39,desk-12,78,13,'#522b27');r(mid-37,desk-10,74,8,'#9b4d31');
    r(mid-36,desk-10,72,1,trim);
    for(let i=-2;i<=2;i++)leaves(mid+i*15,desk-11,15);
  } else {
    crystal(p,mid-42,desk-1);journal(p,mid,desk-2);
    pot(mid+22,desk-1,'#28777a','#92c8aa');
    for(let i=0;i<16;i++){r(mid+22+i,desk-12-i,1,3,'#704332');if(i>3)r(mid+22+i,desk-16-i,1,5,'#ffdfab');}
    beam(mid+37,desk-4,16,4);r(mid+43,desk-24,4,20,'#e69538');
    for(let i=0;i<12;i++) {
      const dx=Math.floor(i*.48);
      r(mid+38-dx,desk-30+i,14+2*dx,1,'#762f2b');
      r(mid+40-dx,desk-30+i,10+2*dx,1,i%4?'#ffc052':'#ffe289');
    }
    glow(mid+45,desk-20,34,'#ffbe419d');
  }
  for(let j=wall;j<h;j+=6){
    r(0,j,w,6,pick(watch?['#433049','#4c3143','#52394e']:['#82452d','#75402b','#8f512d']));
    r(0,j,w,1,'#462431');
    for(let x=rand(60);x<w;x+=55+rand(32))r(x,j,1,6,'#412231');
  }
  // Dyed wool, gold thread along the selvage and a star-shaped centre weave.
  const [edge,dye,thread]=home.rug;
  for(let j=0;j<18;j++) {
    const d=105+2*j,y=wall+5+j;
    r(mid-d,y,d*2,1,edge);r(mid-d+2,y,d*2-4,1,j===2 || j===15?trim:dye);
    for(const side of [-1,1]){
      r(mid+side*(d-9),y,2,1,trim);
      if(j%2===0)r(mid+side*d-3,y,6,1,thread);
    }
    for(let i=-5;i<=5;i++){
      const a=6-Math.abs(j-8);
      if(a<1)continue;
      r(mid+i*18-a,y,2*a+1,1,i===0?trim:thread);
      if(a>2)r(mid+i*18-a+2,y,2*a-3,1,i===0?thread:edge);
    }
  }
  grad(0,h,night?'#0d11495b':'#200c2736','#15122400',night?'#1c103f6b':'#3f153326');
  for(const side of [-1,1])glow(mid+side*(post-11),top+.29*viewHeight,night?57:36,night?'#ff993461':'#ffcf6740');
  glow(mid+29,desk-12,72,watch?'#699bff44':garden?'#ffec7140':'#ffa03657');
}
