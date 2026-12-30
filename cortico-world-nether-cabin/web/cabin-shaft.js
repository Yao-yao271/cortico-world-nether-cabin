import { brush } from './cabin-plains.js';

// The mouth is 84 art pixels across. Work in local coordinates with the
// helper on the right, then mirror the entire rig about the fallen miner.
const half=42,pad=18,center=half+pad,top=20;
const palette=[
  ['#161426','#271831','#3c2339','#74333a','#ffc370'],
  ['#100f28','#172743','#173854','#1d6785','#74fff0'],
  ['#171332','#281c45','#3c2767','#644599','#f9b6ff'],
];
const ink='#1b1327',wood='#713632',gold='#ec9044',light='#ffe19a';
const clamp=t=>Math.max(0,Math.min(1,t));

function glow({c,r},x,y,radius,color) {
  const gradient=c.createRadialGradient(x,y,0,x,y,radius);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,color.slice(0,7)+'00');
  r(x-radius,y-radius,radius*2,radius*2,gradient);
}

function line({r},x,y,ex,ey,color,size=1) {
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(ex-x),Math.abs(ey-y))));
  for(let i=0;i<=n;i++)r(x+(ex-x)*i/n,y+(ey-y)*i/n,size,size,color);
}

// Continue the same strata under the old viewport when the camera dips.
function bedrock(canvas,w,h,level) {
  const [dark,near,face,,gem]=palette[level];
  const {r,rand,grad}=brush(canvas,w,h,364+level);
  grad(0,h,dark,near,dark);
  for(let y=2;y<h;y+=11){
    for(let x=-rand(14);x<w;) {
      const block=11+rand(17);
      r(x,y,block,1,'#09081a88');r(x,y,1,11,'#09081a88');
      r(x+1,y+1,rand(block-2)+1,1,face+'bb');
      r(x+2,y+6,rand(block-4)+1,2,dark+'77');
      if(!rand(8))for(let k=0;k<4;k++)r(x+2+rand(block-5),y+2+rand(7),1+rand(3),1,gem+'52');
      x+=block;
    }
  }
}

function gallery(canvas,d,level) {
  const [dark,near,face,rim,gem]=palette[level];
  const g=brush(canvas,center*2,d+top+22,175+level);
  const {c,r,rand,pick}=g;
  c.translate(center,top);
  r(-half,-1,2*half,d+4,'#09091b');
  glow(g,-18,d*.41,d*.66,face+'bb');
  for(let i=0;i<85;i++){
    const x=rand(78)-39,y=rand(d);
    r(x,y,1+rand(5),1+rand(3),pick([dark,near+'55',rim+'28']));
  }
  // Recessed back wall, mineral seams and a rough broken edge on each lip.
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);
    for(let y=0;y<d;y+=6){
      const z=28+rand(6),w=36+rand(5);
      r(z,y,half-z,7,dark);r(z,y,1,6,near);
      r(w-4,y,half-w+4,6,near);r(w-4,y,half-w+4,1,face);
      r(w,y,half-w,6,face);r(w,y,1,5,rim);
      r(w,y,half-w,1,gem+'8a');
      r(w+1,y+2,2,1,near);
      if(!rand(3)){
        glow(g,z,y+3,9,gem+'46');
        r(z-1,y+2,3,2,rim);r(z-1,y+2,2,1,gem);
      }
    }
    line(g,half-2,d+15,half-19,d+3,ink,4);
    line(g,half-2,d+14,half-19,d+2,'#995136',2);
    c.restore();
  }
  // A braced landing at exactly the gameplay contact height.
  r(-half,d-1,2*half,9,ink);
  r(-half,d,2*half,5,wood);r(-half,d,2*half,1,light);
  for(let x=-half;x<half;x+=12){
    r(x+1,d+1,10,1,'#c77339');r(x,d+1,1,4,ink);
    r(x+4,d+3,3,5,'#444154');r(x+5,d+4,1,1,'#eed393');
  }
  for(let i=0;i<15;i++){
    const x=(i%2?-1:1)*(20+rand(18)),y=d-1-rand(5);
    r(x,y,4,d-y,face);r(x,y,3,1,rim);r(x+1,y+1,1,1,gem);
  }
}

function fracture(g,t,shake) {
  const {r,c}=g;
  const reach=Math.ceil(t*half);
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);
    for(let i=0;i<reach;i++) {
      const y=Math.round(1+Math.sin(i*.36+sign*.6)*2.3+Math.sin(i*.86));
      r(i,y-1,1,5,ink);r(i,y+1,1,1,'#ff9538');
      if((i+sign)%14===6){
        line(g,i,y+2,i-2,y+6,ink,2);
        line(g,i-2,y+6,i+4,y+10,ink,2);
      }
      if(shake && (i+sign)%8===2)r(i,-3-Math.floor(shake*(i%7+1)),2,2,light);
    }
    c.restore();
  }
}

function debris(g,t,d,shake) {
  const {r,c}=g;
  c.save();
  c.globalAlpha=clamp(5*(1-t));
  for(let i=0;i<20;i++){
    const x=(i*29%73)-36;
    const fall=clamp((t-Math.abs(x)*.005)*(1.1+(i%5)*.086));
    if(!fall)continue;
    const a=x+(i%2?1:-1)*5*fall,b=(d-6)*fall*fall;
    const w=i%4===0?9:2+(i%3);
    r(a,b,w,4,ink);r(a,b,w,2,i%4?'#60526e':wood);
    r(a+1,b,w-1,1,i%4?'#988599':gold);
    r(a-2,b-3,2,2,'#aba4c2');r(a+3,b-5,1,1,'#ffd387');
  }
  for(let i=0;i<16;i++){
    const y=-Math.sin(t*Math.PI)*(3+i%4*3)*(1+.5*shake);
    r((i*29%90)-45,y,2,2,i%3?'#d8d3fcaa':'#ffe6ad');
  }
  c.restore();
}

function anchors(g,brace) {
  const {r,c}=g;
  const height=Math.ceil(14*clamp(brace*2));
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);
    r(43,6-height,6,height,ink);r(44,6-height,4,height-1,wood);
    r(44,6-height,2,height-1,gold);r(42,5-height,8,3,'#584656');
    r(43,5-height,6,1,'#ffdd91');r(44,7-height,2,1,'#fff6d4');
    c.restore();
  }
  const reach=clamp(brace*2-.8);
  if(!reach)return;
  const edge=46-Math.round(44*reach);
  if(edge<29){
    line(g,26,2,40,15,ink,4);line(g,27,2,41,15,'#b46033',2);
  }
  r(edge,-2,47-edge,6,ink);r(edge+1,-1,45-edge,3,wood);
  r(edge+1,-1,45-edge,1,light);
  for(let x=43;x>edge;x-=18){r(x,-2,3,5,'#665955');r(x+1,-1,1,1,'#fff6d4');}
}

const artDepth=(width,depth)=>Math.max(24,Math.min(200,Math.round(2*half*depth/width)));
export const rungCount=(width,depth)=>Math.max(3,Math.round(artDepth(width,depth)/9));

// A slack rescue rope goes from grip to grip. Keep the little bow in it
// perpendicular to a vertical drop so it remains visible against the rails.
export function lifeline(root,size) {
  const canvas=root.ownerDocument.createElement('canvas');
  canvas.className='mine-line';
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{pointerEvents:'none',position:'absolute',zIndex:19,imageRendering:'pixelated'});
  const scale=Math.max(1.3,size/58);
  const g=brush(canvas,165,216);
  Object.assign(canvas.style,{width:scale*165+'px',height:scale*216+'px'});
  root.append(canvas);
  function draw(a,b,slack,t) {
    const dx=(b.x-a.x)/scale,dy=(b.y-a.y)/scale;
    const x=dx>0?24:141,y=43;
    const dir=Math.sign(dx);
    canvas.style.left=(a.x-x*scale)+'px';
    canvas.style.top=(a.y-y*scale)+'px';
    g.c.clearRect(0,0,165,216);
    const end=Math.round(28*clamp(t));
    const depth=Math.min(58,Math.hypot(dx,dy)*.6)*slack;
    const knot=i=>{
      const f=i/28,sag=4*f*(1-f)*depth;
      return [x+f*dx+dir*sag*.51,y+f*dy+sag];
    };
    for(const [color,width] of [[ink,4],['#ce5d35',2],[light,1]]){
      for(let i=1;i<=end;i++){
        const [u,v]=knot(i-1),[p,q]=knot(i);
        const off=width===4?-1:0;
        line(g,u+off,v+off,p+off,q+off,color,width);
      }
    }
    for(const [u,v] of [knot(0),knot(end)]){
      g.r(u-3,v-3,7,7,ink);g.r(u-2,v-2,5,5,'#d96640');g.r(u-1,v-2,2,4,light);
    }
  }
  return {draw,remove:()=>canvas.remove()};
}

function rig(g,d,ladder,climb,reduced) {
  const {r,c}=g;
  const end=Math.round(d*ladder);
  const flex=reduced?0:Math.sin(climb*Math.PI)*Math.sin(climb*Math.PI*7)*1.45;
  const bend=y=>Math.sin(y/d*Math.PI)*flex;
  // A lantern is lowered ahead of the last rung. Its cable remains pinned.
  const lampX=-21+flex,lampY=Math.min(d*.48,8+end*.83);
  line(g,-45,-5,-22,3,ink,2);line(g,-45,-5,-22,3,'#de9748');
  line(g,-22,3,lampX,lampY,wood,2);line(g,-22,3,lampX,lampY,'#ffc667');
  glow(g,lampX,lampY,34,'#ff9a309e');
  r(lampX-4,lampY-5,9,11,ink);r(lampX-3,lampY-4,7,9,'#f37627');
  r(lampX-2,lampY-3,5,7,'#ffcb4a');r(lampX-1,lampY-2,3,5,'#ffffed');
  for(const y of [-6,4]){r(lampX-5,lampY+y,11,2,wood);r(lampX-4,lampY+y,9,1,'#fcaf43');}
  glow(g,lampX,lampY,14,'#ffb42a58');
  // Rungs are added one by one while the rails extend from the anchors.
  const mid=half*2*.16,steps=Math.max(3,Math.round(d/9));
  for(let y=1;y<end;y++)for(const x of [mid-8,mid+8]){
    const u=x+bend(y);
    r(u-2,y,5,1,ink);r(u-1,y,3,1,wood);r(u-1,y,2,1,gold);
  }
  for(let i=0;i<steps;i++){
    const y=(i+.5)*d/steps;
    if(y>end)break;
    const x=mid+bend(y);
    c.save();c.translate(Math.round(x),Math.round(y));
    const swing=reduced?0:clamp(1-(end-y)/5);
    if(swing)c.translate(0,Math.round(3*swing));
    r(-11,-2,23,5,ink);r(-10,-1,21,3,'#a3562d');
    r(-10,-1,21,1,light);r(-5,0,11,1,gold);
    for(const u of [-8,8])r(u,0,1,1,ink);
    c.restore();
  }
}

function decking(g,t) {
  const {r}=g;
  const left=half-2*half*clamp(t*1.35);
  r(left,3,half-left,5,ink);r(left,4,half-left,2,'#87566b');
  for(let i=0;i<7;i++){
    const p=clamp(t*8-i);
    if(!p)continue;
    const x=half-(i+1)*12,y=Math.round(-6*(1-p));
    r(x,y-1,12,7,ink);r(x+1,y,11,4,'#ac572d');
    r(x+1,y,11,1,light);r(x+2,y+1,9,1,gold);
    r(x+5,y+2,2,2,wood);r(x+5,y+2,1,1,'#fff4b1');
  }
}

// Drawn by the visit's clock. No separate timers, actors or simulation state.
export function createShaft(parent){
  const canvas=()=>parent.ownerDocument.createElement('canvas');
  const extension=canvas(),pit=canvas(),walls=canvas();
  for(const [node,name] of [[extension,'mine-bedrock'],[pit,'mine-shaft']]){
    node.className=name;node.setAttribute('aria-hidden','true');
    Object.assign(node.style,{position:'absolute',pointerEvents:'none',imageRendering:'pixelated',zIndex:'1'});
  }
  // Visibility keeps the original button bounds available on resize. Only
  // the spent sprites are covered, never an interactive mineral deposit.
  const covered=new Map();
  function uncover(){
    for(const [node,visibility] of covered)node.style.visibility=visibility;
    covered.clear();
  }
  function cover(x,width){
    const rocks=[...parent.querySelectorAll('.mine-rock:disabled')];
    const overlap=rocks.filter(n=>Math.abs(n.offsetLeft-x)<width/2+n.offsetWidth*.27);
    uncover();
    for(const node of overlap){
      covered.set(node,node.style.visibility);
      node.style.visibility='hidden';
    }
  }
  let size='',frame='',g,opened=false;
  function draw({x,ground,depth,width,level=0,side=1,crack=0,open=0,ladder=0,climb=0,brace=0,bridge=0,shake=0,reduced=false}){
    if(!(width>0 && depth>0 && ground>0))return;
    const d=artDepth(width,depth);
    const key=[width,depth,ground,x,level].join('/');
    const pose=[side,crack,open,ladder,climb,brace,bridge,shake,reduced].join('/');
    if(size===key && frame===pose)return;
    if(open>0 && (!opened || size!==key))cover(x,width);
    if(open<=0 && opened)uncover();
    opened=open>0;
    frame=pose;
    if(size!==key){
      const w=parent.clientWidth,h=parent.clientHeight;
      if(!pit.parentNode)parent.append(extension,pit);
      const sx=width/(2*half),sy=depth/d,unit=Math.max(.65,Math.min(6,w/480,h/258));
      bedrock(extension,Math.max(1,Math.round(w/unit)),Math.ceil((depth+2)/unit),level);
      Object.assign(extension.style,{left:'0',top:(h-1)+'px',width:'100%',height:(depth+2)+'px'});
      gallery(walls,d,level);
      g=brush(pit,walls.width,walls.height);
      Object.assign(pit.style,{left:(x-center*sx)+'px',top:(ground-top*sy)+'px',
        width:pit.width*sx+'px',height:pit.height*sy+'px'});
      size=key;
    }
    const {c}=g;
    c.clearRect(0,0,pit.width,pit.height);c.save();
    c.translate(center,top);c.scale(side<0?-1:1,1);
    if(crack>0 && open<.55)fracture(g,crack,reduced?0:shake);
    if(open>0){
      const span=Math.ceil(half*clamp(Math.sqrt(open)*1.18));
      c.drawImage(walls,center-span,0,span*2,walls.height,-span,-top,span*2,walls.height);
      if(open<1 && !reduced)debris(g,open,d,shake);
      if(brace>0)anchors(g,brace);
      if(ladder>0)rig(g,d,ladder,climb,reduced);
      if(bridge>0)decking(g,bridge);
    }
    c.restore();
  }
  return {draw,remove(){uncover();extension.remove();pit.remove();size='';opened=false;}};
}
