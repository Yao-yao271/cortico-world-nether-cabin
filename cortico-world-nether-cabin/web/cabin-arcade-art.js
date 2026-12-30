// Draw at half the simulation resolution, with whole-pixel edges. The
// landscapes are painted once per visit. Sprites and light move separately.
import {ink,cream,gold,night,round,sin,cos,box,disk,glow,sky,sparkle,cloud,hill,fir} from './cabin-arcade-pixels.js';
import {arcadeScenes} from './cabin-arcade-scenes.js';
function roof(c,x,y,k){
  box(c,x-6*k,y-10*k,k*12,10*k,'#985075');
  box(c,x-1*k,y-18*k,k,9*k,'#703d69');
  for(let i=0;i<5;i++)box(c,x-(2+i*2)*k,y-(14-i)*k,(4+i*4)*k,k,'#623963');
  for(let i=-4;i<=4;i+=4)box(c,x+i*k,y-8*k,k,4*k,'#ffcb87');
  box(c,x-9*k,y-3*k,18*k,k,'#73365c');
}
function coast(c){
  sky(c,'#7a6abb','#ff9583','#ffe595');
  glow(c,242,64,69,'#ffdb80');
  disk(c,242,64,24,'#fff0a6');
  disk(c,242,62,21,'#ffface');
  cloud(c,221,77,1.2,'#fff0ac','#ffbf7a');
  cloud(c,18,55,1.75,'#ffdfb7','#faab9f');
  cloud(c,284,37,1,'#fbb6bf','#e391ad');
  cloud(c,156,39,.72,'#ffcfb4','#f7a5a6');
  hill(c,97,19,2,'#d97486','#ffb987');
  hill(c,109,14,1,'#b4597e','#e88677');
  roof(c,48,95,1.55);roof(c,28,107,.9);roof(c,314,106,1);
  for(let i=0;i<44;i++){
    const x=i*8.6;
    if(x<112||x>269)fir(c,x,117,10+(i*17%24),'#94507a');
  }
  box(c,0,113,360,37,'#93619a');
  box(c,0,113,360,5,'#f58783');
  for(let i=0;i<100;i++){
    const y=i*7%29,x=i*127%360;
    box(c,x,114+y,2+i%13,1,Math.abs(x-236)<16+y?'#ffd37e':i%2?'#b86c95':'#e88a96');
  }
  for(let x=0;x<360;x+=36){
    box(c,x,134,360,2,'#7d4466');box(c,x+9,129,4,22,ink);
    box(c,x+10,130,1,14,'#ca6967');box(c,x+8,129,6,2,'#ffcc7f');
  }
  for(let x=0;x<360;x+=16){
    box(c,x,149,16,31,'#572d4b');
    box(c,x,151,15,16,x%32?'#a95751':'#b7614a');
    box(c,x,151,15,4,'#f3955d');box(c,x,155,15,1,'#fdb264');
    box(c,x+1,161,3,2,'#854144');box(c,x+10,158,5,1,'#dc7559');
    box(c,x+8,165,1,1,'#733645');box(c,x+1,169,14,10,'#71334a');
    box(c,x+2,170,13,2,'#884555');
  }
  box(c,0,149,360,2,'#ffe09a');
  box(c,0,174,360,6,'#44233f');
  for(let x=0;x<360;x+=8) {
    const d=Math.min(x,360-x);
    if(d>96)continue;
    const y=8+d*.265;
    box(c,x,y,9,1,'#684269');
    if(x%16)continue;
    for(let j=0;j<5;j++)box(c,x+j/2,y+j+1,7-j,1,x%32?'#ffca5b':'#ff7464');
  }
}
function gorge(c){
  sky(c,'#212154','#41519b','#60ded1');
  for(let i=0;i<64;i++)box(c,i*127%359,i*23%75,1,1,i%2?'#b4eaf4':'#8c8fd6');
  glow(c,225,39,47,'#fdf6af');
  disk(c,225,39,17,'#ffedb0');disk(c,224,38,15,'#fff8d8');
  cloud(c,185,55,1.08,'#7997c5','#5981ae');
  hill(c,94,21,.5,'#415e96','#657db3');
  for(let i=0;i<58;i++)fir(c,i*7,128,22+i*31%30,'#2d507a');
  for(const [x,w,y] of [[0,86,44],[71,58,80],[116,75,105],[252,56,96],[294,70,55]]){
    box(c,x,y,w,140,'#233456');
    for(let k=0;k<w;k+=7){
      box(c,x+k,y-2+(k*7%6),6,22+(k%15),'#304c6a');
      box(c,x+k,y-5+(k*7%6),8,6,'#307169');
      box(c,x+k,y-6+(k*7%6),8,2,'#439a86');
      if(k%3)fir(c,x+k,y,21+k%19,'#193658');
      else box(c,x+k,y,2,19+k%14,'#24565e');
    }
  }
  for(const [x,w,y] of [[35,12,44],[170,10,105],[265,6,95],[298,17,54]]){
    box(c,x,y,w,180-y,'#277498');
    box(c,x+1,y,w*.47,180-y,'#53b4c1');
    box(c,x+2,y,2,180-y,'#88dece');
    box(c,x-1,y,w+2,2,'#c1fcdb');
  }
  box(c,0,141,360,39,'#1a4f71');
  for(let i=0;i<76;i++)box(c,i*109%360,142+i*7%38,i%14+3,1,i%4?'#30749b':'#57b1bb');
  for(let i=0;i<12;i++){
    for(const x of [i*6,359-i*5]){
      const h=round(41-i*3+6*sin(i*3.7));
      box(c,x,0,1,h,'#172844');
      for(let y=1;y<h;y+=5)box(c,x-1+(y%2)*2,y,2,4,y%2?'#244965':'#196466');
    }
  }
}
function leaves(c,x,y,r){
  disk(c,x,y,r,'#27664b',1.25);
  disk(c,x-2,y-4,r-2,'#49964c',1.22);
  disk(c,x-3,y-6,r-4,'#7eba47',1.16);
  for(let i=0;i<r;i++){
    const dx=x+sin(i*4)*r*.8,dy=y+cos(i*9)*r*.66;
    box(c,dx,dy,3,2,i%2?'#9aca51':'#5ca342');
  }
}
function orchard(c){
  sky(c,'#4dbfd0','#b6ebda','#fff7b7');
  glow(c,88,45,47,'#ffff9b');
  disk(c,88,45,18,'#fffac5');
  cloud(c,51,59,1.32,'#fffde0','#def3cb');
  cloud(c,223,46,1.24,'#fffde0','#def3cb');
  cloud(c,139,37,.82,'#f9ffe3','#bceadd');
  hill(c,88,18,.9,'#6fbbb0','#a7dba7');
  hill(c,105,20,4,'#6db264','#acdb74');
  // The little jam house on the far hill.
  box(c,206,91,38,27,'#ac6140');box(c,208,92,34,26,'#ffe498');
  box(c,237,75,5,15,'#76494d');
  for(let j=0;j<9;j++){
    box(c,220-j*2,76+j*2,10+j*4,2,'#914147');
    box(c,221-j*2,75+j*2,8+j*4,2,'#e76140');
  }
  box(c,203,92,44,2,'#813f3f');box(c,221,100,9,17,'#905348');
  for(const x of [211,233]){box(c,x,99,6,8,'#a4543e');box(c,x+1,100,4,6,'#f89f53');}
  hill(c,120,6,0,'#b5d863','#deee7b');
  for(let i=0;i<12;i++) {
    const x=i*30;
    if(x<142 || x>247)leaves(c,x,111,12+i%4);
  }
  for(const x of [3,350]){
    box(c,x,31,8,120,'#693e38');box(c,x+1,35,4,111,'#9b6040');
    for(let j=0;j<6;j++)leaves(c,x+sin(5*j)*16,18+j*10,22-j);
  }
  for(let i=0;i<18;i++)leaves(c,i*23,-6+sin(i*1.9)*5,15);
  for(let x=0;x<360;x+=18){
    box(c,x,137,18,3,'#9a5d3c');box(c,x,137,18,1,'#ffd598');
    box(c,x,131,4,20,'#905c3e');box(c,x+1,131,3,18,'#ebae6c');
    box(c,x+1,130,2,1,'#ffecb5');
  }
  box(c,0,149,360,31,'#775242');box(c,0,149,360,11,'#4e9345');
  for(let i=0;i<82;i++){
    const x=i*37%360;
    box(c,x,147-i%5,3,7+i%4,'#589839');box(c,x-2,147,6,5,'#89c84d');
    box(c,x,161+i%14,4,2,i%2?'#97583c':'#ab7145');
    if(i%3===0){disk(c,x,144-i%5,2,i%2?'#ff8d71':'#fffdd3');box(c,x,144-i%5,1,1,'#ffbf2f');}
  }
  box(c,0,149,360,2,'#e6f98c');box(c,0,151,360,3,'#9cce3f');
  for(let i=0;i<72;i++)box(c,i*5,154,4,i*13%10,'#67993d');
}
function drawCourt(c,g,t){
  const b=g.ball,x=b.x/2,y=b.y/2;
  for(let i=0;i<3;i++) {
    const bx=120+i*12+sin(t*.4)*14,by=65-i*5+2*sin(t*3+i);
    box(c,bx,by,2,1,'#854673');box(c,bx+3,by-1,2,1,'#854673');box(c,bx+2,by+1,1,1,'#854673');
  }
  for(let j=0;j<6;j++){
    box(c,176,100+j*8,8,7,j%2?'#ec5a58':'#fff1d3');
    box(c,182,100+j*8,2,7,'#62376166');
  }
  box(c,175,99,1,50,ink);box(c,184,99,1,50,ink);
  box(c,174,98,12,4,ink);box(c,175,98,10,2,cream);
  box(c,172,147,16,5,ink);box(c,174,147,12,2,gold);
  const d=round(3+y/36);
  box(c,x-d,149,d*2,1,'#4e234883');
  if(t)for(const [i,p] of b.trail.entries()){
    const r=1+Math.floor(i/2);
    box(c,p.x/2-r,p.y/2-r,r*2,r*2,'#fff8b2'+(35+i*9).toString(16));
  }
  glow(c,x,y,15,'#ffdd58');
  disk(c,x,y,8,ink);disk(c,x,y,7,'#ee8639');disk(c,x,y-1,6,'#ffeb7b');
  for(let j=0;j<3;j++)for(let i=0;i<7;i++){
    const a=b.spin+j*Math.PI*2/3+i*.15;
    box(c,x+cos(a)*i-1,y+sin(a)*i-1,2,2,j===1?'#377697':'#db5741');
  }
  box(c,x-4,y-4,3,2,'#ffffff');
}
function drawBridge(c,g,t){
  for(let i=0;i<18;i++){
    const x=(i*97+6*sin(i+t)+360)%360,y=22+i*33%133+4*sin(t*1.7+i);
    if(sin(i*5+t*2)>-.25) {glow(c,x,y,4,'#b5ff95');box(c,x,y,1,1,'#ceff91');}
  }
  for(const [i,p] of g.players.entries()){
    const y=p.ground/2;
    const tone=i?'#70f9de':'#ffcc65';
    for(let j=-1;j<25;j++){
      const x=j*16-round(g.scroll/2)%16;
      box(c,x,y,16,10,night);box(c,x,y+1,15,6,j%2?'#85464a':'#a85a48');
      box(c,x,y+1,15,1,'#ffbb69');box(c,x+1,y+4,3,2,'#542e49');
    }
    for(let j=-1;j<7;j++){
      const x=j*80-round(g.scroll/2)%80;
      box(c,x,y-26,4,42,ink);box(c,x+1,y-26,2,39,'#794754');
      box(c,x-1,y-25,6,2,tone);
      for(let k=0;k<40;k++){
        const offset=8*sin(k/40*Math.PI);
        box(c,x+2*k,y-20+offset,2,2,'#9b6363');
        box(c,x+2*k,y+9+offset*.5,2,1,'#573857');
      }
    }
    const orb=g.objects[i];
    if(orb.finished || orb.x>759)continue;
    const x=orb.x/2,h=orb.y/2;
    if(orb.high){
      box(c,x-1,h+12,3,12,tone);
      for(let k=0;k<6;k++)box(c,x-k,h+12+k,1+2*k,1,tone);
    }
    glow(c,x,h,20,tone);
    box(c,x-1,h-14,2,28,'#ffbe6d');
    box(c,x-5,h-10,10,20,ink);
    box(c,x-4,h-10,8,1,'#ffb055');box(c,x-4,h+9,8,1,'#ffb055');
    disk(c,x,h,8,'#603447',1.18);disk(c,x,h,7,i?'#299995':'#df5835',1.1);
    disk(c,x,h,7,tone,.65);sparkle(c,x,h,3);
  }
}
function drawBerry(c,x,y,type){
  if(type==='thorn'){
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      for(let k=0;k<4;k++){
        const r=4-k;
        box(c,x+cos(a)*(5+k)-r/2,y+sin(a)*(5+k)-r/2,r,r,'#302047');
      }
    }
    disk(c,x,y,6,'#362148');disk(c,x,y,5,'#7c3d99');disk(c,x,y+1,4,'#46276a');
    box(c,x-3,y-1,2,2,'#ff9aae');box(c,x+1,y-1,2,2,'#ff9aae');
    return;
  }
  const rare=type==='gold';
  if(rare)glow(c,x,y,15,'#fff852');
  for(let i=0;i<6;i++){
    const w=i===0?5:8-i;
    box(c,x-w-1,y-6+i*2,w*2+2,4,'#653338');
  }
  for(let i=0;i<6;i++){
    const w=i===0?5:8-i;
    box(c,x-w,y-5+i*2,w*2,2,rare?'#ee7c1e':'#c62443');
    box(c,x-w,y-5+i*2,w*2-2,2,rare?'#ffd82e':'#fc5357');
  }
  box(c,x-1,y-9,2,6,'#235a37');box(c,x-5,y-7,10,3,'#1c6f46');
  box(c,x-4,y-7,7,2,'#89cd35');
  if(rare)sparkle(c,x-1,y+1,3);
  else for(const [a,b] of [[-4,-2],[-2,2],[2,0],[0,4]])box(c,x+a,y+b,1,2,cream);
}
function drawOrchard(c,g,t){
  for(let i=0;i<12;i++){
    const x=100+i*9+sin(t*2+i)*6,y=72+i*21%55+3*cos(t*3+i*2);
    box(c,x,y,2,1,'#ffffae');
  }
  for(const o of g.objects)drawBerry(c,o.x/2,o.y/2,o.type);
  for(const [i,p] of g.players.entries()){
    const x=p.x/2, y=p.y/2-36;
    if(p.dash)for(let j=0;j<4;j++)box(c,x-p.face*12-(p.face>0?15:0),y+11+j*6,14,1,cream);
    box(c,x-15,y-2,30,5,ink);box(c,x-12,y+3,24,4,ink);
    box(c,x-14,y-1,28,2,i?'#7dffee':'#ffd558');
    box(c,x-11,y+1,22,5,'#b65c30');
    for(let k=0;k<5;k++)box(c,x-10+4*k,y+2,2,3,'#ffc656');
    if(p.cool>0)box(c,x-10,y+4,20*p.cool/1.12,1,cream);
  }
}
function effects(c,g,reduced){
  for(const fx of g.effects){
    const k=fx.age/.68,x=fx.x/2,y=fx.y/2;
    c.globalAlpha=Math.min(1,(1-k)*2);
    const tone=fx.tone==='miss'?'#ff7386':fx.tone==='link'?'#65ffe1':cream;
    if(!reduced)for(let j=0;j<8;j++){
      const a=j*Math.PI/4,d=5+16*k;
      box(c,x+cos(a)*d,y+sin(a)*d+11*k*k,2,2,j%2?tone:gold);
    }
    if(fx.text){
      c.font='900 11px "Microsoft YaHei UI",sans-serif';
      c.lineWidth=2;c.strokeStyle=ink;c.textAlign='center';c.fillStyle=tone;
      const h=round(Math.max(13,y-7-(reduced?0:12*k)));
      c.strokeText(fx.text,round(x),h);c.fillText(fx.text,round(x),h);
    }
  }
  c.globalAlpha=1;
}
export function arcadePainter(canvas,kind) {
  const scene=canvas.ownerDocument.createElement('canvas');
  scene.width=360;scene.height=180;
  const [back,draw]=arcadeScenes[kind] || ({volley:[coast,drawCourt],bridge:[gorge,drawBridge],berries:[orchard,drawOrchard]})[kind];
  back(scene.getContext('2d'));
  const c=canvas.getContext('2d',{alpha:false});
  c.imageSmoothingEnabled=false;
  c.setTransform(canvas.width/360,0,0,canvas.height/180,0,0);
  return (g,reduced)=>{
    c.drawImage(scene,0,0);
    for(const p of g.players){
      if(p.switching)continue;
      const r=round(15-(p.ground-p.y)*.09),x=p.x/2,y=p.ground/2;
      box(c,x-r,y-1,r*2,3,'#31143455');box(c,x-r*.7,y,1.4*r,1,'#2a182e66');
    }
    draw(c,g,reduced?0:g.time);
    effects(c,g,reduced);
  };
}
