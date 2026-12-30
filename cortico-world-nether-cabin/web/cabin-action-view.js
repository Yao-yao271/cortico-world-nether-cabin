import { BLOCK_TYPE_MAP } from './cabin-blocks.js';

const svg = (w, h, art) => `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${art}</svg>`;
export const pickaxeArt = svg(24,26,`
  <path fill="#41263b" d="M9 1H15V3H18V4H20V6H22V8H23V12H21V10H19V9H17V8H14V25H10V8H7V9H5V10H3V12H1V8H2V6H4V4H6V3H9Z"/>
  <path fill="#157590" d="M2 8H3V6H5V5H7V4H17V5H19V6H21V8H22V10H21V9H19V8H17V7H7V8H5V9H3V10H2Z"/>
  <path fill="#39e8d8" d="M3 7H5V5H7V4H17V5H19V7H17V6H7V7H5V8H3Z"/>
  <path fill="#efffff" d="M4 6H6V5H8V4H10V5H8V6H6V7H4ZM15 4H17V5H15Z"/>
  <path fill="#ba592d" d="M11 5H13V24H11Z"/><path fill="#ffcc78" d="M11 7H12V24H11Z"/>
  <path fill="#ffad36" d="M10 2H14V7H10ZM10 15H14V18H10ZM10 22H14V24H10Z"/>
  <path fill="#fff3b2" d="M10 2H13V4H10ZM10 15H12V17H10Z"/>`);
const paw = svg(9,8,`
  <path fill="#542f42" d="M2 0H7V1H8V2H9V6H8V7H7V8H2V7H1V6H0V2H1V1H2Z"/>
  <path fill="#ffc382" d="M2 1H7V2H8V6H7V7H2V6H1V2H2Z"/>
  <path fill="#fff4d6" d="M2 1H7V2H8V4H7V5H2V4H1V2H2Z"/>`);
const star = svg(12,12,`
  <path fill="#813c32" d="M5 0H7V2H8V4H12V7H10V8H9V12H7V11H5V12H3V8H2V7H0V4H4V2H5Z"/>
  <path fill="#ffbf26" d="M5 2H7V4H8V5H11V6H9V7H8V10H7V9H5V10H4V7H3V6H1V5H5Z"/>
  <path fill="#ffffc0" d="M5 3H6V5H8V6H6V8H5V6H3V5H5Z"/>`);
const shock = svg(14,20,`
  <path fill="#602639" d="M2 0H9V2H10V7H9V12H8V13H9V18H8V19H2V18H1V13H2V12H1V7H0V2H2Z"/>
  <path fill="#fa5145" d="M2 1H8V2H9V7H8V11H7V12H3V11H2V7H1V2H2ZM3 14H7V18H3Z"/>
  <path fill="#fff7b0" d="M2 2H5V4H4V9H3V6H2ZM3 14H5V16H3ZM12 3H14V7H12V9H10V6H12Z"/>`);
const puff = svg(16,9,`
  <path fill="#c58867" d="M0 5H2V3H4V1H8V2H10V4H13V6H16V8H2V7H0Z"/>
  <path fill="#ffe6b8" d="M1 5H3V3H5V1H8V3H9V5H13V6H14V7H2V6H1Z"/>
  <path fill="#fff5de" d="M4 3H5V2H8V3H6V4H4Z"/>`);
const streak = svg(28,16,'<path fill="#fff8c7" d="M0 1H19L28 3H8ZM4 8H14L26 9H11ZM0 14H14L20 15H6Z"/>');
const cracks = [
  'M3 1L8 5L6 7L9 9L7 11',
  'M8 8L12 6L11 4L15 2M7 10L3 11L4 13L1 16',
  'M8 8L11 11L13 10L14 15M6 7L2 6L0 4M11 11L9 13L10 16M8 5L10 2L9 0',
];

// All props live on the effects layer. Body animations use individual CSS properties so
// the existing facing transform, walking rig and native figure iframe stay untouched.
export function createActionView(ctx) {
  const actors = new Map(), bursts = new Set();
  let flying, fracture;
  function part(parent, name, x=0, y=0, w=0, h=0, art='') {
    const node = document.createElement('div');
    node.className = 'cabin-action-' + name;
    node.setAttribute('aria-hidden','true');
    node.style.cssText = `position:absolute;pointer-events:none;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    if (art) node.innerHTML = art;
    parent.append(node);
    return node;
  }
  function play(owner, node, frames, ms, extra) {
    if (!node?.animate || ctx.reduced()) return;
    const animation = node.animate(frames,{duration:ms,fill:'both',easing:'ease-out',...extra});
    owner.animations.push(animation);
    return animation;
  }
  function dispose(owner) {
    if (!owner) return;
    owner.animations.forEach(a=>a.cancel());
    owner.root.remove();
  }
  function tile(parent, block, flying=false) {
    const ratio = (block.width || 1) / (block.height || 1);
    const w = Math.min(1,ratio)*34, h = Math.min(1,1/ratio)*34;
    const node = part(parent, flying?'projectile':'block',-w/2,-h/2,w,h);
    node.dataset.type = block.type;
    ctx.skin(node,block.type,block.state);
    const art = node.firstElementChild;
    if (art) art.style.cssText = 'display:block;width:100%;height:100%;object-fit:fill;image-rendering:pixelated';
    node.style.filter = 'drop-shadow(0 2px 1px #2a152bbd)';
    return node;
  }
  function follow(role, actor) {
    const {root,kind,dir} = actor;
    const {x,y} = kind==='mine' || kind==='throw' || actor.held ? ctx.hand(role) : ctx.point(role);
    const s = ctx.scale();
    root.style.transform = `translate(${x}px,${y}px) scale(${dir*s},${s})`;
  }
  function pose(role, kind, dir=1, block=null) {
    const old = actors.get(role);
    if (old && old.kind===kind && old.dir===dir && old.block===block && kind!=='mine') return;
    dispose(old);
    actors.delete(role);
    if (kind==='idle') return;
    const root = part(ctx.effects,'pose');
    Object.assign(root.dataset,{role,kind});
    const actor = {root,kind,dir,block,animations:[]};
    actors.set(role,actor);
    const body = ctx.pet(role)?.querySelector('.cabin-pet-body');
    const lean = (ms, frames) => play(actor,body,frames.map(([at,angle,x,y,lift=0])=>({
      offset:at,rotate:angle*dir+'deg',scale:x+' '+y,translate:'0 '+lift+'px',
    })),ms);
    if (kind==='mine') {
      const hand = ctx.hand(role);
      const angle = block ? Math.atan2(block.y-hand.y,(block.x-hand.x)*dir)*180/Math.PI + 90 : 112;
      const strike = Math.max(32,Math.min(146,angle));
      const tool = part(root,'pick',-24,-40,48,52,pickaxeArt);
      tool.style.transformOrigin = '24px 40px';
      tool.style.rotate = '34deg';
      play(actor,tool,[{rotate:'26deg'},{offset:.34,rotate:'-34deg'},
        {offset:.61,rotate:strike+'deg'},{offset:.72,rotate:(strike-17)+'deg'},{rotate:'26deg'}],330,{easing:'linear'});
      part(root,'grip',-7,-6,14,13,paw);
      lean(330,[[0,0,1,1],[.33,-9,.96,1.06],[.61,12,1.1,.86],[1,0,1,1]]);
    } else if (block && ['carry','windup','catch'].includes(kind)) {
      const load = actor.held = part(root,'load',13,14);
      const box = tile(load,block);
      box.style.scale = dir+' 1';
      part(load,'grip',-23,2,14,13,paw);
      part(load,'grip',9,2,14,13,paw);
      if (kind==='windup') {
        // From the hands at (+35,-30) to the launch point at (+31,-70) in pet space.
        load.style.transform = 'translate(-4px,-40px) rotate(6deg)';
        play(actor,load,[{transform:'none'},{offset:.65,transform:'translate(-23px,-57px) rotate(-15deg)'},
          {transform:load.style.transform}],300,{easing:'ease-in-out'});
        lean(300,[[0,0,1,1],[.4,-3,1.08,.92],[.75,-12,.98,1.03],[1,2,1,1]]);
      } else if (kind==='catch') {
        play(actor,load,[{translate:'0 0'},{translate:'-10px 6px'},{translate:'0 0'}],320);
        lean(320,[[0,0,1,1],[.35,-10,1.14,.84],[.72,3,.95,1.04],[1,0,1,1]]);
      } else {
        play(actor,load,[{translate:'4px 14px'},{translate:'0 -5px'},{translate:'0 0'}],280);
      }
    } else if (kind==='throw') {
      const trail = part(root,'throw',-2,-22,47,24,streak);
      trail.style.rotate = '-18deg';
      play(actor,trail,[{opacity:0,translate:'-14px 5px'},{opacity:1},{opacity:0,translate:'22px -8px'}],250);
      lean(350,[[0,2,1,1],[.32,16,1.02,.9],[.72,-4,.96,1.05],[1,0,1,1]]);
    } else if (kind==='stumble') {
      lean(650,[[0,0,1,1],[.24,-23,.95,1.05,-9],[.48,-13,1.2,.64,4],[.7,-5,.98,.94],[1,-8,1.08,.82,2]]);
      for (const x of [-28,0,28]) {
        const n = part(root,'star',x-10,x?-89:-99,20,20,star);
        play(actor,n,[{scale:'.2',opacity:0},{scale:'1.25',rotate:'-30deg',opacity:1},
          {scale:'1',rotate:'18deg',translate:'5px 6px'}],530,{delay:2*(x+28)});
      }
    } else if (kind==='surprise') {
      const n = part(root,'surprise',26,-107,23,33,shock);
      play(actor,n,[{scale:'.4',translate:'0 12px'},{scale:'1.25',translate:'0 -6px'},{scale:'1'}],360);
      lean(420,[[0,0,1,1],[.28,-7,.92,1.12,-5],[.6,0,1.1,.89],[1,0,1,1]]);
    } else if (kind==='chase') {
      part(root,'speed',-59,-39,28,16,streak);
      lean(190,[[0,0,1,1],[1,8,1,.97]]);
      if (!ctx.reduced()) for (let i=0;i<3;i++) {
        const dust = part(root,'dust',-32,-10,24,14,puff);
        play(actor,dust,[{opacity:0,scale:'.4'},{opacity:.9,scale:'.85',offset:.25},
          {opacity:0,scale:'1.3',translate:`-43px ${-8-i*6}px`}],510,{iterations:Infinity,delay:i*170});
      }
    }
    follow(role,actor);
  }
  function projectile(block, point, rotation=0) {
    if (!block || !point) {
      flying?.node.remove();
      flying = null;
      return;
    }
    if (flying?.block!==block) {
      flying?.node.remove();
      flying = {block,node:tile(ctx.effects,block,true)};
    }
    flying.node.style.transform = `translate(${point.x}px,${point.y}px) rotate(${ctx.reduced()?0:rotation}deg) scale(${ctx.scale()})`;
  }
  function hit(block, progress, dir=1) {
    fracture?.remove();
    fracture = null;
    if (!block) return;
    const {x,y,width:w,height:h} = block;
    const paths = cracks.slice(0,Math.round(progress*3)).join(' ');
    fracture = part(ctx.effects,'hit',x-w/2,y-h/2,w,h,svg(16,16,
      `<path d="${paths}" fill="none" stroke="#fff5bf" stroke-width="2"/><path d="${paths}" fill="none" stroke="#2b1426"/>`));
    fracture.dataset.progress = String(progress);
    if (ctx.reduced() || !fracture.animate) return;
    const burst = {root:part(ctx.effects,'chips',x,y),animations:[]};
    bursts.add(burst);
    const {color,accent} = BLOCK_TYPE_MAP[block.type] || {};
    const ms = progress===1 ? 480 : 310;
    for (let i=0;i<(progress===1?9:5);i++) {
      const size = (5+i%3*2)*ctx.scale();
      const chip = part(burst.root,'chip',0,0,size,size);
      chip.style.background = i%4 ? color || '#ebaa69' : '#ffe589';
      chip.style.boxShadow = `inset 0 -2px ${accent || '#b96c3c'},inset 1px 1px #fff8`;
      const dx = (i%2 ? -1:1)*dir*(.25+(i*3%7)*.19)*w, dy = (.48+i%4*.23)*h;
      play(burst,chip,[0,.2,.4,.6,.8,1].map(t=>({
        transform:`translate(${dx*t}px,${h*.55*t-4*dy*t*(1-t)}px) rotate(${126*t*dir}deg)`,
      })),ms,{easing:'linear'});
    }
    const glow = part(burst.root,'flash',-13,-13,26,26,star);
    play(burst,glow,[{scale:'1.3'},{scale:'0'}],145);
    play(burst,burst.root,[{opacity:1},{opacity:1,offset:.6},{opacity:0}],ms).onfinish = () => {
      bursts.delete(burst);
      dispose(burst);
    };
  }
  function tick() {
    for (const [role,actor] of actors) follow(role,actor);
  }
  function clear() {
    actors.forEach(dispose);
    actors.clear();
    bursts.forEach(dispose);
    bursts.clear();
    projectile(null);
    hit(null);
  }
  return {pose,projectile,hit,tick,clear};
}
