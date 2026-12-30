// Original low-resolution landscape. Paint only on resize / harvest. Moving
// elements are separate small sprites so there is no per-frame canvas upload.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function brush(canvas,w,h,seed=41) {
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  const rand=n=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n); };
  const pick=a=>a[rand(a.length)];
  function r(x,y,w,h,color) {
    c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function disc(x,y,a,b,color) {
    for (let i=-b;i<=b;i++) {
      const d=Math.round(a*Math.sqrt(1-i*i/(b*b)));
      r(x-d,y+i,d*2+1,1,color);
    }
  }
  function grad(y,h,...colors) {
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    r(0,y,w,h,g);
  }
  return {c,rand,pick,r,disc,grad};
}

export function paintPlain(canvas,width,height,floor,doorX,night=false,weather='clear') {
  const pixel=clamp(Math.min(width/480,height/258),1,6);
  const w=Math.round(width/pixel),h=Math.round(height/pixel);
  const y=Math.round(h*(1-floor/height)),horizon=Math.round(y*.67);
  const {r,disc,grad,rand,pick}=brush(canvas,w,h);
  const sun=Math.round(.735*w),sy=Math.round(y*.31);
  const cloudy=weather!=='clear';
  if (night) grad(0,horizon+20,'#0a1240','#233572','#926491');
  else if (cloudy) grad(0,horizon+20,'#5789ad','#a2bfd1','#e2e3da');
  else grad(0,horizon+20,'#438ed6','#68c4ed','#abe6ee','#ffebb9');
  if (!cloudy) {
    if (night) {
      for(let i=1;i<=85;i++) {
        const px=(i*3571)%w, py=(i*4637)%Math.max(1,horizon-32);
        r(px,py,1,1,i%3?'#c6d7f1':'#fff2ad');
        if (i%10===0) { r(px-1,py,3,1,'#fff9cd');r(px,py-1,1,3,'#fff9cd'); }
      }
      disc(sun,sy,22,22,'#98c9fa18');disc(sun,sy,13,13,'#fff1bc');
      disc(sun+5,sy-4,11,11,'#1c2e66');
    } else for (const [a,color] of [[39,'#fff9b91b'],[31,'#fffaad27'],[23,'#ffffb743'],[17,'#fff6b2a1'],[14,'#fffcd7']])
      disc(sun,sy,a,a,color);
  }
  function cloud(x,cy,s) {
    const bar=(dx,dy,a,b,color)=>r(x+dx*s,cy+dy*s,Math.ceil(a*s),Math.ceil(b*s),color);
    for(const [dx,dy,a,b] of [[0,-2,64,3],[8,-6,43,4],[17,-10,27,4],[21,-15,18,6],[25,-18,11,4],
      [41,-13,9,9],[49,-9,7,7],[56,-6,10,5],[66,-3,10,3],[9,1,47,2],[3,3,23,1],[-13,-1,16,1]])
      bar(dx,dy,a,b,night?'#455186':cloudy?'#d6e0ed':'#fffcde');
    for (const [dx,dy,a,b] of [[9,0,52,2],[20,-3,33,3],[29,-6,6,3],[35,-4,9,4],[49,-5,7,4],[54,-2,13,2],[57,3,20,1]])
      bar(dx,dy,a,b,night?'#363e70':cloudy?'#8faec5':'#c5e5ed');
    if (night||cloudy) return;
    bar(25,-18,10,1,'#fffff7');bar(-8,5,32,1,'#e7ffff');bar(80,1,9,1,'#f8ffff');
  }
  for (const [x,b,s] of [[-.07,.35,1.43],[.14,.21,.69],[.29,.40,1.19],[.53,.22,.62],[.72,.41,.92],[.89,.23,1.5]]) cloud(x*w,b*y,s);
  for(let i=0;i<25;i++)r(rand(w),rand(horizon*.7)+horizon*.25,rand(26)+5,1,'#fff9dd55');
  // Snow line on the far ridge, folded rock below. Each face follows the
  // slope of its peak instead of scaling an illustration to the viewport.
  for(const [x,a,b] of [[.02,63,44],[.15,78,58],[.28,51,27],[.45,78,49],[.55,95,67],[.67,71,35],[.90,82,60],[1.03,63,52]]){
    const peak=Math.round(w*x),alt=Math.round(b*y/210);
    for(let dx=-a;dx<=a;dx+=2) {
      const ridge=Math.floor(alt*(1-Math.abs(dx/a)))+Math.round(Math.cos(dx*.17)*1.6)+rand(3);
      const tip=horizon-ridge;
      const light=dx>0;
      r(peak+dx,tip,2,ridge+6,light?'#8fc7d7':'#77afcd');
      r(peak+dx,tip,2,Math.max(1,ridge*.45+Math.sin(dx*.26)*2),light?'#a5d5df':'#8bbfda');
      if (dx<0 && dx>-alt*.6) {
        r(peak+dx,tip+Math.abs(dx)*.57,2,Math.min(-dx*.57,5),'#9ccedc');
      }
      if (b>45 && ridge>alt*.64) {
        const snow=clamp(ridge-alt*.68+Math.sin(dx*.66)*4+rand(4),0,18);
        r(peak+dx,tip,2,snow,light?'#fff8dd':'#d4e8ec');
      }
    }
  }
  const fir=(x,base,t,shadow,light)=>{
    r(x-1,base-t,2,t,shadow);
    for(let j=0;j<3;j++) {
      const d=Math.round(t*(.42+j*.055));
      for(let i=0;i<d;i+=2) {
        const a=Math.floor((i+j)*.36);
        const top=base-t+Math.round(t*j*.2)+i;
        r(x-a,top,a*2+1,2,shadow);
        if(a>1)r(x+1,top,a,1,light);
      }
    }
  };
  for(const [rise,amp,body,sunlit] of [[.01,14,'#519ca7','#6db8b3'],[.075,10,'#36898a','#5dab92'],[.15,9,'#247377','#479172']]){
    for(let x=0;x<w;x+=2){
      const top=horizon+rise*y-amp*(.68+Math.sin(.038*x+rise*60)*.6+.22*Math.sin(.09*x));
      r(x,top,2,50,body);
      if(rand(3))fir(x,top+3,5+rand(12),body,sunlit);
      r(x,top+2+rand(6),2,rand(6),sunlit);
    }
  }
  const edge=horizon+Math.floor(.08*y);
  grad(edge,y-edge,'#8fcb66','#b8df70','#629d4a');
  for(let i=0;i<460;i++)r(rand(w),edge+rand(y-edge),rand(7)+1,1,pick(['#f5f78b66','#548f6266','#dcf47488']));
  // A winding stream expands as it runs down from the valley.
  for(let i=0;i<y-edge;i++) {
    const t=i/(y-edge), x=w*(.596+t*.13+.071*Math.sin(t*7-1)),len=w*(.033+.081*t);
    r(x-len,edge+i,2*len,1,i<2?'#fcf0ac':'#57adbc');
    r(x-len+1,edge+i,2*len-3,1,i%7<2?'#83dbd3':'#6bcad0');
    for(let k=0;k<4;k++)r(x+rand(2*len-12)-len+2,edge+i,rand(6)+1,1,pick(['#9ce4d7','#ecffcf','#53b1c3']));
    r(x+len,edge+i,3,1,'#eedf85');
    r(x-len-3,edge+i,3,1,'#5f9458');
  }
  for(const side of [0,1])for(let n=0;n<12;n++){
    const x=side?w-1-n*7:n*7;
    fir(x,edge+7+rand(8),Math.max(13,61-n*4+rand(9)),'#236667','#378272');
  }
  // Far-side farm and windmill.
  const mx=w*.803,my=edge+5;
  for(const dx of [-32,18,32]){
    r(mx+dx,my-6,10,7,'#ffe6a4');r(mx+dx+3,my-4,3,5,'#aa6646');
    for(let i=0;i<5;i++)r(mx+dx-2+i,my-7-i,14-2*i,1,'#ad5345');
  }
  r(mx-5,my-22,11,24,'#6a5860'); r(mx-4,my-22,8,24,'#fff1bc');
  r(mx-3,my-9,2,3,'#7e5d57');r(mx,my-3,3,5,'#8b6050');
  for(let i=0;i<8;i++)r(mx-7+i,my-22-i,15-2*i,1,'#a95545');
  for(const u of [-1,1])for(const v of [-1,1])for(let i=1;i<14;i++){
    r(mx+u*i,my-21+v*i,2,2,'#93605a');
    if(i>5)r(mx+u*i+u*v*2,my-21+v*i-1,3,3,'#fff4c3');
  }
  disc(mx,my-20,2,2,'#704657');
  for(let x=0;x<w;x+=3) {
    const b=y-15-Math.round(3*Math.sin(x/18))-rand(4);
    r(x,b,3,y-b,'#75b447');r(x,b,3,2,'#a1d858');
    if(rand(4)===0)r(x,b-1,1,2,'#e6ef77');
  }
  for(const start of [.036,.69]) {
    const x=Math.round(w*start);
    for(let i=0;i<2;i++){
      r(x,y-10-i*5,Math.round(.216*w),3,'#704534');
      r(x,y-10-i*5,Math.round(.216*w),1,'#ebb863');
    }
    for(let n=x;n<x+.225*w;n+=16){
      r(n,y-18,4,17,'#68413a');r(n,y-18,2,16,'#bd8046');r(n,y-18,4,2,'#efbd67');
    }
  }
  for(let i=0;i<66;i++){
    const x=rand(w),base=y-rand(9),a=2+rand(4);
    r(x,base-a,1,a,'#39724a');r(x-1,base-a+2,3,1,'#42834b');
    r(x-1,base-a,3,1,pick(['#fb9782','#ffed81','#ffffc9','#e6c8ff']));
    r(x,base-a-1,1,2,'#fff6b1');
  }
  // A walkable grassy ledge with roots, stone chips and speckled soil.
  grad(y,h-y,'#bd8047','#6c443c','#433047');
  for(let x=0;x<w;x+=2) {
    const d=5+rand(5);
    r(x,y,2,d+2,'#60453b');r(x,y,2,d,'#428444');r(x,y,2,d-3,'#6aac37');r(x,y,2,2,'#d3ee61');
    if(rand(3)===0)r(x,y-2,1,3,'#abdf4f');
  }
  for(let i=0;i<w*1.6;i++){
    const x=rand(w),top=y+12+rand(Math.max(1,h-y-12)),a=rand(5)+1;
    r(x,top,a,rand(3)+1,pick(['#f7ae5840','#ffd78634','#41263b4f','#21233855']));
  }
  const door=doorX/pixel;
  r(door-22,y-1,44,4,'#603635');r(door-22,y-2,44,3,'#f0b569');
  for(let x=door-20;x<=door+20;x+=6)r(x,y-2,1,3,'#995330');
  if (night) {
    grad(0,h,'#141a5500','#0917550a','#10205d96','#18134098');
    for (const dx of [-32,18,32]) r(mx+dx+3,my-3,2,3,'#ffe08c');
    for (let i=0;i<18;i++)r(rand(w),y-8-rand(30),1,1,'#fbf588');
  } else if (cloudy) r(0,horizon-2,w,h,'#435d911f');
}

// Painted as two layers so only the hinged panel turns when a pet pushes.
export function paintCottage(canvas) {
  const {r,disc,rand,pick}=brush(canvas,116,100);
  const ink='#392433',edge='#6d3532',shade='#913f2e',oak='#b46937',gold='#f6b555',light='#ffe593';
  const glow='#fff9ad';
  function beam(x,y,w,h) {
    r(x,y,w,h,ink);
    r(x+1,y+1,w-2,h-2,edge);
    r(x+1,y+1,w-3,h-3,oak);
    if(h>w)r(x+1,y+1,1,h-2,gold);else r(x+1,y+1,w-2,1,gold);
  }
  // Chimney, plaster, log walls and masonry.
  r(79,8,13,40,ink);r(81,8,9,32,'#ac7561');
  for(let j=0;j<7;j++)r(80+j%2*4,10+j*4,6,2,pick(['#df9776','#7a4941','#e2a570']));
  r(77,5,17,6,ink);r(78,6,15,3,'#c78856');r(78,6,15,1,'#fed586');
  r(9,48,98,52,ink);r(12,50,92,46,'#754033');
  for(let i=0;i<8;i++){
    const y=51+i*5;
    r(11,y,94,4,i%2?'#db8745':'#e59a50');r(11,y,94,1,'#f6be61');
    for(let n=0;n<9;n++)r(12+rand(87),y+1+rand(3),rand(5)+1,1,'#9e4c3260');
  }
  for(let j=0;j<2;j++)for(let i=0;i<10;i++){
    const x=10+i*10-j*3,y=91+j*4;
    r(x,y,9,4,ink);r(x+1,y,8,3,pick(['#817078','#978080','#b09988']));r(x+1,y,7,1,'#dac2a3');
  }
  for(const x of [10,39,71,100])beam(x,48,6,45);
  beam(8,46,100,8);beam(8,88,100,5);
  for(const x of [19,78]) {
    r(x-2,58,23,24,ink);r(x-1,59,21,20,edge);
    r(x+1,61,17,16,'#ffa531');r(x+1,61,17,11,glow);
    for(const dx of [1,10]){r(x+dx,61,2,16,'#ffcf43');r(x+dx+2,62,2,4,'#fff');}
    r(x+8,60,3,18,edge);r(x,68,19,2,edge);
    beam(x-4,78,27,4);
    r(x,82,18,6,ink);r(x+1,82,16,4,'#b3513f');r(x+1,83,16,1,'#ef9452');
    for(let i=0;i<9;i++){
      const base=79-rand(3);
      r(x+i*2,base,2,83-base,pick(['#21704b','#54903d','#8bb736']));
      r(x+i*2,base,2,2,pick(['#fff18b','#fa6261','#ff9980','#cde96c']));
    }
  }
  for(let i=0;i<41;i++){
    r(58-i,10+i,i*2+1,1, i%5?'#f4be71':'#e99651');
  }
  for(let j=0;j<18;j++){r(31+j,26+j,3,3,edge);r(82-j,26+j,3,3,edge);}
  beam(55,14,6,34);
  for (const x of [43,68]) beam(x,28,5,21);
  r(49,26,18,19,ink);r(51,28,14,15,'#eb8740');r(52,29,12,12,glow);
  r(57,28,2,14,shade);r(52,34,12,2,shade);beam(47,42,22,4);
  // Stepped terracotta tiles with a rough grass border on the lit side.
  for(let i=0;i<23;i++){
    for(const sign of [-1,1]) {
      const x=sign<0?49-i*2:56+i*2,y=3+i*2;
      r(x-2,y,15,8,ink);r(x,y,11,6,edge);
    }
  }
  for(let i=22;i>=0;i--){
    for(const sign of [-1,1]){
      const x=sign<0?49-i*2:56+i*2,y=4+i*2;
      r(x,y,11,5,sign<0?'#96322e':'#b24731');
      r(x,y,10,3,sign<0?pick(['#db4c2d','#c6442f','#e55a2b']):pick(['#f47a2c','#e56232','#f79038']));
      r(x+1,y,8,1,sign<0?'#ff8340':'#ffb947');
      r(x+rand(7),y+1,3,1,'#ffaf5270');
      if(i>5 && rand(8)===0){ r(x+1,y,6,2,'#758b32');r(x+1,y,4,1,'#aec847'); }
    }
  }
  beam(51,1,14,5);
  for(const x of [6,105]) {
    r(x,52,1,8,ink);r(x-3,59,7,9,ink);r(x-2,60,5,6,'#f49633');r(x-1,61,3,4,glow);
  }
  beam(43,54,30,5);beam(44,58,5,40);beam(67,58,5,40);
  r(48,59,20,39,ink);r(49,61,18,37,'#81332a');
  r(50,62,16,35,'#ffab41');r(51,62,14,35,light);
  for(let i=0;i<4;i++)r(49,89+i*2,18,1,'#de7b37');
  r(42,97,32,3,'#442739');r(43,97,30,1,'#f4b96a');
  for (const x of [4,108]) {
    disc(x,95,5,4,'#225844');disc(x,93,4,3,'#579b3c');
    r(x,90,3,1,'#c9df48');r(x-1,94,2,2,'#ffdc6e');
  }
}

export function paintPatch(canvas,id,depleted=false) {
  const {r,disc,rand,pick}=brush(canvas,64,76,id==='wood'?121:87);
  const ink='#34323f';
  const tuft=(x,y,s)=>{
    disc(x,y,s,Math.ceil(s*.7),'#184d42');
    disc(x,y-2,s-1,Math.floor(s*.64),'#277045');
    disc(x+1,y-3,s-2,Math.floor(s*.56),'#539537');
    for(let i=0;i<s;i++){
      const dx=rand(2*s-3)-s+2;
      r(x+dx,y-3-Math.round(Math.sqrt(s*s-dx*dx)*.62)+rand(4),rand(3)+1,rand(2)+1,pick(['#91c33b','#b8db47','#71b035']));
    }
  };
  if (id==='wood') {
    const top=depleted?65:23;
    r(25,top,14,76-top,ink);r(27,top,10,76-top,'#77402f');r(33,top,4,76-top,'#be703b');
    for(let i=0;i<7;i++)r(23-i,69+i,18+i*2,1,i>4?'#583730':'#935535');
    if(depleted){r(25,top,14,2,'#f6bf65');r(28,top+1,7,1,'#ac6234');return;}
    for(let i=0;i<17;i++){r(12+i,42+i,4,6,ink);r(34+i,53-i,4,6,'#83432d');}
    for(const [x,y,s] of [[32,42,21],[16,43,14],[46,39,16],[49,26,12],[18,28,15],[34,23,18],[32,14,13],[27,34,14]])tuft(x,y,s);
    for(let i=0;i<24;i++)r(9+rand(42),24+rand(20),rand(3)+1,2,pick(['#9ec340','#6cab45','#166642']));
  }
  if (id==='stone') {
    for(const [x,y,s] of (depleted?[[18,74,5],[35,73,7],[46,74,4]]:[[25,61,16],[39,65,12],[48,71,8],[13,71,8],[28,71,8]])) {
      for(let i=0;i<s*1.6;i++){
        const d=Math.min(s,Math.floor(s*.51+i*.6)),b=y-s*.65+i;
        r(x-d,b,d*2,1,ink);if(i<2 || b>73)continue;
        r(x-d+1,b,d*2-2,1,i<s*.3?'#d2ccd0':'#5d627e');
        r(x-d+3,b,d-1,1,i<s*.3?'#efddb9':'#888e9e');
        if(i>=s*.3 && i<s*.72)r(x+1,b,d-4,1,'#747c94');
      }
      r(x-s*.4,y,s*.6,2,'#484e70');r(x-s*.4,y,2,1,'#7ae2d9');
    }
  }
  if(id==='berry'){
    for(const [x,y,s] of [[20,69,12],[35,63,14],[46,70,10],[29,71,10]])tuft(x,y,s);
    if(!depleted)for(const [x,y] of [[13,68],[25,62],[34,56],[32,69],[43,64],[21,71],[47,71]]){
      r(x-1,y-1,5,5,'#822744');r(x,y,3,3,'#fb4147');r(x,y,2,1,'#ffae87');r(x+1,y-2,1,2,'#345b28');
    }
  }
  if(id==='wheat'){
    r(11,72,43,4,'#844b37');r(12,72,40,1,'#d88d44');
    for(let j=0;j<17;j++){
      const x=12+j*2+rand(3),n=depleted?4:15+rand(12);
      r(x,74-n,2,n,'#916129');r(x+1,74-n,1,n,'#f1ad2f');
      if (depleted)continue;
      for(let i=0;i<5;i++){
        const dx=x+(i%2===0?2:-2);
        r(dx,74-n+i*2,3,3,'#c67c24');r(dx,74-n+i*2,3,2,i%2?'#ffdf57':'#fff392');
      }
      r(x,71-n,2,5,'#fff29b');
    }
  }
}
