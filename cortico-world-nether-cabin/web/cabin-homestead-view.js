import { homesteadArt, woodlandArt } from './cabin-homestead-art.js';

const materials = ['wood','stone'];
const resources = {
  wood: [['tree',96,117],['stump',72,32]],
  stone: [['rock',84,63],['rubble',72,28]],
};
const palettes = {
  pine: {wood:['#fff1a4','#ffb446','#d47c39','#b7e26c'],stone:['#e5ffff','#63e9ff','#aabae0','#8194bb']},
  creek: {wood:['#fff9bf','#b9f56b','#409f47','#eff180'],stone:['#ebffff','#75e0f4','#6ea4ae','#bcd8d8']},
  maple: {wood:['#fff1a4','#ff9e35','#c9482c','#ffe366'],stone:['#fff1d5','#ffb974','#e17046','#cd8147']},
};

// Work in 48px cells, then scale both layers with the room. Scenery stays behind
// the characters, while carried items and flying chips sit above native figures.
export function createHomesteadView(ctx) {
  const {effects,field,spots,center} = ctx;
  const place = ctx.place==='creek' || ctx.place==='maple' ? ctx.place : 'pine';
  const tones = palettes[place];
  const s = field.cellSize / 48;
  const floor = field.tierTopY(-1)/s, desk = field.colToX(center)/s;
  const site = kind => field.colToX(spots[kind].col)/s;
  const hands = new Map(), sites = new Map(), runs = new Set();
  let ground, fx, table, prize, clearing;
  function part(parent,name,x=0,y=0,w=0,h=0,art='') {
    const n=document.createElement('div');
    n.className='cabin-home-'+name;
    n.setAttribute('aria-hidden','true');
    n.style.cssText=`position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;pointer-events:none`;
    if (art) {
      Object.assign(n.dataset,{art,place});
      n.innerHTML=homesteadArt(art,place);
      n.style.filter='drop-shadow(0 2px 2px #31162891)';
    }
    parent.append(n);
    return n;
  }
  function layers() {
    if (ground) return;
    ground=part(effects.parentNode || effects,'ground');
    fx=part(effects,'fx');
    for (const n of [ground,fx]) n.style.transform=`scale(${s})`;
    ground.style.zIndex='16';
  }
  function play(n,frames,ms,delay=0,remove=false) {
    if (!n?.animate || ctx.reduced()) {
      if (remove) n?.remove();
      return;
    }
    const a=n.animate(frames,{duration:ms,delay,fill:'backwards',easing:'linear'});
    runs.add(a);
    a.onfinish=()=>{
      runs.delete(a);
      if (remove) n.remove();
    };
  }
  function shine(x,y,kind,delay=0) {
    if (ctx.reduced()) return;
    for (const side of [-1,1]) {
      const n=part(fx,'shine',x-9+side*20,y-9+side*5,18,18);
      n.style.background=tones[kind][0];
      n.style.clipPath='polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)';
      play(n,[{opacity:0,scale:'.3'},{opacity:1,scale:'1.2'},{opacity:0,translate:side*12+'px -18px'}],
        370,delay+(side+1)*50,true);
    }
  }
  function scout() {
    layers();
    if (!clearing && ctx.world && !ctx.world.classList.contains('has-custom-art')) {
      clearing=part(ctx.world,'woods',0,0,field.width,field.tierTopY(-1));
      clearing.style.zIndex='3';
      clearing.dataset.place=place;
      clearing.innerHTML=woodlandArt(place);
      play(clearing,[{opacity:0},{opacity:1}],490);
    }
    for (const kind of materials) {
      if (sites.has(kind)) continue;
      const mark=part(ground,'scout',site(kind),floor);
      sites.set(kind,mark);
      Object.assign(mark.dataset,{kind,place});
      const ring=part(mark,'ring',-37,-11,74,16);
      const color=tones[kind][1];
      ring.style.cssText+=`;border:2px solid ${color};border-radius:50%;background:${color}40;box-shadow:0 0 12px ${color}`;
      const map=part(mark,'map',-21,-67,42,42,'map');
      const pin=part(mark,'pin',-7,-21,14,11);
      pin.style.cssText+=`;background:${color};clip-path:polygon(0 0,100% 0,50% 100%)`;
      play(map,[{scale:'.6',opacity:0},{translate:'0 -10px',rotate:'-8deg'},{translate:'0 3px'},{translate:'0 0'}],510);
      play(ring,[{scale:'.4',opacity:0},{scale:'1.12',opacity:1},{scale:'1'}],440);
    }
  }
  function resource(kind,done) {
    layers();
    const [art,w,h]=resources[kind][done?1:0];
    const old=sites.get(kind);
    if (old?.dataset.art===art) return;
    old?.remove();
    const x=site(kind), fit=Math.min(1,2*x/w);
    const n=part(ground,'resource',x-w*fit/2,floor-h*fit,w*fit,h*fit,art);
    n.dataset.kind=kind;
    n.style.transformOrigin='50% 100%';
    sites.set(kind,n);
    play(n,[{opacity:0,scale:'.65 .24'},{opacity:1,scale:'.95 1.07',offset:.58},
      {scale:'1.04 .96'},{scale:'1'}],done?210:480);
    shine(x,floor-h*fit*.72,kind,done?0:210);
  }
  function reveal() {
    for (const kind of materials) resource(kind,false);
  }
  function bench() {
    layers();
    if (table) return;
    table=part(ground,'bench',desk-42,floor-52,84,52,'bench');
    table.style.transformOrigin='50% 100%';
    play(table,[{opacity:0,translate:'0 -23px'},{opacity:1,scale:'1.15 .8'},{scale:'.95 1.06'},{scale:'1'}],350);
  }
  function hold(role,kind,dir,tool) {
    layers();
    hands.get(role)?.node.remove();
    prize?.remove();
    const art=tool ? (kind==='wood'?'axe':'pick') : kind;
    const node=part(fx,tool?'tool':'load',0,0,tool?54:38,tool?54:38,art);
    Object.assign(node.dataset,{role,kind});
    node.style.transformOrigin=tool?'27px 45px':'50% 50%';
    const item={node,dir,tool};
    hands.set(role,item);
    follow(item,role);
    return node;
  }
  function follow(item,role) {
    const hand=ctx.hand(role), foot=ctx.point(role);
    const {node,dir,tool}=item;
    item.x=(foot.x+dir*Math.abs(hand.x-foot.x))/s+(tool?0:dir*10);
    item.y=hand.y/s+(tool?0:13);
    node.style.left=item.x-(tool?27:19)+'px';
    node.style.top=item.y-(tool?45:19)+'px';
  }
  function swing(role,kind,dir) {
    const tool=hold(role,kind,dir,true);
    tool.style.transform=`scaleX(${dir})`;
    tool.style.rotate=dir*24+'deg';
    play(tool,[{rotate:dir*24+'deg'},{rotate:dir*-32+'deg',offset:.31},
      {rotate:dir*(kind==='wood'?102:119)+'deg',offset:.56},{rotate:dir*81+'deg',offset:.68},{rotate:dir*24+'deg'}],355);
    play(ctx.pet(role)?.querySelector('.cabin-pet-body'),[{rotate:'0deg'},{rotate:-7*dir+'deg',offset:.31},
      {rotate:dir*9+'deg',scale:'1.08 .9',offset:.56},{rotate:'0deg',scale:'1'}],355);
    play(sites.get(kind),[{rotate:'0deg'},{rotate:dir*(kind==='wood'?5:2)+'deg',translate:dir*3+'px 0'},
      {rotate:-dir*2+'deg'},{rotate:'0deg',translate:'0 0'}],155,198);
    if (ctx.reduced()) return;
    const wood=kind==='wood', x=site(kind)-dir*(wood?9:21), y=floor-(wood?33:26);
    for (let i=0;i<6;i++) {
      const chip=part(fx,'chip',x,y,5+i%3,wood?4:6);
      chip.style.background=tones[kind][i%4];
      chip.style.boxShadow='inset 1px 1px #fff8,0 1px 1px #29141a80';
      const dx=(i%2?1:-1)*dir*(14+i*4);
      play(chip,[0,.15,.3,.5,.75,1].map(t=>({
        offset:t,opacity:t===0||t===1?0:1,rotate:dx*t*5+'deg',
        translate:`${dx*t}px ${(floor-y)*t-4*t*(1-t)*(22+i%3*12)}px`,
      })),330+i*14,198,true);
    }
  }
  function collect(role,kind,dir) {
    const n=hold(role,kind,dir,false);
    const {x,y}=hands.get(role);
    play(n,[{translate:`${site(kind)-x}px ${floor-y-14}px`,scale:'.52'},
      {translate:`${(site(kind)-x)*.45}px -34px`,rotate:-dir*15+'deg'},{translate:'0 0',scale:'1'}],270);
  }
  function drop(role,kind) {
    const held=hands.get(role);
    if (!held) return;
    hands.delete(role);
    const {node,x,y,dir}=held;
    node.className='cabin-home-drop';
    const dx=desk-dir*10-x, dy=floor-36-y;
    play(node,Array.from({length:10},(_,i)=>{
      const t=i/9;
      return {translate:`${dx*t}px ${dy*t-175*t*(1-t)}px`,rotate:dir*t*22+'deg',scale:1-.52*t};
    }),360,0,true);
    play(table,[{scale:'1'},{scale:'1.06 .86'},{scale:'1'}],190,330);
    shine(desk-dir*9,floor-38,kind,285);
  }
  function craft(tool) {
    layers();
    prize?.remove();
    prize=part(fx,'craft',desk-32,floor-117,64,64,tool);
    prize.style.filter='drop-shadow(0 0 4px #fff9cd) drop-shadow(0 0 10px #ffad28)';
    prize.style.rotate=tool==='axe'?'18deg':'-18deg';
    if (ctx.reduced() || !prize.animate) return;
    play(prize,[{opacity:0,translate:'0 43px',scale:'.4'},{opacity:1,translate:'0 -6px',scale:'1.09',offset:.34},
      {opacity:1,translate:'0 0',scale:'1',offset:.79},{opacity:0,translate:'0 -16px',scale:'.85'}],880,0,true);
    shine(desk,floor-86,tool==='axe'?'wood':'stone',170);
  }
  function tick() {
    for (const [role,item] of hands) follow(item,role);
  }
  function clear() {
    for (const a of runs) a.cancel();
    runs.clear();
    hands.clear();
    sites.clear();
    ground?.remove();
    fx?.remove();
    clearing?.remove();
    ground=fx=table=prize=clearing=null;
  }
  return {scout,reveal,bench,swing,collect,drop,craft,spent:kind=>resource(kind,true),build:clear,tick,clear};
}
