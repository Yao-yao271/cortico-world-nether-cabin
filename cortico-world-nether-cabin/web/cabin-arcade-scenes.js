// Pixel backdrops are cached per visit. Dynamic objects use the same
// positions and time as their collision tests in cabin-arcade-games.
import {ink,night,cream,gold,round,sin,cos,box,disk,glow,sky,sparkle,cloud,hill,fir} from './cabin-arcade-pixels.js';
import {snowArc,bins,ovens,bakeWindow,bakeDuration,flight,paintX} from './cabin-arcade-games.js';
import {PAINT_COLS,CAKE_ORDERS} from './cabin-parlor-data.js';

const mint='#79f6d2',peach='#ff8667',snow='#f4fcff',berry='#ce4368';
const colors=[gold,mint];
function line(c,x,y,x2,y2,tone,w=1){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-x2),Math.abs(y-y2))));
  for(let k=0;k<=n;k++)box(c,x+(x2-x)*k/n,y+(y2-y)*k/n,w,w,tone);
}
function frames(c,x,y,w,h,inside,trim){
  box(c,x-2,y,w+4,h,ink);box(c,x,y-2,w,h+4,ink);
  box(c,x-1,y,w+2,h,trim);box(c,x,y-1,w,h+2,trim);
  box(c,x,y,w,h,inside);
}
function alpine(c){
  sky(c,'#365eb2','#94d9ee','#ffe5e2');
  glow(c,260,45,58,'#fff3ce');disk(c,260,45,17,'#fff6de');
  cloud(c,235,55,.9,'#fff1e8','#ecd6e6');
  cloud(c,37,43,1.05,'#caf1ff','#9dd6ee');
  cloud(c,129,57,.8,'#ffe9eb','#c5d2ed');
  for(const [x,y,w] of [[90,53,80],[178,32,95],[298,42,95],[25,71,67],[231,63,84],[121,68,68]]){
    for(let dx=-w;dx<=w;dx+=2){
      const dy=Math.abs(dx)*.84+sin(dx*.45)*1.5;
      const top=y+dy;
      box(c,x+dx,top,2,175-top,dx<0?'#828ac7':'#6777b1');
      if(dy<29+sin(dx*.18)*7+cos(dx*.37)*5){
        box(c,x+dx,top,2,29+sin(dx*.18)*7+cos(dx*.37)*5-dy,dx<0?snow:'#c3dcef');
      }
    }
  }
  hill(c,108,13,.4,'#41699a','#9bc3db');
  for(let i=0;i<68;i++)fir(c,i*5.5,128-i%8,14+i*13%21,i%3?'#344677':'#586aa2');
  for(const [x,y] of [[55,113],[94,121],[238,121],[279,108]]){
    box(c,x-14,y-16,29,17,'#874459');
    box(c,x-11,y-31,4,16,'#643248');
    for(let j=0;j<10;j++){
      box(c,x-2*j-2,y+j-24,4+j*4,3,'#833f58');
      box(c,x-2*j-1,y+j-26,2+j*4,3,snow);
    }
    for(const off of [-10,5]){
      box(c,x+off,y-11,6,7,'#ff9360');box(c,x+off+1,y-10,4,5,'#fff097');
      glow(c,x+off+3,y-7,9,'#ffad51');
    }
    box(c,x-2,y-8,4,9,'#532c50');
  }
  for(const x of [4,16,28,110,206,317,330,346,354]){
    const y=134-x%15,h=28+x%27;
    fir(c,x,y,h,'#234574');
    for(let j=0;j<5;j++)box(c,x-h*(j+1)/25,y-h+h*j*.155,2*h*(j+1)/25,2,'#b5e7f7');
  }
  hill(c,126,8,2.8,'#99badd','#fcffff');
  for(let j=0;j<46;j++)box(c,j*113%355,133+j*7%15,3+j%7,1,'#b6ecff');
  box(c,0,148,360,32,'#7da6da');
  box(c,0,148,360,10,snow);box(c,0,152,360,4,'#c2edff');
  for(let i=0;i<45;i++){
    box(c,i*8,156,8,4+(i*7)%9,'#c7e4ff');
    box(c,i*8+1,164,2,(i*5)%12,'#99ccef');
    box(c,i*31%360,169+i%11,3,2,'#527fc0');
  }
  // Cable car line.
  line(c,0,9,183,40,'#445681');line(c,182,40,360,13,'#445681');
}
function car(c,x,y,tone){
  box(c,x-1,y,2,6,night);
  frames(c,x-7,y+6,14,10,tone,snow);
  for(const a of [-6,1]){box(c,x+a,y+7,5,5,night);box(c,x+a+1,y+7,2,3,'#83d6f1');}
}
function drawSnow(c,g,t){
  const d=(t*6)%400;
  for(let i=0;i<3;i++){
    const x=(d+i*135)%400-20;
    car(c,x,x<182?9+x*31/183:40-(x-182)*27/178,i%2?'#e75860':'#f79548');
  }
  for(let i=0;i<80;i++){
    const z=i%3+1, y=(i*43+t*(6+z*4))%148;
    const x=(i*137+g.wind*y*.004+sin(t+i)*3+360)%360;
    box(c,x,y,z>2?2:1,1,snow);
  }
  const dir=g.wind>0?1:-1;
  frames(c,162,7,36,12,'#395079','#86cfee');
  const n=Math.min(12,3+Math.floor(Math.abs(g.wind)*.11));
  box(c,167,12,26,2,'#21375a');
  for(let i=0;i<n;i++)box(c,180+dir*i,12,1,2,gold);
  for(let j=0;j<4;j++)box(c,180+dir*(n-j),12-j,1,j*2+2,cream);
  for(const [i,p] of g.players.entries()){
    const x=p.x/2,y=p.y/2;
    if(p.charge){
      for(let j=1;j<=12;j++){
        const pos=snowArc(p,i,p.power,g.wind,j/12);
        box(c,pos.x/2-1,pos.y/2-1,3,3,'#33396195');
        box(c,pos.x/2,pos.y/2,2,2,cream);
      }
      frames(c,x-15,y-46,30,4,night,'#f2f8ff');
      box(c,x-15,y-46,30*p.power,4,colors[i]);
      disk(c,x+(i?-1:1)*14,y-19,round(3+3*p.power),snow);
    }else if(p.cool>0){
      box(c,x-12,y+4,24,2,'#5373a2');
      box(c,x-12,y+4,24*(1-p.cool/1.28),2,'#d6f7fc');
    }
    if(p.flash)for(let j=0;j<5;j++){
      sparkle(c,x+cos(j*1.25)*18,y-16+sin(j*1.25)*19,2,snow);
    }
  }
  for(const b of g.objects){
    const x=b.x/2,y=b.y/2;
    for(let j=1;j<=4;j++){
      const pos=snowArc(b.origin,b.i,b.power,b.wind,Math.max(0,b.t-.017*j));
      disk(c,pos.x/2,pos.y/2,5-j,'#eefaff80');
    }
    disk(c,x,y,6,'#4469ab');disk(c,x,y,5,'#abe5fa');disk(c,x-1,y-1,4,snow);
  }
}
function bay(c){
  sky(c,'#192453','#765794','#eeb1a5');
  for(let i=0;i<74;i++)box(c,i*37%360,i*23%39,1,1,i%2?'#a2bfea':'#ffea89');
  glow(c,182,25,45,'#ffc488');disk(c,182,25,14,'#ffe8a0');disk(c,181,24,12,cream);
  for(let i=0;i<41;i++){
    const x=i*9;
    const h=round(12+9*cos(i*.29)+4*sin(i*.7));
    box(c,x,53-h,9,h+8,'#434377');
    box(c,x,60-h,9,h+5,'#322f5b');
  }
  for(let j=0;j<4;j++)box(c,305-5*j,40+j*3,20+10*j,4,j?'#29254e':'#534371');
  box(c,310,16,9,25,cream);box(c,310,23,9,5,berry);box(c,310,33,9,6,berry);
  box(c,313,37,3,4,ink);box(c,314,19,2,2,night);box(c,314,30,2,2,night);
  box(c,308,14,13,3,'#401f43');box(c,310,9,9,5,gold);box(c,309,8,11,2,berry);
  glow(c,314,12,14,'#ffdd69');
  const water=c.createLinearGradient(0,51,0,180);
  water.addColorStop(0,'#43bcc9');water.addColorStop(.32,'#2386ab');
  water.addColorStop(.74,'#235884');water.addColorStop(1,'#192956');
  box(c,0,51,360,129,water);
  for(let x=0;x<360;x+=29)for(let j=0;j<61;j++){
    box(c,x-j*.38,52+j,3+j*.2,1,'#b1ffea0d');
  }
  box(c,0,51,360,2,'#91efd4');
  for(let i=0;i<92;i++){
    const x=i*101%360;
    box(c,x,52+i%11,4+i%12,1,Math.abs(x-180)<18?'#fff0a5':'#70d4d9');
  }
  for(let i=0;i<22;i++){
    const x=i*17;
    for(let j=0;j<23;j++){
      const h=sin(i*2)*6+12;
      if(j<h)box(c,x+sin(j*.42+i)*2,177-j,2,2,i%2?'#1f7576':'#348784');
    }
    disk(c,x+9,178,6+i%4,i%3?'#223058':'#293f64',1.55);
    if(i%4===0){
      for(let j=-1;j<2;j++){
        line(c,x,174,x+5*j,164-2*j,'#df6480',2);
        box(c,x+5*j-1,162-2*j,4,3,'#ffab87');
      }
    }
  }
}
function seaLife(c,x,y,f,t){
  const v=f.vx>0?1:-1;
  if(f.type==='jelly'){
    glow(c,x,y,13,'#fba6f6');
    disk(c,x,y-2,6,'#632d7c',1.25);disk(c,x,y-3,5,'#dc70d7',1.22);
    for(let j=-1;j<2;j++)for(let k=0;k<7;k++)box(c,x+4*j+sin(k+t*5)*1.5,y+2+k,1,2,'#f8aaef');
    box(c,x-4,y-5,4,1,'#ffcefc');box(c,x-7,y+1,14,2,'#ffaada');
    box(c,x-2,y-2,1,2,night);box(c,x+2,y-2,1,2,night);
    return;
  }
  const rare=f.type==='gold',shade=rare?'#d97539':'#28528c',tone=rare?'#ffc638':'#67e3e0';
  if(rare)glow(c,x,y,15,gold);
  for(let j=0;j<6;j++)box(c,x-(6+j)*v,y-j+sin(t*7+f.phase)*1.7,1,j*2+1,tone);
  disk(c,x,y,6,night,1.45);disk(c,x,y,5,shade,1.5);disk(c,x,y-1,4,tone,1.72);
  box(c,x-2*v,y-3,2,6,rare?'#fff176':'#c7feff');
  box(c,x+3*v-1,y-3,3,3,cream);box(c,x+3*v,y-3,2,2,night);
  if(rare)sparkle(c,x-5,y-7,2);
}
function drawBay(c,g,t){
  for(let i=0;i<27;i++){
    const x=i*83%360+2*sin(t+i),y=173-(t*(7+i%6)+i*17)%108;
    box(c,x,y,2,1,'#95f1f5a1');box(c,x+1,y-1,1,1,'#8fe4f681');
  }
  for(const f of g.objects)if(!f.hooked)seaLife(c,f.x/2,f.y/2,f,t);
  for(const [i,p] of g.players.entries()){
    const x=p.x/2,y=p.y/2,h=p.hook,sign=i?-1:1;
    const top=x+sign*24;
    line(c,x+sign*9,y-10,top,y-23,ink,2);
    line(c,top,y-23,h.x/2,h.y/2-2,'#fffed7');
    if(h.catch)seaLife(c,h.x/2,h.y/2+3,h.catch,t);
    for(let j=0;j<9;j++){
      box(c,x-24+j,y+j,48-2*j,1,j===0?cream:j===1||j===6?colors[i]:j>6?'#362345':'#9f5845');
    }
    for(const a of [-11,0,11])box(c,x+a-1,y+3,3,2,'#f3bf67');
    box(c,h.x/2-1,h.y/2-3,2,5,cream);box(c,h.x/2-2,h.y/2-4,4,2,peach);
    if(!h.catch)box(c,h.x/2-3,h.y/2+1,4,1,cream);
    if(p.cool>0){
      box(c,x-11,y+10,22,2,night);box(c,x-11,y+10,22*Math.min(1,p.cool/.62),2,p.cool>.62?'#ed97ec':colors[i]);
    }
  }
}

const frosting=['#ff6a83','#ffad3b','#8d4944'];
function ingredient(c,x,y,k){
  const tone=frosting[k];
  if(k===0){
    for(let i=0;i<5;i++)box(c,x-6+i,y-4+i*2,13-2*i,3,i===4?berry:tone);
    for(const [a,b] of [[-3,-2],[2,-1],[0,2]])box(c,x+a,y+b,1,2,cream);
    box(c,x-4,y-5,9,2,'#5fb35f');box(c,x,y-7,2,4,'#a1d657');
  }else if(k===1){
    for(const d of [-4,4,0]){
      disk(c,x+d,y+1,5,'#dd612f',.73);disk(c,x+d-1,y,4,tone,.65);
    }
    box(c,x,y-7,2,4,'#69944b');box(c,x+1,y-7,3,2,'#a9ce50');
  }else{
    box(c,x-6,y-6,13,13,'#562c37');
    for(const a of [-5,1])for(const b of [-5,1]){
      box(c,x+a,y+b,5,5,tone);box(c,x+a,y+b,4,1,'#df9373');
    }
    box(c,x-6,y+2,13,5,'#e84a5b');box(c,x-6,y+2,13,1,cream);
  }
}
function pastry(c,x,y,k){
  box(c,x-12,y+5,25,2,cream);box(c,x-9,y+7,19,1,'#f19480');
  box(c,x-8,y-3,17,8,'#ffc464');box(c,x-8,y+1,17,2,frosting[k]);
  box(c,x-9,y-5,19,3,cream);
  for(const a of [-7,0,7])disk(c,x+a,y-3,2,cream);
  disk(c,x+1,y-7,3,frosting[k]);box(c,x-2,y-11,3,2,'#86c860');
}
function kitchen(c){
  sky(c,'#ec835c','#fee295','#fbb874');
  for(let y=0;y<155;y+=9)for(let x=-(y%2)*10;x<360;x+=20){
    box(c,x,y,19,8,['#c66a52','#d47653','#b95e49'][Math.abs(x/10+y)%3]);
    box(c,x+1,y+1,16,1,'#dc865b');
  }
  for(const x of [63,297]){
    for(let j=0;j<2;j++){
      const r=38-j*6;
      disk(c,x,63,r,j?'#ffde96':'#843e43');box(c,x-r,63,2*r+1,46,j?'#ffda8a':'#843e43');
    }
    glow(c,x,66,55,'#fff9b3');disk(c,x+14,57,11,'#fff6c6');
    for(let i=-29;i<=29;i+=5)disk(c,x+i,87+6*sin(i*.24+x),8,'#f3a263');
    for(const a of [-16,0,16])box(c,x+a-1,36+(a?5:0),3,62,'#a85242');
    for(const y of [58,80])box(c,x-32,y,65,4,'#a85242');
    frames(c,x-38,99,76,4,'#9d4240','#ffbe63');
  }
  for(const x of [110,204]){
    for(const y of [50,83]){
      box(c,x,y,47,5,'#793342');box(c,x,y,47,2,'#ffbf63');
      for(let j=0;j<3;j++){
        const a=x+4+14*j;
        if(y===83){
          disk(c,a+5,y-4,5,'#9b4139',1.2);
          disk(c,a+5,y-5,5,'#f6a342',1.2);
          for(const d of [2,6])line(c,a+d,y-8,a+d+2,y-5,'#ffe586',2);
        }else{
          box(c,a,y-11,10,11,'#fecc99');box(c,a+1,y-8,8,8,frosting[j]);
          box(c,a+1,y-13,8,3,'#823845');box(c,a+2,y-9,1,6,cream);
        }
      }
    }
  }
  for(let x=0;x<360;x+=12){
    const col=x%24?'#fff0bf':'#ec5261';
    disk(c,x+6,13,6,'#913946');disk(c,x+6,11,6,col);box(c,x,0,12,12,col);
  }
  for(const x of [13,113,247,347]){
    box(c,x,0,1,26,'#693642');disk(c,x,29,5,cream);
    box(c,x-6,23,13,5,'#873842');box(c,x-4,21,9,4,'#a6453c');
    glow(c,x,31,20,'#ffdf67');
  }
  box(c,0,109,360,45,'#ae533f');box(c,0,110,360,3,'#ffaf59');
  for(let x=1;x<360;x+=12)box(c,x,114,10,36,'#974542');
  for(let y=150;y<180;y+=9){
    box(c,0,y,360,9,'#773243');
    for(let x=y%2?-30:0;x<360;x+=54){
      box(c,x,y,53,8,'#cf6d41');box(c,x,y,53,2,'#eb9155');
    }
  }
  frames(c,176,52,8,99,'#994338','#eb8651');
  for(const x of ovens){
    const a=x/2;
    frames(c,a-17,123,34,25,'#9a4b45','#ffbd62');
    frames(c,a-11,130,22,14,'#5a2f43','#ec8050');box(c,a-11,125,22,2,ink);
    for(const d of [-7,0,7])box(c,a+d-2,140,4,3,'#e86339');
  }
  for(const x of bins){
    frames(c,x/2-17,132,34,16,'#d7833f','#ffbf5f');
    for(const d of [0,5,10])box(c,x/2-15,134+d,30,2,'#b35636');
  }
}
function drawKitchen(c,g,t){
  const o=g.order,active=o.phase,oven=ovens[o.oven]/2;
  const hot=active==='bake' && o.t>=bakeWindow[0] && o.t<=bakeWindow[1];
  const served=active==='serve';
  frames(c,154,10,52,32,'#893844','#ffbc67');
  if(served)glow(c,180,28,25,'#ffce44');
  pastry(c,180,24,o.item);
  for(let n=0;n<CAKE_ORDERS;n++)box(c,158+5.75*n,35,4,3,n+1<o.number?'#cc7c69':n+1===o.number?gold:'#5c2138');
  for(let j=0;j<6;j++){
    const left=j<3,k=j%3,x=(left?bins:ovens)[k]/2;
    const chosen=left?k===o.item && active==='prep':k===o.oven;
    const tone=left?gold:active==='miss'?peach:mint;
    if(chosen){
      box(c,x-19,110,38,40,left?'#ffcc4840':'#94ffc940');
      glow(c,x,131,33,tone);
      for(const d of [-19,18])box(c,x+d,114,1,38,tone);
      const y=85+2*sin(t*6);
      for(let i=0;i<5;i++)box(c,x-5+i,y+i,11-2*i,2,tone);
    }
    frames(c,x-10,94,21,17,chosen?ink:'#713443',chosen?tone:'#bd7955');
    if(left)ingredient(c,x,103,k);
    else if(chosen)pastry(c,x,103,o.item);
    else for(let i=0;i<=k;i++)box(c,x-3*k+6*i-1,100,3,5,'#f5976a');
    box(c,x-18,150,37,3,chosen?tone:'#582c3b');
    if(chosen&&left)box(c,x-18,150,37*(1-o.t/2.85),2,cream);
  }
  if(active==='toss'){
    const u=o.t/flight,x=o.from/2*(1-u)+oven*u,y=124-4*u*(1-u)*68;
    glow(c,x,y,19,gold);ingredient(c,x,y,o.item);sparkle(c,x-9,y-6,2);
  }
  if(active==='bake'){
    const x=oven-32,y=66;
    frames(c,x,y,64,8,'#e56544',hot?mint:cream);
    box(c,x+64*bakeWindow[0]/bakeDuration,y,64*(bakeWindow[1]-bakeWindow[0])/bakeDuration,8,'#4cd294');
    const mark=x+64*o.t/bakeDuration;
    box(c,mark-2,y-4,5,16,ink);box(c,mark-1,y-3,3,14,cream);
    glow(c,oven,135,24,hot?mint:peach);
  }else if(served){
    glow(c,oven,66,24,gold);pastry(c,oven,66,o.item);
    for(const a of [-15,14])sparkle(c,oven+a,66+a/3,3);
  }
}

function festival(c){
  sky(c,'#252064','#9b53a3','#ff9d87');
  glow(c,270,81,58,'#ff9a90');disk(c,270,81,23,'#ffd395');
  for(let i=0;i<52;i++)sparkle(c,(i*113+8)%360,(i*37+4)%91,i%8?0:1,'#ffe19c');
  cloud(c,205,64,.75,'#da7eb3','#dd70a4');cloud(c,36,42,.95,'#b877c7','#a668c2');
  for(const a of [0,120,240]){
    for(let i=0;i<=120;i++){
      const y=14*sin(Math.PI*i/120);
      box(c,a+i,y,1,2,night);
      if(i%10===5){
        const tone=[peach,mint,gold,'#ff83e6'][(i-5)/10%4];
        for(let j=0;j<4;j++)box(c,a+i-3+j,y+2+2*j,7-j*2,2,tone);
      }
    }
  }
  hill(c,112,12,1,'#984a92','#c9619e');
  for(let i=0;i<26;i++){
    const x=i*14,y=94+(i*23)%26;
    box(c,x,y,15,60,'#713e81');box(c,x+4,y-5,7,6,'#713e81');
    for(let j=0;j<3;j++)box(c,x+3+j*4,y+4+j%2*6,2,3,'#ee949d');
  }
  for(const x of [30,93,269,329]){
    const y=111+(x%7),h=46-x%13;
    for(let j=0;j<15;j++)box(c,x-j*2,y+j,4*j+1,1,j%3?'#643b87':'#83438e');
    for(let j=-4;j<5;j++)box(c,x+6*j,y+15,6,h,j%2?'#512f71':'#462960');
    box(c,x,y-12,1,14,night);box(c,x+1,y-11,9,5,peach);
    for(let j=-4;j<=4;j++)box(c,x+6*j,y+16,2,2,gold);
  }
  for(const a of [-1,1])line(c,179,83,179+34*a,152,'#53317e',4);
  box(c,0,156,360,24,'#362453');
  for(let i=0;i<42;i++)box(c,(i*73)%360,161+i%3*6,3+i%7,2,['#703a85','#9e4ba3','#593987'][i%3]);
}
function drawPaint(c,g,t){
  const x=181,y=81,r=46;
  for(let j=0;j<10;j++){
    const a=t*.18+j*Math.PI/5,b=a+Math.PI/5;
    const u=x+cos(a)*r,v=y+sin(a)*r;
    line(c,x,y,u,v,'#773d88',2);line(c,u,v,x+cos(b)*r,y+sin(b)*r,'#ff9aad',2);
    box(c,u-1,v-1,3,6,'#854690');box(c,u-5,v+3,11,6,'#743686');
    box(c,u-4,v+3,9,3,j%2?'#ffcb92':'#ff95a9');
  }
  disk(c,x,y,8,'#f384a3');disk(c,x,y,5,gold);
  for(const [n,owner] of g.tiles.entries()){
    const a=paintX(n%PAINT_COLS)/2,b=n<PAINT_COLS?78:147;
    const tone=colors[owner]||'#9378d2';
    frames(c,a-11,b,22,11,['#d47a3d','#1a999c'][owner]||'#513b87',tone);
    box(c,a-11,b,22,3,tone);box(c,a-9,b,6,1,cream);
    if(owner===0){
      box(c,a-3,b+5,7,3,cream);box(c,a-1,b+4,3,5,cream);
    }else if(owner===1){
      for(const d of [-4,0,4])box(c,a+d-1,b+4+(d?0:2),3,3,cream);
    }else box(c,a-2,b+6,5,1,tone);
    if(n===g.star){
      const h=b-21+sin(t*4)*2;
      glow(c,a,h,20,gold);
      const rows=[0,1,2,3,9,8,7,6,5,5,6,6];
      for(let j=0;j<rows.length;j++){
        const d=rows[j];
        box(c,a-d,h-10+j,2*d+1,1,j<5?cream:gold);
      }
      for(let k=0;k<4;k++)for(const d of [-1,1])box(c,a+d*(4+k)-2,h+2+k,5-k,1,gold);
      box(c,a-4,h-1,2,3,ink);box(c,a+2,h-1,2,3,ink);
      sparkle(c,a+9,h-6,2);
    }
  }
}

export const arcadeScenes={snowball:[alpine,drawSnow],fishing:[bay,drawBay],
  bakery:[kitchen,drawKitchen],paint:[festival,drawPaint]};
