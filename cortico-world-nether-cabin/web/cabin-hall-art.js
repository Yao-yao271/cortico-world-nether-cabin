import {box,disk,glow,sparkle,fir,sin,cos,round,cream,gold} from './cabin-arcade-pixels.js';
import {arcadePainter} from './cabin-arcade-art.js';
import {createArcade} from './cabin-arcade.js';

// The same window is used to frame the attract screen and the real playfield.
// All art coordinates are relative to the centre of a 270-pixel tall room.
export const monitor={left:-44,top:100,width:88,height:44};
export const stride=128;
const ink='#17142d',wood='#48253c',mint='#6dffed',pink='#ff808c';
const colors={
  snowball:['#a6edff','#6089d5','#33416d'],
  fishing:['#68fff2','#228996','#16405c'],
  bakery:['#ffda83','#ee7955','#84394b'],
  paint:['#ffc2ff','#b257bd','#543480'],
  volley:['#ffa787','#d64e65','#772d56'],
  bridge:['#a6caff','#5b64b9','#3a2a68'],
  berries:['#e4f894','#76ae66','#38535b'],
};
export const machines=Object.keys(colors);
const surface=(doc,w,h)=>{
  const a=doc.createElement('canvas');
  a.width=w;a.height=h;
  const c=a.getContext('2d');
  c.imageSmoothingEnabled=false;
  return c;
};
function slab(c,x,y,w,h,r,color){
  box(c,x+r,y,w-2*r,h,color);
  box(c,x,y+r,w,h-2*r,color);
  if(r>1)box(c,x+1,y+1,w-2,h-2,color);
}
function star(c,x,y,s=1){
  const rows=[1,1,2,2,7,7,6,5,4,4,5,5,2];
  for(const [j,w] of rows.entries()){
    box(c,x-w*s,y+(j-6)*s,(w*2+1)*s,s,j<8?gold:'#ef8744');
    if(j<9)box(c,x+(-w+1)*s,y+(j-6)*s,(2*w-1)*s,s,cream);
  }
  for(const dx of [-2,2])box(c,x+dx*s,y-s,s,3*s,'#6a3541');
  box(c,x-s,y+6*s,3*s,s,wood);
}
function windowLight(c,x){
  slab(c,x-47,10,94,107,3,'#27192e');
  slab(c,x-45,12,90,102,3,'#91504a');
  box(c,x-43,14,86,100,'#392442');
  const sky=c.createLinearGradient(0,17,0,87);
  sky.addColorStop(0,'#171c4b');sky.addColorStop(.55,'#475091');sky.addColorStop(1,'#df778c');
  box(c,x-41,16,82,91,sky);
  for(let i=0;i<40;i++)box(c,x-40+i*37%79,18+(i*47)%43,1,1,i%3?'#a0bcff':cream);
  if(x<0){
    glow(c,x+21,35,20,'#9fbeff');
    disk(c,x+21,35,8,cream);disk(c,x+24,32,7,'#323b79');
  }else{
    for(let i=0;i<21;i++)box(c,x+20-i,26+Math.floor(i*.53),1,1,'#94cbff');
    sparkle(c,x,36,2);
  }
  for(let i=-41;i<41;i++){
    const y=57+round(7*sin(i*.13)+4*cos(i*.29+x));
    box(c,x+i,y,1,35,'#3b3765');
    box(c,x+i,y,1,1,'#79649a');
  }
  for(let i=0;i<13;i++)fir(c,x-36+i*6,85,12+i*13%24,'#1f2348');
  box(c,x-2,15,4,90,'#2f1e33');box(c,x-41,47,82,3,'#2f1e33');
  box(c,x,16,1,30,'#59374d');box(c,x-41,49,82,1,'#805068');
  for(const d of [-1,1])for(let i=0;i<16;i++){
    const w=round(25-i*1.1);
    box(c,x+d*40-(d>0?w:0),16+i*3,w,3,i%4?'#813248':'#a04950');
    box(c,x+d*40-(d>0?w:1-w),16+i*3,2,3,'#e57854');
  }
}
function lantern(c,x,y){
  box(c,x-1,-100,2,y+91,ink);
  slab(c,x-5,y-10,11,21,2,wood);
  box(c,x-7,y-8,15,2,'#de8341');box(c,x-7,y+6,15,2,'#b54f3b');
  box(c,x-4,y-6,9,12,'#ff912f');box(c,x-2,y-6,5,12,cream);
  box(c,x,y+10,1,6,'#fe9b4a');box(c,x-1,y+14,3,5,'#ec5e50');
  glow(c,x,y,23,'#ff8f2f');
}
function floor(c,w,h,travel=0){
  box(c,-w,175,w*2,h+100,ink);
  const fraction=travel%1;
  let top=176;
  for(let row=0;top<h+140;row++){
    const depth=7+row*3;
    for(let y=0;y<depth-1;y++){
      const span=32+(top+y-214)*.31;
      const half=Math.ceil(w/span)+4;
      for(let i=-half;i<half;i++){
        const color=(row+i)%2?'#352341':'#4a2e50';
        const left=round((i-4*fraction)*span);
        box(c,left,top+y,round((i+1-4*fraction)*span)-left-1,1,y===0?'#704158':color);
      }
    }
    top+=depth;
  }
  // Inlaid brass border and stepped diamonds along the aisle.
  for(const y of [221,225])box(c,-w,y,w*2,1,'#bc684e');
  for(let x=-32*Math.ceil(w/32)-travel*stride%32;x<w+32;x+=32){
    for(let j=-3;j<=3;j++)box(c,x-6+2*Math.abs(j),223+j,13-4*Math.abs(j),1,'#f8984c');
    box(c,x-2,223,5,1,cream);
  }
}
function room(doc,w,h){
  const c=surface(doc,w,h);
  c.translate(w/2,Math.floor(h/2)-135);
  const edge=Math.ceil(w/2),top=135-Math.floor(h/2);
  box(c,-edge,top,w,180-top,'#281a33');
  for(let j=Math.floor(top/9);j<20;j++){
    for(let i=-edge-28;i<edge;i+=28){
      const x=i+14*(j%2),y=9*j;
      box(c,x,y,27,8,(i+j)%3?'#572e43':'#46293e');
      box(c,x,y,26,1,'#75384b');
      box(c,x+3,y+5,5,1,'#3e223777');
    }
  }
  for(let i=-Math.ceil(edge/208);i<=Math.ceil(edge/208);i++){
    if(i)windowLight(c,Math.sign(i)*(Math.abs(i)*208-54));
    const x=i*208;
    box(c,x-9,top,18,180-top,'#2b192b');box(c,x-7,top,14,180-top,'#643345');
    box(c,x-6,top,2,180-top,'#914344');box(c,x+4,top,2,180-top,'#3a1e31');
    for(const j of [18,57,152])box(c,x-10,j,20,4,'#3f2539');
    if(i)lantern(c,x,51);
  }
  for(const j of [top,0]){
    box(c,-edge,j,w,12,'#2e1a30');box(c,-edge,j+3,w,4,'#773d40');box(c,-edge,j+7,w,1,'#b35c46');
  }
  box(c,-edge,117,w,58,'#351c32');
  for(let i=-edge;i<edge;i+=12)box(c,i,119,10,50,'#553048');
  box(c,-edge,117,w,2,'#a95253');box(c,-edge,171,w,2,'#f56b64');
  for(let i=-edge;i<edge;i++){
    const y=16+Math.abs(round(17*sin((i+4)*Math.PI/104)));
    box(c,i,y,1,2,ink);
    if(i%13===0){
      const a=Math.abs(i/13)%3;
      box(c,i-1,y+1,3,3,ink);disk(c,i,y+5,2,[pink,gold,mint][a]);
      glow(c,i,y+5,9,['#ff4056','#ffb32d','#31ecff'][a]);box(c,i,y+4,1,2,cream);
    }
  }
  for(const d of [-1,1]) {
    lantern(c,d*92,42);
    box(c,d*56-1,top,2,28,ink);
    for(let i=0;i<4;i++){
      const x=d*56-2;
      box(c,x,4*i+3,5,3,'#8a574b');
      box(c,x+1,4*i+3,3,2,'#392539');
    }
  }
  glow(c,0,47,101,'#ed5663');
  for(const [pad,dy,col] of [[6,3,ink],[5,0,wood],[4,0,'#b8574d'],[3,0,gold],[2,0,'#ff8351'],[0,0,'#5f2542']]){
    slab(c,-68-pad,21+dy-pad,136+2*pad,31+pad*2,3,col);
  }
  slab(c,-65,24,130,25,2,'#251b38');
  box(c,-63,25,126,1,'#9c4463');box(c,-63,47,126,1,'#ef6961');
  for(const d of [-1,1]){
    const x=d*68;
    disk(c,x,36,13,'#371d34');disk(c,x,36,11,'#dc653d');disk(c,x,36,10,'#763443');
    glow(c,x,36,17,'#ff9138');star(c,x,36);
  }
  for(let i=-edge;i<edge;i+=6)box(c,i,62,3,1,'#d45b5366');
  floor(c,edge,h);
  return c.canvas;
}

// A screen preview paints the actual scenery with a private fixed source of
// randomness. It never advances physics or consumes a real round's randoms.
function attract(doc,kind){
  const c=surface(doc,360,180);
  const paint=arcadePainter(c.canvas,kind),demo=createArcade(kind,()=>.42);
  return time=>{
    demo.time=time;
    paint(demo,false);
    return c.canvas;
  };
}
function cabinet(doc,kind){
  const c=surface(doc,116,134),[light,mid,dark]=colors[kind];
  const preview=attract(doc,kind);
  c.translate(58,-71);
  slab(c,-50,81,100,122,3,ink);
  slab(c,-48,85,96,113,2,mid);
  box(c,-46,92,92,105,dark);
  box(c,-42,164,84,31,ink);
  box(c,-39,168,78,25,dark);
  box(c,-34,171,68,20,'#140f2b66');
  for(const d of [-1,1]){
    box(c,46*d-2,93,3,102,light);
    box(c,45*d,167,1,28,mid);
    box(c,37*d-7,199,14,4,ink);
    for(let i=0;i<3;i++)box(c,26*d-6,175+4*i,12,2,ink);
    slab(c,10*d-6,171,12,17,1,ink);
    box(c,d*10-4,173,8,8,mid);box(c,d*10-2,174,4,6,ink);
    box(c,d*10-3,183,6,2,light);
  }
  box(c,-43,195,86,2,mid);
  box(c,-40,195,80,1,light);
  // Backlit nameplate, steel rim, glass surround and the two-player deck.
  slab(c,-54,73,108,23,3,ink);
  slab(c,-52,75,104,18,2,mid);
  box(c,-49,75,98,2,light);
  slab(c,-47,78,94,13,1,dark);
  box(c,-45,79,90,11,'#100f2b77');
  for(const d of [-1,1]){
    for(let i=0;i<3;i++)box(c,d*40-3,81+i*3,7,1,i%2?light:mid);
    box(c,d*49-1,79,2,11,light);
  }
  slab(c,-48,94,96,57,2,ink);slab(c,-46,97,92,50,2,'#342944');
  box(c,-45,99,90,46,ink);
  box(c,-41,98,82,1,mid);
  box(c,-40,147,80,1,mid);
  slab(c,-55,150,110,16,2,ink);box(c,-53,152,106,9,mid);
  box(c,-52,161,104,3,dark);box(c,-50,160,100,1,light);
  box(c,-49,153,98,6,dark);
  for(const d of [-1,1]){
    const x=d*34;
    box(c,x-5,156,11,2,ink);box(c,x-1,149,3,8,ink);box(c,x,149,1,6,cream);
    disk(c,x,149,4,ink);disk(c,x,148,3,d<0?pink:mint);box(c,x-1,146,2,2,cream);
    for(let i=0;i<2;i++){
      const u=d*(17+i*7);
      box(c,u-3,155,6,3,ink);box(c,u-2,154,4,2,i?pink:gold);
    }
  }
  let last;
  return (time=0)=>{
    const tick=Math.floor(time*12);
    if(tick!==last){
      last=tick;
      c.drawImage(preview(time),-44,100,88,44);
      for(let j=101;j<144;j+=2)box(c,-44,j,88,1,'#210f271c');
      for(let i=0;i<42;i++){
        box(c,-20-round(i/2),101+i,6,1,'#ffffff25');
        box(c,-11-round(i/2),101+i,2,1,'#ffffff22');
      }
    }
    return c.canvas;
  };
}

export function drawKiosk(canvas,kind){
  canvas.width=124;canvas.height=152;
  const c=canvas.getContext('2d');
  c.drawImage(cabinet(canvas.ownerDocument,kind)(),4,18);
  slab(c,19,24,86,16,2,ink);
  for(let j=0;j<4;j++)for(const d of [-1,1])box(c,60+d*(18+j*5),28+j,5,3,[gold,pink,'#c291ff',mint][j]);
  glow(c,62,27,26,'#f48e42');star(c,62,26,2);
}

function token(c,d,t){
  const k=Math.min(1,Math.max(0,(t-(d>0?.2:0))/.63));
  const x=round(d*(38-28*k)),y=round(161+15*k-46*4*k*(1-k));
  if(k>0 && k<1){
    const r=round(1+3*Math.abs(cos(k*8)));
    glow(c,x,y,11,'#ffc641');
    disk(c,x,y,6,wood,(r+1)/6);disk(c,x,y,5,gold,r/5);
    box(c,x-r+1,y-2,1,4,cream);box(c,x,y-3,1,7,'#c76728');
    if(r===4)sparkle(c,x+3,y-3,2);
  }
  if(k===1){
    glow(c,x,y,13,d>0?mint:'#ffbf42');
    box(c,x-2,y-2,4,6,cream);
    for(let i=0;i<4;i++)sparkle(c,x+sin(i*2+t*6)*9,y-8-i*2,1);
  }
}

export function hallPainter(canvas){
  const doc=canvas.ownerDocument,c=canvas.getContext('2d',{alpha:false}),cases=new Map();
  let back;
  return ({w,h,mid,offset},positions,time,coins,quiet,travel)=>{
    if(!back || w!==canvas.width || h!==canvas.height){
      canvas.width=w;canvas.height=h;
      c.imageSmoothingEnabled=false;
      back=room(doc,w,h);
    }
    c.drawImage(back,0,0);
    c.save();
    c.translate(mid,offset);
    if(travel%1)floor(c,mid,h,travel);
    const tick=Math.floor(time*5);
    for(let i=0;i<19;i++)for(const y of [19,53]){
      const x=(i-9)*6;
      box(c,x-1,y-1,3,3,(i+tick+(y===19?0:1))%3?gold:cream);
      if((i+tick)%3===0)glow(c,x,y,5,'#ff913c');
    }
    for(let i=0;i<22;i++){
      const x=(i*131%461)-230,y=23+i*13%54+sin(i+time)*3;
      if(sin(time*1.8+i*25)>.5)sparkle(c,x,y,1);
    }
    for(const {kind,x} of positions){
      if(Math.abs(x)>mid+59)continue;
      if(!cases.has(kind))cases.set(kind,cabinet(doc,kind));
      const [light,midTone]=colors[kind],active=Math.max(0,1-Math.abs(x)/stride);
      c.save();c.translate(x,0);
      box(c,-54,197,108,7,'#160f29ad');box(c,-47,203,94,3,'#18152b66');
      for(let i=0;i<15;i++){
        const length=76+round(sin(i*3+time)*6);
        box(c,-length/2,201+i,length,1,midTone+(i<5?'60':'31'));
      }
      if(active>.04){
        c.globalAlpha=active;
        glow(c,0,112,86,midTone);glow(c,0,196,54,midTone);
        for(const d of [-1,1]){
          box(c,52*d-1,94,2,98,light);
          for(let i=0;i<8;i++)box(c,d*52-1,98+i*12+(tick%12),2,2,cream);
        }
        c.globalAlpha=1;
      }
      c.drawImage(cases.get(kind)(active>.9?time:0),-58,71);
      if(active<1){
        c.globalAlpha=.22*(1-active);
        slab(c,-54,73,108,129,3,ink);
        c.globalAlpha=1;
      }
      for(const d of [-1,1]){
        const on=coins>=(d>0?.83:.63) && active===1;
        box(c,d*5-2,154,4,3,on?cream:active>.7 && tick%4<2?light:midTone);
        if(coins && active===1 && !quiet)token(c,d,coins);
      }
      if(active>.96){
        const y=round(64+sin(time*4)*1.5);
        for(let j=0;j<5;j++)box(c,j-5,y+j,11-2*j,1,j<2?cream:gold);
        for(const d of [-1,1]){
          sparkle(c,53*d,76+sin(time*2)*2,2);
        }
      }
      c.restore();
    }
    c.restore();
  };
}
