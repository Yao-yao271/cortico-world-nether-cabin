// Wooden cabin. The field owns mutations, the view owns input, timers and motion.
import { BLOCK_TYPES, BLOCK_TYPE_MAP, ROOM_SCALES, baseCellSize, bedBlanketSvg, bedSlotCol, blockDims, blockSvg, CabinBlockField, isSolid } from './cabin-blocks.js';
import { BLUEPRINTS, getBlueprint, serializeBlueprint } from './cabin-blueprints.js';
import { SKIT_CATALOG, createCabinChoreo, listAvailableSkits } from './cabin-choreo.js';
import { createCabinLife } from './cabin-life.js';
import { cabinClock } from './cabin-clock.js';
import { createTrail, roomDoorCells } from './cabin-trail.js';
import { findResidences, furnishResidence, MAX_ROOMS } from './cabin-residence.js';
import { createCompany, furnishRoom } from './cabin-company.js';
import { canLift, createBlockActions, deliveryPlan } from './cabin-actions.js';
import { createActionView, pickaxeArt } from './cabin-action-view.js';
import { createHomestead } from './cabin-homestead.js';
import { createHomesteadView } from './cabin-homestead-view.js';
import { homesteadArt } from './cabin-homestead-art.js';
import { PLACES, PRIORITIES, planLabel } from './cabin-council.js';
import { renderCouncil } from './cabin-council-view.js';
import { HOUSE_STYLES, houseSteps } from './cabin-homestead-plan.js';
import { MOMENTS, createCabinMoments } from './cabin-moments.js';
import { createMomentView } from './cabin-moment-view.js';
import { momentArt } from './cabin-moment-art.js';
import { createParlor, parlorLanding } from './cabin-parlor.js';
import { createParlorView, parlorMenu } from './cabin-parlor-view.js';
import { createHallView } from './cabin-hall.js';
import { isParlor, isArcade } from './cabin-parlor-data.js';
import { parlorArt } from './cabin-parlor-art.js';
import { customArtUrl } from './custom-art.js';
import { createPortalSvgMarkup } from './portal-layout.js';
const PORTAL_W = 82;
const PORTAL_H = 104;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function createCabinBackdropSvg() {
  const planks = [];
  const plankColors = ['#5c3820', '#694127', '#73482c', '#54331d'];
  for (let i = 0; i < 12; i++) {
    const y = i * 56;
    const fill = plankColors[i % plankColors.length];
    planks.push(`<rect x="0" y="${y}" width="1280" height="54" fill="${fill}"/>`);
    planks.push(`<rect x="0" y="${y + 54}" width="1280" height="2" fill="#3b2213"/>`);
    const seamX = 160 + ((i * 211) % 880);
    planks.push(`<rect x="${seamX}" y="${y}" width="2" height="54" fill="#3b2213" opacity="0.65"/>`);
    planks.push(`<rect x="${(seamX + 420) % 1180}" y="${y + 18}" width="44" height="3" fill="#8c5b39" opacity="0.35"/>`);
  }

  const snow = Array.from({ length: 34 }, (_, i) =>
    `<rect x="${(i*43)%168-8}" y="${(i*31)%178-40}" width="${i%3+2}" height="${i%3+2}" opacity="${.4+(i%6)*.1}"/>`).join('');
  const windowMarkup = (wx) => `
    <g transform="translate(${wx}, 136)">
      <rect x="-8" y="-8" width="176" height="156" fill="#382012"/>
      <rect x="-4" y="-4" width="168" height="148" fill="#6d4327"/>
      <rect x="4" y="4" width="152" height="128" fill="#0f172a"/>
      <rect x="4" y="4" width="152" height="72" fill="#172554"/>
      <rect x="20" y="20" width="4" height="4" fill="#fef08a"/>
      <rect x="52" y="34" width="3" height="3" fill="#e0f2fe"/>
      <rect x="82" y="16" width="4" height="4" fill="#bae6fd"/>
      <rect x="132" y="42" width="3" height="3" fill="#fef08a"/>
      <rect x="108" y="18" width="22" height="22" fill="#fde68a"/>
      <rect x="116" y="16" width="16" height="18" fill="#172554"/>
      <polygon points="14,132 34,82 54,132" fill="#0c1f2e"/>
      <polygon points="44,132 68,74 92,132" fill="#10293b"/>
      <polygon points="88,132 114,84 140,132" fill="#0c1f2e"/>
      <svg x="4" y="4" width="152" height="128" overflow="hidden">
        <g class="cabin-precipitation" fill="#edf2ff">${snow}</g>
      </svg>
      <rect x="77" y="4" width="6" height="128" fill="#4a2c18"/>
      <rect x="4" y="66" width="152" height="6" fill="#4a2c18"/>
      <rect x="-12" y="136" width="184" height="14" fill="#8b5735"/>
      <rect x="-12" y="136" width="184" height="3" fill="#b3784e"/>
    </g>`;

  return `<svg class="cabin-backdrop-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
    <defs>
      <radialGradient id="cabin-hearth-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffcf6e" stop-opacity="0.52"/>
        <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${planks.join('')}
    <!-- Corner vertical log beams -->
    <rect x="0" y="0" width="44" height="720" fill="#3a2112"/>
    <rect x="34" y="0" width="10" height="720" fill="#52301b"/>
    <rect x="1236" y="0" width="44" height="720" fill="#3a2112"/>
    <rect x="1236" y="0" width="10" height="720" fill="#52301b"/>
    <rect x="0" y="0" width="1280" height="22" fill="#382012"/>
    <rect x="0" y="22" width="1280" height="6" fill="#5c3820"/>
    <!-- Two starry night windows -->
    ${windowMarkup(130)}
    ${windowMarkup(990)}
    <!-- Center wooden shelf with pixel books -->
    <g transform="translate(500, 148)">
      <rect x="0" y="54" width="280" height="12" fill="#462916"/>
      <rect x="0" y="54" width="280" height="4" fill="#8b5735"/>
      <rect x="26" y="66" width="12" height="16" fill="#382012"/>
      <rect x="242" y="66" width="12" height="16" fill="#382012"/>
      <rect x="22" y="14" width="14" height="40" fill="#e05a47"/>
      <rect x="36" y="20" width="12" height="34" fill="#4e9af1"/>
      <rect x="48" y="10" width="16" height="44" fill="#f2c94c"/>
      <rect x="64" y="22" width="12" height="32" fill="#6fcf97"/>
      <rect x="76" y="16" width="14" height="38" fill="#a78bfa"/>
      <rect x="190" y="18" width="14" height="36" fill="#fb923c"/>
      <rect x="204" y="12" width="15" height="42" fill="#60a5fa"/>
      <rect x="219" y="24" width="13" height="30" fill="#f472b6"/>
      <rect x="234" y="30" width="22" height="24" fill="#cbd5e1"/>
      <rect x="256" y="34" width="6" height="14" fill="#94a3b8"/>
    </g>
    <!-- Glowing warm hearth wall lantern -->
    <g class="cabin-hearth" transform="translate(640, 310)">
      <circle cx="0" cy="0" r="145" fill="url(#cabin-hearth-glow)"/>
      <rect x="-4" y="-34" width="8" height="14" fill="#292524"/>
      <rect x="-18" y="-20" width="36" height="6" fill="#44403c"/>
      <rect x="-14" y="-14" width="28" height="32" fill="#78350f"/>
      <rect x="-10" y="-10" width="20" height="24" fill="#f59e0b"/>
      <rect x="-7" y="-7" width="14" height="18" fill="#fef3c7"/>
      <rect x="-3" y="-3" width="6" height="10" fill="#ffffff"/>
      <rect x="-18" y="18" width="36" height="6" fill="#44403c"/>
    </g>
    <!-- Cozy wood floorboards & purple-and-gold starry rug near floor -->
    <rect x="0" y="616" width="1280" height="104" fill="#462916"/>
    <rect x="0" y="616" width="1280" height="4" fill="#82502f"/>
    <rect x="0" y="648" width="1280" height="2" fill="#321c0e"/>
    <rect x="0" y="682" width="1280" height="2" fill="#321c0e"/>
    <g transform="translate(360, 628)">
      <rect x="0" y="0" width="560" height="48" fill="#4c1d95"/>
      <rect x="8" y="4" width="544" height="40" fill="#6b21a8"/>
      <rect x="8" y="4" width="544" height="4" fill="#fbbf24"/>
      <rect x="8" y="40" width="544" height="4" fill="#fbbf24"/>
      <rect x="8" y="4" width="6" height="40" fill="#fbbf24"/>
      <rect x="546" y="4" width="6" height="40" fill="#fbbf24"/>
      <rect x="92" y="18" width="8" height="8" fill="#fde68a"/>
      <rect x="276" y="16" width="10" height="10" fill="#fef08a"/>
      <rect x="458" y="18" width="8" height="8" fill="#fde68a"/>
      <rect x="184" y="24" width="6" height="6" fill="#e9d5ff"/>
      <rect x="368" y="24" width="6" height="6" fill="#e9d5ff"/>
    </g>
  </svg>`;
}

const problems = {
  invalid:'这里不能放，请检查图层', occupied:'格子已占用，按 Shift 可替换', unsupported:'小床需要放在地面或稳固方块上', limit:'达到上限，请先挖掘或调高数量',
  short:'积木不足，请补充库存', full:'成品已满，先用掉一些吧', recipe:'这两种材料无法合成', empty:'材料已移走',
};
const label = type => BLOCK_TYPE_MAP[type].label;
const direction = {right:'left',left:'up',up:'right'};
const symbol = {right:'→',left:'←',up:'↑'};
const interactive = new Set(['lever','door','lantern','noteblock','piston','tnt','chest','workbench','crystal','slime','bed','cushion']);
function el(parent, tag, name, text) {
  const node = document.createElement(tag);
  if (name?.startsWith('#')) node.id = name.slice(1);
  else if (name) node.className = name;
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}
function button(parent, text, action, title=text) {
  const node = el(parent,'button','',text);
  node.type = 'button';
  node.title = title;
  node.setAttribute('aria-label',title);
  node.dataset.action = action;
  return node;
}

// Weighted search over standing cells with strict 2-tile headroom, 1x2 door traversal,
// 1-tile gap hopping, safe drop limit, and optional duo avoidance.
export function walkingPath(field, from, to, { avoidCols = null, maxDrop = 4 } = {}) {
  const passable = (x, y) => {
    if (!field.inside(x, y)) return false;
    const b = field.at(x, y);
    return !isSolid(b) || b.type === 'door';
  };
  const doorAt = (x, y) => {
    for (const r of [y, y + 1]) {
      const b = field.at(x, r);
      if (b?.type === 'door' && !b.state.open) return b;
    }
    return null;
  };
  const start = { col: clamp(from.col, 0, field.cols - 1), row: clamp(from.row, 0, Math.max(0, field.maxRows - 1)) };
  const goal = { col: clamp(to.col, 0, field.cols - 1), row: clamp(to.row, 0, Math.max(0, field.maxRows - 1)) };
  const avoid = avoidCols instanceof Set ? avoidCols : (Array.isArray(avoidCols) ? new Set(avoidCols) : null);
  const startKey = start.col + ',' + start.row;
  const distMap = new Map([[startKey, 0]]);
  const open = [{ ...start, cost: 0, action: 'walk', prev: null }];
  let best = open[0];
  const score = p => Math.abs(p.col - goal.col) * 3 + Math.abs(p.row - goal.row);
  const hasHeadroom = (col, row) => passable(col, row) && passable(col, row + 1);
  const hasSupport = (col, row) => row === 0 || (field.inside(col, row - 1) && isSolid(field.at(col, row - 1)));
  const settleDown = (col, startRow) => {
    let r = startRow;
    while (r > 0 && passable(col, r - 1)) r--;
    return r;
  };
  const push = (prev, col, row, action, stepCost) => {
    if (avoid && col !== goal.col && avoid.has(col)) stepCost += 2.5;
    const cost = prev.cost + stepCost;
    const k = col + ',' + row;
    if (cost >= (distMap.get(k) ?? Infinity)) return;
    distMap.set(k, cost);
    const node = { col, row, action, cost, prev };
    open.push(node);
    if (score(node) < score(best) || (score(node) === score(best) && node.cost < best.cost)) best = node;
  };

  while (open.length) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[bestIdx].cost) bestIdx = i;
    const p = open.splice(bestIdx, 1)[0];
    const pk = p.col + ',' + p.row;
    if (p.cost > (distMap.get(pk) ?? Infinity)) continue;
    if (p.col === goal.col && p.row === goal.row) { best = p; break; }

    for (const dc of [-1, 1]) {
      const col = p.col + dc;
      if (col < 0 || col >= field.cols) continue;

      // 1. Flat walk or drop down (bounded by maxDrop)
      if (hasHeadroom(col, p.row)) {
        const landedRow = settleDown(col, p.row);
        const drop = p.row - landedRow;
        if (drop <= maxDrop) {
          const action = drop > 0 ? 'drop' : (doorAt(col, landedRow) ? 'openDoor' : 'walk');
          push(p, col, landedRow, action, drop > 0 ? 1 + drop * 0.45 : 1);
        }
      } else if (hasSupport(col, p.row + 1) && passable(p.col, p.row + 2) && hasHeadroom(col, p.row + 1)) {
        // 2. Step up 1 tile
        push(p, col, p.row + 1, 'stepUp', 1.45);
      }

      // 3. Hop across a 1-tile pit gap if the far edge has solid support at same height
      const farCol = p.col + dc * 2;
      if (farCol >= 0 && farCol < field.cols && p.row > 0 &&
          hasHeadroom(col, p.row) && !hasSupport(col, p.row) &&
          hasHeadroom(farCol, p.row) && hasSupport(farCol, p.row) &&
          passable(col, p.row + 2)) {
        push(p, farCol, p.row, 'hopGap', 1.85);
      }
    }
  }
  const path = [];
  for (let p = best; p.prev; p = p.prev) path.unshift({ col: p.col, row: p.row, action: p.action });
  return path;
}

export function createCabinWorld(deps) {
  const { stageRoot, floorOffset, getMotionMode, getBodies, getRoles, placeRole, setFace, playSound, onExitRequest } = deps;
  const roles = () => (getRoles?.() ?? ['host']).filter(Boolean);
  const reduced = () => getMotionMode?.() === 'low' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let trail, indoor, outdoor, cavern, arrivalX;
  const rooms=new Map();
  const plain = () => !!outdoor && field===outdoor;
  const exploring = () => plain() || !!cavern && field===cavern;
  const pan = () => plain() ? trail?.offset || 0 : 0;
  // An unfocused application may report a 0x0 viewport even between two
  // map transitions. Keep using the same grid until the next real resize.
  const viewport = () => deps.viewport?.() ?? {width:innerWidth,height:innerHeight};
  const floorVal = () => exploring() ? clamp(Math.round(viewport().height*.165),76,178) : Math.max(64, floorOffset?.() || 0);
  const now = () => performance.now();
  const timers = new Set(), tiles = new Map(), drops = new Map(), fuses = new Map(), moves = new Map();
  const mining = new Set(), played = new Set(), petMining = new Map(), moveTokens = new Map(), autoCloseDoors = new Map();
  const bedBlankets = new Map(), bedOccupants = new Map(), bubbleCooldowns = new Map();
  const routes = new Map();
  const isMoving = role => routes.has(role) || moves.has(role);
  let landingPending = false;
  let company, companion = 'both', dim = false, sky = 'clear';
  let moments, momentMarks, parlor;
  let actions, actionView, actionCtx, selection, nextPractice, stumbleTimer;
  let home, homeLabel, homeBoard, nextHome;
  let roomScale = 75;
  const petScale = () => plain() ? clamp(field.cellSize/48,.43,1.24) : field.cellSize / 48;
  let field, world, blocks, portalEl, ui, hud, bar, panel, toast, ghost, effects, art, controller, dropGuide, ambiance;
  let drag, pointer, pointerAt, bench, material, grid, mode, layer, slots, slot, dir, bedFacing, safe, exit, noticeTimer;
  let lastEdit, wasHouse, frame, blast, skitTimer, lifeTimer, life, lastRoutine, director, controls, guides, petBench, ambianceSig;
  let blueprints, loading, canSave, autoBuild, saveTimer, savingPlan;
  const sound = (name,b,opts) => playSound?.(name,b?.x,opts);
  function later(fn,ms) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); },ms);
    timers.add(timer);
    return timer;
  }
  function cancel(timer) {
    clearTimeout(timer);
    timers.delete(timer);
  }
  function notice(message) {
    toast.textContent = message;
    cancel(noticeTimer);
    noticeTimer = later(() => { toast.textContent = ''; },2400);
  }
  function skin(node,type,state) {
    const url = customArtUrl(art,'block-'+type);
    if (url) {
      node.replaceChildren();
      const img = el(node,'img','block-custom-art');
      img.alt = '';
      img.draggable = false;
      img.src = url;
    } else node.innerHTML = blockSvg(type,state);
  }
  function setCustomArt(next={}) {
    if (!field) return;
    art = {...next};
    for (const [key,parent,cls] of [['wallpaper',world,'cabin-custom-wallpaper'],['portal',portalEl,'portal-custom-art']]) {
      const url = customArtUrl(art,key);
      const old = parent.querySelector('.'+cls);
      parent.classList.toggle('has-custom-art',!!url);
      if (!url) old?.remove();
      else {
        const img = old || el(parent,'img',cls);
        img.alt = '';
        img.draggable = false;
        img.src = url;
      }
    }
    for (const b of field.blocks) if (tiles.has(b.id)) skin(tiles.get(b.id),b.type,b.state);
    renderBar();
    if (panel.dataset.view === 'palette') palette();
  }
  function markRect(node,x,y,w,h) {
    Object.assign(node.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  }
  function mark(node,x,y,size) {
    markRect(node,x,y,size,size);
  }
  function animate(node,frames,ms,remove=false) {
    if (!reduced() && node.animate) node.animate(frames,{duration:ms,easing:'ease-out',fill:'forwards'});
    if (remove) later(() => node.remove(),ms);
  }
  function spark(b,text='✦',color='#ffe08a',count=5) {
    if (reduced()) return;
    for (let i=0;i<count;i++) {
      const n = el(effects,'i','cabin-spark',text);
      n.style.color = color;
      mark(n,b.x,b.y,14);
      const dx = (Math.random()-.5)*112;
      animate(n,[{translate:'0 0'},{translate:dx+'px -58px',opacity:0}],520+Math.random()*270,true);
    }
  }
  function squishSlimePad(b) {
    if (!field || !b || b.type!=='slime') return;
    const pad = [b];
    for (const dc of [-1,1]) {
      const adj = field.at(b.col+dc,b.row,'fg');
      if (adj?.type==='slime') pad.push(adj);
    }
    for (const blk of pad) {
      const tile = tiles.get(blk.id);
      if (tile && !reduced()) {
        tile.classList.remove('slime-squish');
        void tile.offsetWidth;
        tile.classList.add('slime-squish');
        later(() => tile.classList.remove('slime-squish'),360);
      }
      spark({x:blk.x,y:field.tierTopY(blk.row)},'▪','#86efac',3);
    }
  }
  function sandShower(b,count=14) {
    if (!b || reduced()) return;
    const tile = tiles.get(b.id);
    if (tile) {
      tile.classList.remove('sand-impact');
      void tile.offsetWidth;
      tile.classList.add('sand-impact');
      later(() => tile.classList.remove('sand-impact'),280);
    }
    for (let i=0;i<count;i++) {
      const grain = el(effects,'i','cabin-spark','▪');
      grain.style.color = i%3===0 ? '#fef08a' : i%2===0 ? '#e5cf8e' : '#c9b272';
      mark(grain,b.x+(Math.random()-.5)*40,b.y-18+(Math.random()-.5)*16,10);
      const dx = (Math.random()-.5)*56;
      const dy = 24+Math.random()*38;
      animate(grain,[{translate:'0 0',opacity:1},{translate:`${dx}px ${dy}px`,opacity:0}],360+Math.random()*220,true);
    }
  }
  function spawnTntBlastOverlay(b,isSafe) {
    if (!effects || !b) return;
    const overlay = el(effects,'div','cabin-tnt-blast'+(isSafe ? ' is-safe':''));
    mark(overlay,b.x,b.y,0);
    el(overlay,'div','cabin-tnt-core');
    el(overlay,'div','cabin-tnt-ring');
    el(overlay,'div','cabin-tnt-label',isSafe ? '🎆 砰！烟花！' : '💥 BOOM!');
    later(() => overlay.remove(),740);
    if (!reduced()) {
      for (const node of [world,blocks]) {
        if (!node) continue;
        node.classList.remove('cabin-shake');
        void node.offsetWidth;
        node.classList.add('cabin-shake');
        later(() => node.classList.remove('cabin-shake'),380);
      }
    }
  }
  function fly(type,from,to,ms=410) {
    if (reduced()) return;
    const n = el(effects,'div','cabin-item');
    skin(n,type);
    mark(n,from.x,from.y,28);
    const x = to.x-from.x, y = to.y-from.y;
    animate(n,[{translate:'0 0'},{translate:`${x/2}px ${y/2-64}px`,rotate:'14deg'},
      {translate:`${x}px ${y}px`,rotate:'0deg'}],ms,true);
  }
  function bodyPoint(role) {
    const layout = getBodies?.()?.[role]?.layout;
    const box = layout?.box;
    return { x:layout?.x ?? innerWidth/2, y:deps.getPetGroundY?.(role) ?? (box ? box.y+box.h : field.height-field.floor) };
  }
  function hand(role) {
    const p = bodyPoint(role);
    return getBodies?.()?.[role]?.layout?.duoHand ?? {x:p.x,y:p.y-48};
  }
  function place(role,x,y,face,opts) {
    if (roles().includes(role) && !exit) placeRole?.(role,x,face || (x>=bodyPoint(role).x ? 1:-1),y,opts);
  }
  function stopRoleMotion(role) {
    moveTokens.set(role, (moveTokens.get(role) || 0) + 1);
    const route = routes.get(role);
    routes.delete(role);
    cancelAnimationFrameFor(role);
    deps.stopWalkRole?.(role);
    deps.setPetAirborne?.(role, false);
    route?.onFail?.('cancelled');
  }
  function scheduleDoorAutoClose(door, role) {
    if (!door || !field?.blocks.includes(door) || door.state.powered) return;
    if (autoCloseDoors.has(door.id)) cancel(autoCloseDoors.get(door.id));
    autoCloseDoors.set(door.id, later(() => {
      autoCloseDoors.delete(door.id);
      if (!field || exit || !field.blocks.includes(door) || !door.state.open || door.state.powered) return;
      const occupied = roles().some(r => field.xToCol(bodyPoint(r).x) === door.col);
      if (occupied || routes.has(role)) { scheduleDoorAutoClose(door, role); return; }
      toggle(door, 'pet');
    }, 480));
  }
  function animateArc(role, startX, startY, endX, endY, height, ms, easing='arc', token=null) {
    const face = endX === startX ? (deps.getPetFacing?.(role) || 1) : endX > startX ? 1 : -1;
    const airborne = height > 0 || Math.abs(startY - endY) > 2;
    if (reduced()) height = 0;
    deps.setPetAirborne?.(role, airborne);
    return new Promise(resolve => {
      let last = now(), elapsed = 0;
      const motion = { resolve };
      const step = t => {
        if (!field || exit || !roles().includes(role) || deps.isDragging?.(role) ||
            (token != null && moveTokens.get(role) !== token)) {
          moves.delete(role);
          deps.setPetAirborne?.(role, false);
          return resolve(false);
        }
        elapsed += cabinClock.delta(t - last);
        last = t;
        const u = clamp(elapsed / Math.max(1, ms), 0, 1);
        const yLin = easing === 'gravity'
          ? startY + (endY - startY) * (u * u)
          : startY + (endY - startY) * u - 4 * u * (1 - u) * height;
        place(role, startX + (endX - startX) * u, Math.max(66, yLin), face, { airborne: airborne && u < 1 });
        if (u < 1) motion.frame = cabinClock.request(step);
        else {
          moves.delete(role);
          deps.setPetAirborne?.(role, false);
          resolve(true);
        }
      };
      motion.frame = cabinClock.request(step);
      moves.set(role, motion);
    });
  }
  function jump(role,x,y,height=16,ms=360) {
    if (!role || exit || !roles().includes(role)) return;
    if (bedOccupants.has(role) || deps.getPetMode?.(role) === 'sleep') {
      wakeFromBed(role);
      life?.wake(role, { silent: true });
    }
    const start = bodyPoint(role);
    if (deps.isDragging?.(role)) return;
    if (Math.abs(x - start.x) > field.cellSize * 2.2 || Math.abs(y - start.y) > field.cellSize * 4) {
      return moveRoleToCell(role, field.xToCol(x), Math.round((field.tierTopY(-1) - y) / field.cellSize));
    }
    stopRoleMotion(role);
    const token = moveTokens.get(role);
    void animateArc(role, start.x, start.y, x, y, height, ms, 'arc', token).then(ok => {
      if (ok && height > 35 && moveTokens.get(role) === token) sound('touchdown', {x});
    });
  }
  function cancelAnimationFrameFor(role) {
    const motion = moves.get(role);
    if (!motion) return;
    landingPending = true;
    cabinClock.cancel(motion.frame);
    moves.delete(role);
    motion.resolve(false);
  }
  function routeTo(role, col, row, avoidCols) {
    const start = bodyPoint(role);
    const from = {
      col: field.xToCol(start.x),
      row: clamp(Math.round((field.tierTopY(-1) - start.y) / field.cellSize), 0, field.maxRows - 1),
    };
    if (!field.inside(col, row) || field.colToX(col) > field.width - 32) return null;
    if (from.col === col && from.row === row) return [];
    const path = walkingPath(field, from, {col, row}, {avoidCols});
    const end = path.at(-1);
    return end?.col === col && end.row === row ? path : null;
  }
  function canReach(role, col, row) {
    return routeTo(role, col, row) !== null;
  }
  function moveRoleToCell(role, col, row = 0, opts = {}) {
    const options = typeof opts === 'object' && opts ? opts : {};
    if (!field || !roles().includes(role) || exit || deps.isDragging?.(role)) {
      options.onFail?.('cancelled');
      return 0;
    }
    if (bedOccupants.has(role) || deps.getPetMode?.(role) === 'sleep') {
      wakeFromBed(role);
      life?.wake(role, { silent: true });
    }
    stopRoleMotion(role);
    const avoidCols = options.avoidCols ?? roles()
      .filter(other => other !== role)
      .map(other => field.xToCol(bodyPoint(other).x));
    const path = routeTo(role, col, row, avoidCols);
    if (!path) {
      options.onFail?.('blocked');
      return 0;
    }
    const token = moveTokens.get(role);
    routes.set(role, options);
    const current = () => field && !exit && roles().includes(role) && !deps.isDragging?.(role) && moveTokens.get(role) === token;
    const run = Boolean(options.run);
    const speed = options.speed || (run ? 185 : 78);
    const start = bodyPoint(role);
    const segments = [];
    for (const node of path) {
      const prev = segments.at(-1);
      if (node.action === 'walk' && prev?.action === 'walk' && prev.row === node.row) prev.col = node.col;
      else segments.push({...node});
    }
    if (!segments.length) segments.push({col, row, action:'walk'});
    const margin = 40 * petScale();
    const goalX = clamp(field.colToX(col) + (options.xOffset || 0), margin, field.width - margin);
    let estimate = 0, prevX = start.x, prevY = start.y;
    for (const seg of segments) {
      seg.x = seg === segments.at(-1) ? goalX : clamp(field.colToX(seg.col), margin, field.width - margin);
      seg.y = field.tierTopY(seg.row - 1);
      const dx = Math.abs(seg.x - prevX);
      const dy = Math.abs(seg.y - prevY);
      if (seg.action === 'stepUp') seg.ms = 300;
      else if (seg.action === 'hopGap') seg.ms = 380;
      else if (seg.action === 'drop') seg.ms = Math.max(180, Math.round(Math.sqrt(2 * dy / 1400) * 1000));
      else seg.ms = Math.max(140, Math.round(1000 * dx / speed));
      estimate += seg.ms;
      prevX = seg.x;
      prevY = seg.y;
    }
    const runSegments = async () => {
      let curX = start.x, curY = start.y;
      for (const seg of segments) {
        if (!current()) return false;
        const destX = seg.x, destY = seg.y;
        const distX = Math.abs(destX - curX);
        for (const level of [seg.row, seg.row + 1]) {
          const block = field.at(seg.col, level);
          if (block?.type === 'door' && !block.state.open) {
            toggle(block, 'pet');
            if (!current() || !block.state.open) return false;
            scheduleDoorAutoClose(block, role);
          } else if (isSolid(block)) return false;
        }
        if (seg.action === 'walk' || seg.action === 'openDoor') {
          if (Math.abs(destY - curY) > 4) {
            const settle = Math.max(160, Math.sqrt(2 * Math.abs(destY - curY) / 1400) * 1000);
            if (!await animateArc(role, curX, curY, curX, destY, 0, settle, 'gravity', token) || !current()) return false;
          }
          if (deps.walkRole && distX > 6) {
            const outcome = await deps.walkRole(role, destX, {
              run, yPx: destY, timeoutMs: options.limit ?? Math.ceil(2000 + distX * 1000 / (run ? 90 : 45)),
            });
            if (!current() || outcome !== 'arrived') return false;
            curX = bodyPoint(role).x;
            if (Math.abs(curX - destX) > 6) return false;
            curY = destY;
            continue;
          }
          if (distX > 1 && !await animateArc(role, curX, destY, destX, destY, 0, seg.ms, 'arc', token)) return false;
        } else {
          const drop = seg.action === 'drop';
          const height = drop ? 0 : field.cellSize * (seg.action === 'stepUp' ? .65 : .78);
          const ok = await animateArc(role, curX, curY, destX, destY, height, seg.ms, drop ? 'gravity' : 'arc', token);
          if (!ok || !current()) return false;
          const below = field.surface(seg.col, seg.row - 1);
          if (drop && below?.type === 'slime') {
            squishSlimePad(below);
            sound('slimeBounce', below);
            if (!await animateArc(role, destX, destY, destX, destY, field.cellSize * 2.4, 580, 'arc', token)) return false;
          } else sound('touchdown', {x:destX});
        }
        curX = destX;
        curY = destY;
      }
      return true;
    };
    void runSegments().then(arrived => {
      if (moveTokens.get(role) !== token) return;
      routes.delete(role);
      if (arrived && current()) options.onArrive?.();
      else options.onFail?.('interrupted');
    });
    return estimate;
  }
  function findSafeSpawnCols(targets) {
    if (!field) return [];
    const safeMaxX = field.width - field.portalRightReserve;
    const candidates = [];
    for (let c = 0; c < field.cols; c++) {
      if (field.colToX(c) + field.cellSize * 0.5 > safeMaxX) continue;
      const b0 = field.at(c, 0), b1 = field.at(c, 1);
      if (!isSolid(b0) && !isSolid(b1) && b0?.type!=='bed') {
        candidates.push(c);
      }
    }
    if (!candidates.length) return targets.map((_,i) => Math.min(field.cols - 1,2+i*3));
    const residents = roles().filter(r=>!targets.includes(r));
    const occupied = residents.map(r=>field.xToCol(bodyPoint(r).x));
    return targets.map(role => {
      const target = Number.isFinite(arrivalX) ? arrivalX+(role==='guest'?1.35:-1.35)*field.cellSize :
        plain() ? field.viewWidth*((trail?.state.zone || 0)+(role==='guest' ? .49 : .36)) :
        field.width*(role==='guest' ? .49 : .36);
      const distance = c => Math.abs(field.colToX(c)-target);
      candidates.sort((a,b)=>distance(a)-distance(b));
      const clear = candidates.filter(c => occupied.every(col=>Math.abs(col-c)>=2) &&
        ![c-1,c+1].some(n=>field.at(n,0)?.type==='bed'));
      const next = clear.find(c=>residents.every(r=>canReach(r,c,0))) ?? clear[0] ??
        candidates.find(c=>!occupied.includes(c)) ?? candidates[0];
      occupied.push(next);
      return next;
    });
  }
  function placePetsSafely(targetRoles = roles()) {
    if (!field || exit) return;
    const list = targetRoles.filter(r => roles().includes(r));
    if (!list.length) return;
    const cols = findSafeSpawnCols(list);
    list.forEach((r, i) => {
      stopRoleMotion(r);
      const col = cols[i] ?? cols[0];
      const face = r === 'guest' ? -1 : 1;
      place(r, field.colToX(col), field.tierTopY(-1), face);
    });
  }
  // Only called while mounting an interior, before the room becomes visible.
  // A door lintel beside a chest can divide two otherwise valid spawn tiles.
  function seatArrivalsTogether() {
    if(!trail || exploring() || roles().length!==2)return;
    const exits=roomDoorCells(field);
    const canReturn=from=>{
      let found=0;
      for(const col of exits){
        const end=walkingPath(field,from,{col,row:0}).at(-1) ?? from;
        if(end.col!==col || end.row!==0)continue;
        if(++found===2)return true;
      }
      return false;
    };
    const seats=parlorLanding({roles,field:()=>field,point:bodyPoint,canReach},canReturn);
    if(!seats)return;
    for(const [i,{role,col}] of seats.entries()){
      stopRoleMotion(role);
      place(role,field.colToX(col),field.tierTopY(-1),i ? -1:1);
    }
  }
  function onPetDragMove(role, x, y) {
    if (!field || exit || !effects) return;
    trail?.hoverDoor(mode==='use' && trail.atDoor(x,y));
    if (!dropGuide) dropGuide = el(effects, 'div', 'cabin-drop-guide');
    const col = field.xToCol(x);
    const row = clamp(Math.floor((field.height - field.floor - y) / field.cellSize), 0, field.maxRows - 1);
    const support = field.surface(col, row);
    const atCell = field.at(col, row);
    const level = support ? support.row + 1 : 0;
    const pillow = ['bed', 'cushion'].includes(atCell?.type) ? atCell : field.at(col, level);
    const rest = ['bed', 'cushion'].includes(pillow?.type);
    const py = pillow?.type === 'bed' ? pillow.y : field.tierTopY((rest ? pillow.row : level) - 1);
    const px = rest ? pillow.x : field.colToX(col);
    const w = rest && pillow.type === 'bed' ? field.cellSize * 2 : field.cellSize;
    const kind = pillow?.type === 'bed' ? 'bed' : pillow?.type === 'cushion' ? 'cushion' :
      support?.type === 'slime' ? 'slime' : 'solid';
    dropGuide.hidden = false;
    dropGuide.dataset.kind = kind;
    Object.assign(dropGuide.style, { left: px + 'px', top: py + 'px', width: w + 'px' });
  }
  function onPetDragEnd() {
    if (dropGuide) dropGuide.hidden = true;
    trail?.hoverDoor(false);
  }
  function emitCabinBubble(role, text, ms = 2500, { skit = false, lift = 0 } = {}) {
    if (!text || exit || !roles().includes(role) || !deps.showBubble || company?.busy) return false;
    const freq = deps.getLocalLinesFrequency?.() || 'normal';
    if (freq === 'quiet') return false;
    if (deps.canShowLocalBubble && !deps.canShowLocalBubble(role)) return false;
    const t = now();
    const minGap = freq === 'lively' ? (skit ? 2000 : 4000) : (skit ? 3800 : 10000);
    if (bubbleCooldowns.has(role) && t - bubbleCooldowns.get(role) < minGap) return false;
    bubbleCooldowns.set(role, t);
    deps.showBubble(role, text, ms, lift);
    return true;
  }
  function setPose(role, pose) {
    if (!roles().includes(role) || exit) return;
    if (deps.setPetPose) deps.setPetPose(role, pose);
    else setFace?.(role, pose);
  }
  function renderBedBlanket(bed) {
    if (!effects || !bed) return;
    let node = bedBlankets.get(bed.id);
    if (!node) {
      node = el(effects, 'div', 'cabin-bed-blanket');
      bedBlankets.set(bed.id, node);
    }
    node.dataset.bedId = bed.id;
    markRect(node, bed.x, bed.y, field.cellSize * 2, field.cellSize);
  }
  function releaseBedBlanketIfEmpty(bedId) {
    if (!bedId) return;
    for (const occupant of bedOccupants.values()) {
      if (occupant.id === bedId) return;
    }
    const node = bedBlankets.get(bedId);
    if (node) {
      node.remove();
      bedBlankets.delete(bedId);
    }
  }
  function alignSleepers(bed) {
    const sleepers = [...bedOccupants].filter(([, occupant]) => occupant.id === bed.id);
    const blanket = bedBlankets.get(bed.id);
    if (blanket) {
      const shared = sleepers.length > 1;
      if (blanket.dataset.shared !== String(shared)) {
        blanket.innerHTML = bedBlanketSvg(shared);
        blanket.dataset.shared = String(shared);
      }
      blanket.dataset.facing = sleepers.length === 1
        ? (sleepers[0][1].col === bed.col ? 'left' : 'right')
        : bed.state.facing || 'left';
    }
    for (const [role, occupant] of sleepers) {
      const size = field.cellSize;
      const side = occupant.col === bed.col ? -1 : 1;
      deps.setBedPose?.(role, {
        side, size, shared: sleepers.length > 1, x:field.colToX(occupant.col),
        floor:field.tierTopY(bed.row - 1), center:bed.x, mattress:bed.y,
      });
    }
  }
  function freeSlot(role, bed) {
    return [...bedOccupants].some(([other, occupant]) =>
      other !== role && occupant.id === bed.id && occupant.col === bedSlotCol(bed)) ? 1 : 0;
  }
  function enterBedSleep(role, bed, slotIndex = 0, dropped = false) {
    if (!field || exit || !field.blocks.includes(bed) || !roles().includes(role)) return false;
    const col = bedSlotCol(bed, slotIndex);
    const px = field.colToX(col), py = field.tierTopY(bed.row - 1);
    const point = bodyPoint(role);
    if (!dropped && (deps.isDragging?.(role) || Math.hypot(point.x-px, point.y-py) > field.cellSize * .35)) return false;
    if ([...bedOccupants].some(([other, occ]) => other !== role && occ.id === bed.id && occ.col === col)) return false;
    if (bedOccupants.has(role)) wakeFromBed(role);
    stopRoleMotion(role);
    place(role, px, py, col === bed.col ? 1 : -1, {airborne:true});
    setPose(role, 'cabinSleep');
    bedOccupants.set(role, {id:bed.id, col, x:bed.x, y:bed.y});
    renderBedBlanket(bed);
    alignSleepers(bed);
    return true;
  }
  function wakeFromBed(role) {
    const prevBedId = bedOccupants.get(role)?.id;
    const wasAsleep = Boolean(prevBedId) || deps.getPetMode?.(role) === 'sleep';
    if (prevBedId) {
      bedOccupants.delete(role);
      deps.setBedPose?.(role, null);
      deps.setPetAirborne?.(role, false);
      releaseBedBlanketIfEmpty(prevBedId);
      const bed = field?.blocks.find(block => block.id === prevBedId);
      if (bed) alignSleepers(bed);
    }
    if (wasAsleep && roles().includes(role)) setPose(role, 'stand');
  }
  function wakeAllFromBed() {
    for (const r of new Set([...roles(), ...bedOccupants.keys()])) wakeFromBed(r);
  }
  function sitOnCushion(role, cushion, dropped = false) {
    if (!field || exit || !field.blocks.includes(cushion) || !roles().includes(role)) return false;
    const point = bodyPoint(role);
    if (!dropped && Math.hypot(point.x-cushion.x, point.y-field.tierTopY(cushion.row-1)) > field.cellSize * .35) return false;
    stopRoleMotion(role);
    place(role, cushion.x, field.tierTopY(cushion.row - 1));
    setPose(role, 'sit');
    spark(cushion, '✦', '#fde68a', 2);
    return true;
  }
  function syncAutoplayButton() {
    const btn = hud?.querySelector('[data-action="autoplay"]');
    if (!btn) return;
    btn.textContent = !autoBuild ? '专心搭建' : mode==='use' ? '自主玩耍' : '搭建中 · Q 恢复';
    btn.classList.toggle('is-focus-build', !autoBuild || mode!=='use');
    btn.title = autoBuild ? '切换为专心搭建（桌宠安静围观）' : '切换为自主玩耍（桌宠自由探索）';
  }
  function renderAmbiance() {
    if (!ambiance || !field) return;
    const litLanterns = field.blocks.filter(b => b.layer === 'fg' && !b.carriedBy && b.type === 'lantern' && b.state.lit);
    const houses = litLanterns.length ? field.detectHouses().filter(h =>
      litLanterns.some(l => l.col >= h.left && l.col <= h.right && l.row >= h.bottom && l.row <= h.top)) : [];
    const sig = litLanterns.map(l => `${l.col},${l.row}`).join('|') + '::' +
      houses.map(h => `${h.left},${h.right},${h.top},${h.bottom}`).join('|') + '@' + field.cellSize;
    if (sig === ambianceSig) return;
    ambianceSig = sig;
    ambiance.replaceChildren();
    for (const h of houses) {
      const wash = el(ambiance, 'div', 'cabin-house-glow');
      const left = field.originX + h.left * field.cellSize;
      const top = field.tierTopY(h.top);
      const width = (h.right - h.left + 1) * field.cellSize;
      const height = (h.top - h.bottom + 1) * field.cellSize;
      Object.assign(wash.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
    }
    for (const l of litLanterns) {
      const glow = el(ambiance, 'div', 'cabin-lantern-aura');
      mark(glow, l.x, l.y, field.cellSize * 4.4);
    }
  }
  const canPlay = () => autoBuild && mode==='use';
  const playBlocked = () => exit || loading || cabinClock.paused || trail?.busy() || company?.busy || !!drag || !!selection || actions?.busy || home?.busy || parlor?.busy ||
    !panel?.hidden || !!bench || !!fuses.size || !!mining.size || !!deps.isBusy?.() || !!director?.active();
  function turnTo(r, x) {
    const p = bodyPoint(r);
    if (!isMoving(r) && !bedOccupants.has(r)) place(r, p.x, p.y, x < p.x ? -1 : 1);
  }
  function releaseActor(role) {
    stopRoleMotion(role);
    deps.stopNod?.(role);
    deps.setPetGaze?.(role,null);
    deps.clearBubble?.(role);
    if (!roles().includes(role) || deps.isDragging?.(role)) return;
    wakeFromBed(role);
    life.wake(role,{silent:true});
    setPose(role,'stand');
  }
  function buildActions() {
    actionView=createActionView({
      effects,point:bodyPoint,hand,scale:petScale,skin,reduced,
      pet:r=>stageRoot.querySelector('.cabin-pet[data-role="'+r+'"]'),
    });
    actionCtx={
      field,view:actionView,roles,point:bodyPoint,hand,now,sound,face:setPose,turn:turnTo,
      canReach,path:walkingPath,move:moveRoleToCell,reduced,fly,spark,notice,render,update,squish:squishSlimePad,
      gaze:(r,aim)=>deps.setPetGaze?.(r,aim),
      blocked:()=>exit || cabinClock.paused || deps.isBusy?.() || roles().some(r=>deps.isDragging?.(r)),
      begin(actors) {
        moments.interrupt();
        company.clear();
        actionView.clear();
        for (const r of actors) releaseActor(r);
      },
      hide(b,hidden) {
        const tile=tiles.get(b.id);
        if (tile) tile.hidden=hidden;
      },
      phase(kind,auto) {
        if (kind) {
          effects.dataset.actionPhase=kind;
          effects.dataset.actionOrigin=auto ? 'auto':'request';
        } else {
          delete effects.dataset.actionPhase;
          delete effects.dataset.actionOrigin;
        }
      },
      free:releaseActor,
      end() {
        lastEdit=now();
        nextPractice=lastEdit+46000+Math.random()*26000;
        moments.interrupt();
        landingPending=true;
      },
    };
    nextPractice=now()+13800;
    return createBlockActions(actionCtx);
  }
  function syncHomeButton() {
    if (!homeLabel) return;
    homeLabel.textContent=(home?.busy ? '暂停':home?.paused ? '继续建家':home?.complete ? '再建一间':'建家')+' H';
    homeLabel.parentNode?.classList.toggle('selected',!!home?.busy);
  }
  function homeStatus(info) {
    syncHomeButton();
    trail?.refresh();
    if (trail) stageRoot.classList.toggle('trip-working',!!info);
    if (!info) {
      homeBoard?.remove();
      homeBoard=null;
      return;
    }
    if (!homeBoard) {
      homeBoard=el(ui,'div','cabin-home-board');
      homeBoard.setAttribute('role','status');
    }
    const {phase,title,detail,stock,cost,placed,total,auto}=info;
    homeBoard.dataset.phase=phase;
    homeBoard.dataset.origin=auto?'auto':'request';
    homeBoard.replaceChildren();
    if (phase==='council') {
      const names={host:deps.getName?.('host'),guest:deps.getName?.('guest')};
      return renderCouncil(homeBoard,{...info,names});
    }
    const data=el(homeBoard,'div','cabin-home-data');
    const heading=el(data,'div','cabin-home-info');
    const icon=(container,key)=>{ el(container,'span','cabin-home-icon').innerHTML=homesteadArt(key); };
    icon(heading,phase==='build' ? 'house':phase==='craft' ? 'bench':'map');
    const text=el(heading,'div','');
    el(text,'strong','',title);
    el(text,'small','',detail);
    const bag=el(data,'div','cabin-home-bag');
    for (const [id,label] of [['wood','木料'],['stone','石料'],['axe','石斧'],['pick','石镐']]) {
      const tool=id==='axe'||id==='pick';
      const slot=el(bag,'div','cabin-stock');
      slot.dataset.item=id;
      slot.title=label;
      slot.classList.toggle('unmade',tool && !stock[id]);
      icon(slot,id);
      if (!tool) el(slot,'span','',stock[id]+' / '+cost[id]);
    }
    const track=el(homeBoard,'div','cabin-home-track');
    const steps=[['explore','探路'],['collect','拾取'],['craft','制工具'],['harvest','采集'],['build',phase==='build'?placed+' / '+total:'搭房']];
    let reached=true;
    for (const [key,label] of steps) {
      if (info.errand && (key==='build' || (info.errand==='gather' ? key==='craft' : key==='harvest'))) continue;
      const item=el(track,'span',reached?'reached':'',label);
      if (key===phase) { item.classList.add('active'); reached=false; }
    }
  }
  function buildHomestead(saved) {
    nextHome=now()+(plain()?33500:11200);
    return createHomestead({
      ...actionCtx, later,cancel,project,save,
      worked:(role,effort)=>trail?.work(role,effort),
      equip:(role,item)=>trail?.equip(role,item),
      consult:deps.consult,councilMode:deps.councilMode,
      say(role,line) {
        for (const r of roles()) deps.clearBubble?.(r);
        deps.showBubble?.(role,line,3250);
      },
      name:r=>deps.getName?.(r) || (r==='host'?'主宠':'伙伴'),
      release:releaseActor,dragging:r=>!!deps.isDragging?.(r),
      nod:r=>{ if (!reduced()) deps.nod?.(r); },
      status:homeStatus,
      view:config=>createHomesteadView({...config,world:trail?null:world,effects,field,point:bodyPoint,hand,skin,reduced,
        pet:r=>stageRoot.querySelector('.cabin-pet[data-role="'+r+'"]')}),
      end() {
        actionCtx.end();
        trail?.cancel();
        nextHome=now()+4500;
        if (!home.complete) save(true);
      },
      finish() {
        const celebrated=wasHouse;
        update();
        if (celebrated) celebrate('新家落成！');
        save(true);
      },
    },saved);
  }
  function toggleHome(preferred) {
    if (!home || exit || loading || drag || deps.isBusy?.() || roles().some(r=>deps.isDragging?.(r))) return;
    if (trail && !plain()) return void trail.visit('plain',()=>toggleHome(preferred));
    trail?.cancel(true);
    if (home.busy) return home.stop(true,'收好工具和已送达的材料了。按 H 继续。');
    if (director.building() || fuses.size || mining.size) return notice('等手上的工作完成再出发吧。');
    stopActions();
    if (director.active()) director.stop();
    closePanel();
    closeBench();
    moments.interrupt();
    company.clear();
    mode='use';
    layer='fg';
    ghost.hidden=true;
    toast.textContent='';
    render();
    renderBar();
    const reason=home.start(false,preferred);
    if (reason) notice(reason);
  }
  function autoHome() {
    if (trail) return;
    if (!home || home.complete || home.paused || now()<nextHome || roles().length!==2 ||
        !canPlay() || playBlocked() || moments.busy || life.isAnySleeping() || now()-lastEdit<4500 ||
        roles().some(r=>deps.isDragging?.(r) || isMoving(r))) return;
    nextHome=now()+25000;
    if (field.detectHouses().length) return;
    if (stumbleTimer) stopActions();
    home.start(true);
  }
  function chatStatus() {
    if (!field || !home || exit || loading) return null;
    const progress=home.progress();
    if (!home.busy && (company.busy || moments.busy || actions.busy || director.active() || parlor.busy ||
        trail?.cooperation || trail?.choosing || trail?.intention)) progress.phase='play';
    return {...progress,duo:roles().length===2,stock:home.snapshot(),parlor:parlor.snapshot(),activity:parlor.status(),
      ...(trail && {trail:{...trail.state,cooperation:trail.cooperation,choosing:trail.choosing,intention:trail.intention}})};
  }
  function chatAction(cmd) {
    if (!field || !home || exit || loading) return {ok:false,code:'unavailable'};
    if (cmd?.action==='pause') {
      if (home.busy) home.stop(true,'先歇一歇，已送达的材料和工具都收好了。');
      else if (parlor.busy) parlor.stop();
      else if (company.busy) company.clear();
      else if (moments.busy) moments.interrupt();
      else if (actions.busy) actions.stop();
      else if ((trail?.busy() || trail?.intention) && !trail.crossing && !trail.drawer) trail.cancel(true);
      else return {ok:false,code:'idle'};
      return {ok:true,code:'paused'};
    }
    if (!['gather','craft','build','play'].includes(cmd?.action)) return {ok:false,code:'invalid'};
    if (trail && !trail.crossing && !trail.drawer) trail.cancel(true);
    if (playBlocked() || moments.busy || mode!=='use' || roles().some(r=>deps.isDragging?.(r))) {
      return {ok:false,code:'busy'};
    }
    if (trail && (cmd.action==='play' ? exploring() : !plain())) {
      return trail.visit(cmd.action==='play'?'cabin':'plain',()=>chatAction(cmd));
    }
    if (cmd.action==='play') {
      if (isParlor(cmd.game)) {
        const code=parlor.start(cmd.game,'chat');
        return {ok:code==='started',code};
      }
      if (!['ball','read','nap'].includes(cmd.game)) return {ok:false,code:'invalid'};
      if (cmd.game==='read' && roles().length===2 && !moments.request('book')) return {ok:true,code:'started'};
      company.run(cmd.game==='read' ? 'story':cmd.game);
      return company.busy ? {ok:true,code:'started'} : {ok:false,code:'unreachable'};
    }
    const code=home.request(cmd);
    return {ok:code==='started',code};
  }
  function stopActions(pause=true) {
    parlor?.stop();
    home?.stop(pause);
    actions?.stop();
    if (selection) {
      for (const tile of tiles.values()) tile.classList.remove('liftable','lift-source');
      selection.guide.remove();
      selection.prompt.remove();
      selection=null;
    }
    if (stumbleTimer) {
      cancel(stumbleTimer);
      stumbleTimer=null;
      actionView?.clear();
    }
  }
  function hardLanding(role,dropPx) {
    if (dropPx>0) trail?.hit(role,dropPx/field.cellSize);
    if (dropPx<field.cellSize*2.5 || actions?.busy || !actionView || director?.active() || company?.busy || moments?.busy) return;
    cancel(stumbleTimer);
    actionView.clear();
    setPose(role,'surprised');
    actionView.pose(role,'stumble',deps.getPetFacing?.(role) || 1);
    stumbleTimer=later(()=>{ actionView.clear(); stumbleTimer=null; },690);
  }
  function startBlocks(kind,target) {
    if (director.building()) return notice('等蓝图搭完再来玩吧。');
    if (fuses.size || mining.size || drag || deps.isBusy?.() || roles().some(r=>deps.isDragging?.(r))) return notice('等手上忙完再来。');
    stopActions();
    if (director.active()) director.stop();
    closePanel();
    closeBench();
    company.clear();
    moments.interrupt();
    mode='use';
    layer='fg';
    ghost.hidden=true;
    render();
    renderBar();
    const role=roles().includes(target) ? target:null;
    if (kind==='practice') {
      if (!actions.practice(false,role)) notice('留一段平地和空位给练习积木。双宠要 7 格，单宠要 5 格。');
      return;
    }
    const prompt=el(ui,'div','cabin-notice cabin-action-prompt');
    prompt.setAttribute('role','status');
    selection={kind,role,guide:el(effects,'div','cabin-aim'),prompt};
    let count=0;
    for (const block of field.blocks) if (canLift(field,block)) {
      tiles.get(block.id).classList.add('liftable');
      count++;
    }
    if (!count) {
      stopActions();
      return notice('先放一块上方空着的木头、圆石或黏液块吧。');
    }
    toast.textContent='';
    prompt.textContent=(kind==='carry' ? '搬积木':'抛积木')+'　选一块亮起的积木　·　Esc 取消';
  }
  function aimAt(cell) {
    const s=selection;
    if (!s?.source) return;
    const key=cell ? cell.col+','+cell.row:'';
    if (s.key===key) return s.plan;
    s.key=key;
    s.guide.replaceChildren();
    const plan=s.plan=deliveryPlan(actionCtx,s.kind,s.role,s.source,cell);
    if (!plan) return;
    s.prompt.textContent=s.kind==='carry' ? '点这里放下　·　Esc 取消' : '点这里投出　·　Esc 取消';
    const points=plan.arc?.points;
    if (points) {
      for (let i=0;i<points.length;i+=Math.max(3,Math.ceil(points.length/18))) {
        const dot=el(s.guide,'i','cabin-aim-dot');
        mark(dot,points[i].x,points[i].y,5);
      }
    }
    const {col,row}=plan.landing;
    const dest=el(s.guide,'div','cabin-aim-dest');
    skin(dest,s.source.type,s.source.state);
    mark(dest,field.colToX(col),field.tierTopY(row)+field.cellSize/2,field.cellSize);
    return plan;
  }
  function selectBlock(cell) {
    const s=selection;
    if (!s.source) {
      const b=cell && field.at(cell.col,cell.row);
      if (!canLift(field,b)) return;
      s.source=b;
      s.role ||= roles().sort((a,c)=>Math.abs(bodyPoint(a).x-b.x)-Math.abs(bodyPoint(c).x-b.x))[0];
      for (const tile of tiles.values()) tile.classList.remove('liftable');
      tiles.get(b.id).classList.add('lift-source');
      s.prompt.textContent=(s.kind==='carry' ? '点空地或平台搬过去':'点附近地面投出，虚线预览落点')+'　·　Esc 取消';
      return;
    }
    s.key=null;
    const plan=aimAt(cell);
    if (!plan) {
      s.prompt.textContent='没有安全落点，换个位置或让伙伴让一让　·　Esc 取消';
      return;
    }
    stopActions();
    if (!actions.perform(s.source,plan,s.role)) notice('没有拿到积木，换个位置试试。');
  }
  function autoPractice() {
    if (!canPlay() || playBlocked() || moments.busy || life.isAnySleeping() || now()<nextPractice ||
        now()-lastEdit<3500 || roles().some(r=>isMoving(r) || deps.isDragging?.(r) || life.getState(r).phase!=='idle')) return;
    nextPractice=now()+13000;
    if (stumbleTimer) stopActions();
    actions.practice(true);
  }
  const roomName=r=>deps.getName?.(r) || (r==='host'?'主宠':'伙伴');
  function buildParlor(saved) {
    return createParlor({
      roles,now,field:()=>field,point:bodyPoint,move:moveRoleToCell,canReach,
      later,cancel,notice,save,enabled:canPlay,pocketAdapter:deps.pocketAdapter,
      free:releaseActor,blocked:actionCtx.blocked,
      end(kind){
        actionCtx.end();
        if (isArcade(kind) && (field.width!==viewport().width || field.height!==viewport().height)) onResize();
      },
      idle:()=>!playBlocked() && !moments.busy && !life.isAnySleeping() && !stumbleTimer &&
        now()-lastEdit>=5500 && !roles().some(isMoving),
      view:(s,control)=>(s.arcade || s.browse?createHallView:createParlorView)(s,{
        stageRoot,control,setGait:deps.setGait,
        ui,effects,el,button,point:bodyPoint,hand,name:roomName,face:setPose,turn:turnTo,
        gaze:actionCtx.gaze,nod:r=>{ if (!reduced()) deps.nod?.(r); },
        playRecord:deps.playRecord,clearBubble:r=>deps.clearBubble?.(r),sound,spark,reduced,
        say(role,text,ms,auto,lift) {
          if (auto) return emitCabinBubble(role,text,ms,{skit:true,lift});
          deps.showBubble?.(role,text,ms,lift);
        },
      }),
    },saved);
  }
  function lounge(hall=false) {
    if (!parlor || exit || drag || deps.isBusy?.() || roles().some(r=>deps.isDragging?.(r))) return;
    if (exploring()) return void trail.visit('cabin',()=>lounge(hall));
    if (parlor.busy) return parlor.control('zoom');
    if (hall!==true && panel.dataset.view==='parlor') return closePanel();
    if (director.building() || fuses.size || mining.size) return notice('等手上的工作结束再来客厅吧。');
    if (director.active()) director.stop();
    company.clear();
    if (hall===true) return chooseParlor('hall');
    drawer('parlor','木屋之夜 · 客厅');
    parlorMenu({panel,el,button,name:roomName,duo:roles().length===2,prefs:parlor.snapshot()});
  }
  function chooseParlor(kind) {
    closePanel();
    if (playBlocked() || moments.busy) return notice('稍等一下，忙完就来。');
    mode='use';
    ghost.hidden=true;
    renderBar();
    const code=parlor.start(kind);
    if (code==='no_table') notice('需要至少四格宽、三格高的平地，两边都得能走到哦。');
    else if (code!=='started') notice('等伙伴准备好再来吧。');
  }
  function buildMoments() {
    return createCabinMoments({
      roles, now, later, cancel, field:()=>field, state:r=>life.getState(r),
      moving:isMoving, dragging:r=>!!deps.isDragging?.(r), enabled:canPlay, busy:playBlocked,
      sky:()=>sky, dim:()=>dim, point:bodyPoint, move:moveRoleToCell, canReach,
      free(role) {
        stopRoleMotion(role);
        deps.stopNod?.(role);
        if (!roles().includes(role) || bedOccupants.has(role) || deps.isDragging?.(role)) return;
        life.wake(role,{silent:true});
        setPose(role,'stand');
      },
      seen:id=>momentMarks.has(id),
      collect(id) {
        if (momentMarks.has(id)) return;
        momentMarks.add(id);
        const item=MOMENTS.find(m=>m.id===id);
        notice('双宠手记 · '+item.title+'　'+momentMarks.size+' / '+MOMENTS.length);
        el(toast,'span','cabin-new-mark').innerHTML=momentArt(id);
        save();
      },
      view: trip => createMomentView(trip,{
        field:()=>field, effects, point:bodyPoint, hand, face:setPose, turn:turnTo,
        gaze:(r,aim)=>deps.setPetGaze?.(r,aim), nod:r=>{ if (!reduced()) deps.nod?.(r); },
        sound, jump, spark, reduced, clearBubble:r=>deps.clearBubble?.(r),
        say(role,text,ms,auto,lift) {
          if (auto) return emitCabinBubble(role,text,ms,{skit:true,lift});
          bubbleCooldowns.set(role,now());
          deps.showBubble?.(role,text,ms,lift);
          return true;
        },
      }),
    });
  }
  function buildLife() {
    return createCabinLife({
      field: () => field,
      roles,
      autoPlay: canPlay,
      busy: playBlocked,
      held: r=>moments?.held(r),
      point: bodyPoint,
      drops: () => [...drops.values()],
      pointer: () => pointer ? { x: pointer.x, y: pointer.y, at: pointerAt || 0 } : null,
      move: moveRoleToCell,
      isMoving, canReach,
      jump,
      face: setPose,
      gaze: (role, aim) => { if (roles().includes(role) && !exit) deps.setPetGaze?.(role, aim); },
      turn:turnTo,
      spark, fly, sound, toggle, note, squishSlime: squishSlimePad,
      sleepOnBed: enterBedSleep,
      wakeFromBed,
      sitOnCushion,
      bubble: (role, text, ms) => emitCabinBubble(role, text, ms, { skit: false }),
      isDragging: role => !!deps.isDragging?.(role),
      now,
    });
  }
  function scheduleLife() {
    cancel(lifeTimer);
    if (exit || !field) return;
    lifeTimer = later(() => {
      if (!exit && field) {
        if (landingPending && !deps.isBusy?.()) {
          landingPending = false;
          recheckFeet();
        }
        trail?.step();
        autoHome();
        if (!exploring() && !trail?.crossing && (!trail?.reserved || parlor?.busy || moments?.busy || life?.isAnySleeping())) {
          // Adventure has one activity scheduler. The parlor still owns
          // active games and its independent timer in non-adventure rooms.
          if(!trail || parlor?.busy)parlor?.step();
          autoPractice();
          moments?.step();
          life?.step();
        }
        scheduleLife();
      }
    }, 550);
  }
  function onPetPressed(role) {
    trail?.cancel();
    trail?.choose(role);
    stopActions();
    moments?.interrupt();
    company?.clear();
    if (panel?.dataset.view === 'company') closePanel();
    wakeFromBed(role);
    life?.wake(role, { silent:true });
    stopRoleMotion(role);
    lastEdit = now();
  }
  function onPetDropped(role,x,y) {
    if (!field || exit) return;
    onPetDragEnd();
    lastEdit = now();
    const col = field.xToCol(x);
    const row = clamp(Math.floor((field.height-field.floor-y)/field.cellSize),0,field.maxRows-1);
    const support = field.surface(col,row);
    const bed = field.at(col,row);
    const level = support ? support.row+1 : 0;
    const pillow = ['bed','cushion'].includes(bed?.type) ? bed : field.at(col,level);
    const rest = ['bed','cushion'].includes(pillow?.type);
    const slotIndex = pillow?.type === 'bed' ? freeSlot(role, pillow) : 0;
    const px = pillow?.type === 'bed' ? field.colToX(bedSlotCol(pillow, slotIndex)) : (support || rest) ? field.colToX(col) : x;
    const py = field.tierTopY((rest ? pillow.row : level)-1);
    stopRoleMotion(role);
    const doorway=mode==='use' && trail?.atDoor(x,y);
    if (doorway && (!support || support.type==='door') && !rest) {
      place(role,px,py);
      void trail.cross(doorway);
      return;
    }
    if (!deps.getPetGroundY || reduced() || Math.hypot(px-x,py-y) <= 6) {
      return finishDrop(role, px, py, level, pillow, slotIndex, support,py-y);
    }
    const token = moveTokens.get(role);
    const duration = clamp(Math.sqrt(2 * Math.abs(py-y) / 1400) * 1000, 130, 780);
    void animateArc(role, x, y, px, py, 0, duration, 'gravity', token).then(landed => {
      if (!landed || !field || exit || moveTokens.get(role) !== token) return;
      if ((rest && field.at(field.xToCol(px), pillow.row) !== pillow) ||
          (support && field.at(col,level-1) !== support) ||
          py !== field.tierTopY((rest ? pillow.row : level)-1)) return recheckFeet();
      finishDrop(role, px, py, level, pillow, slotIndex, support,py-y);
    });
  }
  function finishDrop(role, px, py, level, pillow, slotIndex, support,dropPx) {
    if (pillow?.type === 'bed') {
      life?.onPetDropped(role, { type: 'bed', block: pillow, slot: slotIndex, dropped:true });
    } else if (pillow?.type === 'cushion') {
      wakeFromBed(role);
      life?.onPetDropped(role, { type: 'cushion', block: pillow, dropped:true });
    } else if (support?.type === 'slime') {
      wakeFromBed(role);
      place(role, px, py);
      squishSlimePad(support);
      sound('slimeBounce', support);
      if (!reduced()) jump(role, px, py, field.cellSize * 3, 730);
      setFace?.(role, 'happy');
      life?.onPetDropped(role, { type: 'slime', block: support });
    } else {
      wakeFromBed(role);
      place(role, px, py);
      sound('touchdown', { x: px });
      life?.onPetDropped(role, { type: level >= 2 ? 'high' : 'floor', block: support });
      hardLanding(role,dropPx);
    }
  }
  function recheckFeet() {
    if (trail?.cooperation==='rescue' || trail?.cooperation==='water') return;
    for (const [bedId, node] of [...bedBlankets.entries()]) {
      const bed = field.blocks.find(b => b.id === bedId && b.type === 'bed');
      for (const [role, occupant] of [...bedOccupants]) {
        if (occupant.id === bedId && (!bed || bed.x !== occupant.x || bed.y !== occupant.y || !roles().includes(role))) {
          wakeFromBed(role);
          life?.wake(role, { silent:true });
        }
      }
      if (!bed) {
        node.remove();
        bedBlankets.delete(bedId);
      } else {
        markRect(node, bed.x, bed.y, field.cellSize * 2, field.cellSize);
      }
    }
    for (const role of roles()) {
      if (isMoving(role) || bedOccupants.has(role) || deps.isDragging?.(role)) continue;
      const p = bodyPoint(role), col = field.xToCol(p.x);
      const row = Math.round((field.height-field.floor-p.y)/field.cellSize);
      const b = field.at(col,row);
      const betweenLevels = deps.getPetGroundY && Math.abs(p.y - field.tierTopY(row-1)) > 1;
      if (!isSolid(b) && (betweenLevels || row>0 && !isSolid(field.at(col,row-1))) && !['bed','cushion'].includes(b?.type)) {
        const below = field.surface(col,row-1);
        const destY = field.tierTopY(below?.row ?? -1);
        const dropPx = Math.max(field.cellSize, destY - p.y);
        const ms = clamp(Math.round(Math.sqrt(2 * dropPx / 1400) * 1000), 170, 480);
        setFace?.(role, 'surprised');
        void animateArc(role, p.x, p.y, p.x, destY, 0, ms, 'gravity').then(ok => {
          if (!ok || !field || exit) return;
          if (below?.type === 'slime') {
            squishSlimePad(below);
            sound('slimeBounce', below);
            jump(role, p.x, destY, field.cellSize * 2.5, 620);
            setFace?.(role, 'happy');
          } else {
            sound('touchdown', { x: p.x });
            hardLanding(role,dropPx);
          }
        });
      } else if (isSolid(b)) jump(role,p.x,field.tierTopY(b.row),16);
    }
  }

  function pickup(drop,target) {
    if (drop.taken) return;
    drop.taken = true;
    const {node,x,y} = drop;
    const dx = target.x-x, dy = target.y-y;
    animate(node,[{translate:'0 0'},{translate:`${dx*.24}px ${dy*.35-30}px`,offset:.6},
      {translate:`${dx}px ${dy}px`,scale:.35,opacity:0}],235);
    later(() => {
      node.remove();
      if (!drops.delete(drop.id)) return;
      if (field.collect(drop.id)) renderCounts();
      sound('itemPop',drop);
    },235);
  }
  function spawnDrop(item,offset=(Math.random()-.5)*32) {
    const node = el(effects,'div','cabin-item');
    skin(node,item.type);
    const x = item.x+offset;
    const below = field.surface(field.xToCol(x),Math.floor((field.height-field.floor-item.y)/field.cellSize)-1);
    const y = field.tierTopY(below?.row ?? -1)-14;
    const d = {...item,x,y,node,born:now()};
    drops.set(d.id,d);
    mark(node,x,y,20);
    animate(node,Array.from({length:10},(_,i) => {
      const u=i/9;
      return {translate:`${offset*(u-1)}px ${(item.y-y)*(1-u*u)-122*u*(1-u)}px`};
    }),390);
    if (!frame) frame = cabinClock.request(attract);
  }
  function attract(t) {
    frame = null;
    if (exit || !field) return;
    const pets = roles().map(r => ({...bodyPoint(r),role:r}));
    for (const d of drops.values()) {
      const age = t-d.born;
      if (age<395 || d.taken) continue;
      const near = pets.find(p => Math.hypot(p.x-d.x,p.y-d.y)<56);
      if (near || (pointer && Math.hypot(pointer.x-d.x,pointer.y-d.y)<56) || age>12000) {
        pickup(d,near ? hand(near.role) : {x:innerWidth/2,y:innerHeight-28});
      }
    }
    if (drops.size) frame = cabinClock.request(attract);
  }
  function mine(b,pet=false) {
    if (!b || mining.has(b.id)) return;
    const node = tiles.get(b.id);
    if (!node) return;
    mining.add(b.id);
    const ms = pet ? 450 : 280;
    sound('blockCrack',b);
    const { w, h } = blockDims(b.type);
    const crack = el(node,'div','cabin-crack');
    const maxW = w * 16, maxH = h * 16, cx = maxW / 2, cy = maxH / 2;
    const paths = [
      `M0 ${Math.round(maxH*.12)}L${Math.round(maxW*.32)} ${Math.round(maxH*.38)}L${Math.round(maxW*.44)} ${Math.round(maxH*.32)}L${cx} ${cy}`,
      `M${cx} ${cy}L${Math.round(maxW*.75)} ${Math.round(maxH*.44)}L${Math.round(maxW*.7)} ${Math.round(maxH*.32)}L${maxW} ${Math.round(maxH*.12)}`,
      `M${cx} ${cy}L${Math.round(maxW*.32)} ${Math.round(maxH*.68)}L${Math.round(maxW*.38)} ${Math.round(maxH*.8)}L${Math.round(maxW*.12)} ${maxH}`,
      `M${cx} ${cy}L${Math.round(maxW*.7)} ${Math.round(maxH*.68)}L${Math.round(maxW*.76)} ${Math.round(maxH*.62)}L${maxW} ${Math.round(maxH*.94)}`,
      `M${cx} ${cy}L${Math.round(maxW*.62)} ${Math.round(maxH*.25)}L${cx} ${Math.round(maxH*.12)}L${Math.round(maxW*.56)} 0 M0 ${Math.round(maxH*.75)}L${Math.round(maxW*.18)} ${Math.round(maxH*.56)}L${Math.round(maxW*.32)} ${Math.round(maxH*.68)}`,
    ];
    crack.innerHTML = `<svg viewBox="0 0 ${maxW} ${maxH}" fill="none" stroke="#311e18" shape-rendering="crispEdges">${paths.map(p => `<path d="${p}"/>`).join('')}</svg>`;
    Array.from(crack.querySelectorAll('path')).forEach((n,i) => {
      n.style.opacity = i ? 0 : 1;
      if (i) later(() => { n.style.opacity=1; },ms*i/5);
    });
    if (pet) {
      petMining.set(b.id,crack);
      const actor=roles().sort((a,c)=>Math.abs(bodyPoint(a).x-b.x)-Math.abs(bodyPoint(c).x-b.x))[0];
      const swing=()=>{
        if (!actor || petMining.get(b.id)!==crack || deps.isDragging?.(actor)) return;
        const p=bodyPoint(actor);
        jump(actor,p.x,p.y,12,165);
        sound('blockCrack',b);
      };
      swing();
      later(swing,215);
    }
    later(() => {
      if (pet && petMining.get(b.id)!==crack) return;
      petMining.delete(b.id);
      mining.delete(b.id);
      crack.remove();
      if (!field.blocks.includes(b)) return;
      const result = field.mine(b.col,b.row,b.layer);
      sound('blockBreak',b);
      spark(b,'▪');
      spawnDrop(result.drop);
      update(result,pet ? null : b);
    },ms);
  }
  function note(b,semitone=b.state.semitone ?? 12) {
    const below = field.at(b.col,b.row-1)?.type;
    const instrument = {log:'bass',cobble:'bd',glass:'chime',sand:'snare'}[below] || 'harp';
    sound('noteBlock',b,{semitone,instrument});
    spark(b,'♪',`hsl(${semitone*14} 96% 75%)`,3);
  }
  function ignite(b) {
    if (b?.type !== 'tnt' || fuses.has(b.id) || !field.blocks.includes(b)) return;
    played.add(b.id);
    const safeAtIgnition=safe;
    sound('tntFuse',b);
    tiles.get(b.id)?.classList.add('fuse');
    fuses.set(b.id,later(() => {
      fuses.delete(b.id);
      if (!field.blocks.includes(b)) return;
      tiles.get(b.id)?.classList.remove('fuse');
      const result = field.explode(b,safe || safeAtIgnition);
      if (result.removed.length) blast = field.past.at(-1);
      sound('tntPop',b);
      spawnTntBlastOverlay(b,safe || safeAtIgnition);
      for (const color of ['#fc7b82','#89f8c7','#fff396','#b997ff']) spark(b,'✦',color,8);
      for (const role of roles()) {
        const p = bodyPoint(role);
        jump(role,clamp(p.x+(p.x<b.x ? -64:64),44,field.width-44),p.y,96,520);
        setFace?.(role,'surprised');
      }
      update(result);
      if (result.removed.length) notice('按 Ctrl+Z 复原爆前小屋');
    },2200));
  }
  function loot(b) {
    const tile = tiles.get(b.id);
    tile?.classList.add('open-chest');
    later(() => tile?.classList.remove('open-chest'),850);
    sound('chestOpen',b);
    ['crystal','cakebox','fish'].forEach((type,i) => {
      spawnDrop({x:b.x,y:b.y-22,type,id:Symbol(type)},(i-1)*62);
    });
  }
  function toggle(b,by='user') {
    if (!b || !field.blocks.includes(b)) return;
    if (b.type === 'tnt') return ignite(b);
    if (b.type === 'chest') return loot(b);
    if (b.type === 'workbench') return openBench(b);
    if (b.type === 'crystal') return note(b,21);
    if (['bed','cushion','slime'].includes(b.type)) {
      const destRow = b.type === 'slime' ? b.row + 1 : b.row;
      const destCol = role => b.type === 'bed' ? bedSlotCol(b, freeSlot(role,b)) : b.col;
      const actor = roles().filter(role => !deps.isDragging?.(role) && canReach(role, destCol(role), destRow))
        .sort((first,second) => Number(bedOccupants.has(first))-Number(bedOccupants.has(second)) ||
          Math.abs(bodyPoint(first).x-b.x)-Math.abs(bodyPoint(second).x-b.x))[0];
      if (!actor) return notice('这里走不过去，留出两格高的通道，或把桌宠拖过来吧');
      if (actor) {
        life?.wake(actor);
        const slot = freeSlot(actor,b);
        moveRoleToCell(actor, destCol(actor), destRow, {
          onArrive() {
            if (!field || exit || !field.blocks.includes(b)) return;
            if (b.type === 'slime') {
              squishSlimePad(b);
              sound('slimeBounce', b);
              jump(actor, b.x, field.tierTopY(b.row), field.cellSize * 2.8, 680);
              setFace?.(actor, 'happy');
              life?.onPetDropped(actor, { type: 'slime', block: b });
            } else if (b.type === 'bed') {
              life?.onPetDropped(actor, { type: 'bed', block: b, slot });
            } else {
              life?.onPetDropped(actor, { type: 'cushion', block: b });
              if (!life) sitOnCushion(actor, b);
            }
          },
        });
      }
      return;
    }
    if (!interactive.has(b.type)) return;
    const result = field.toggle(b,by);
    if (b.type === 'noteblock') note(b);
    else sound(({door:'doorToggle',lever:'leverClick',piston:'pistonMove'})[b.type] || 'blockPlace',b);
    if (b.state.lit) spark(b);
    update(result);
  }
  function openBench(b,automatic=false) {
    petBench = automatic;
    // A fresh gesture replaces a fading result, including its delayed slot selection.
    ui.querySelectorAll('.cabin-craft').forEach(n => n.remove());
    material = null;
    bench = b;
    grid = el(ui,'div','cabin-craft');
    grid.title = '拖入两份材料合成，或点击快捷栏投料';
    mark(grid,clamp(b.x-pan(),51,innerWidth-51),Math.max(112,b.y-82),90);
    for (let i=0;i<9;i++) el(grid,'span');
    if (!automatic) notice('拖入两份原料，或点击快捷栏投料');
  }
  function closeBench() {
    grid?.remove();
    grid = bench = material = null;
    petBench=false;
  }
  function feed(b,input) {
    if (bench !== b) openBench(b);
    if (!input || input === b) return;
    const type = typeof input === 'string' ? input : input.type;
    if (!material) {
      material = input;
      skin(grid.children[3],type);
      sound('blockPickup',b);
      return;
    }
    const result = field.craft(material,input);
    material = null;
    if (result.error) {
      notice(problems[result.error]);
      closeBench();
      return;
    }
    skin(grid.children[5],type);
    const done = grid, manual = !petBench;
    grid = bench = null;
    petBench=false;
    update(result);
    later(() => {
      if (!done.isConnected) return;
      skin(done.children[4],result.type);
      done.classList.add('crafted');
      spark(b,result.count>1 ? '♥':'✦');
      sound('craftSuccess',b);
      if (manual) { slots[slot] = result.type; renderBar(); }
      fly(result.type,b,{x:innerWidth/2,y:innerHeight-28});
      notice(`合成 ${label(result.type)} × ${result.count}`);
    },200);
    later(() => done.remove(),950);
  }
  function save(flush=false) {
    if (!deps.saveState || !canSave || loading || exit) return;
    cancel(saveTimer);
    if (!flush) {
      saveTimer=later(()=>save(true),600);
      return;
    }
    const scope=controller;
    const data=(indoor || field).exportState();
    if (trail) {
      data.prefs.trail=trail.state;
      data.plain=outdoor.exportState().layout;
      if (rooms.size) data.rooms=Object.fromEntries([...rooms].map(([key,v])=>[key,v.field?.exportState().layout ?? v.layout]));
    }
    Object.assign(data.prefs,{safeTnt:safe,autoBuild,dim,sky,roomScale,momentMarks:[...momentMarks]});
    if (home) data.prefs.homestead=home.snapshot();
    if (parlor) data.prefs.parlor=parlor.snapshot();
    Promise.resolve(deps.saveState(data)).catch(()=>{
      if (controller===scope && !exit) notice('保存失败，请检查存储空间');
    });
  }
  function update(result={},userCell=null) {
    if (result.error) { notice(problems[result.error]); return; }
    render();
    if (bench && !field.blocks.includes(bench)) closeBench();
    for (const {block:b,fromRow} of result.falls || []) {
      sound('sandFall',b);
      const n = tiles.get(b.id);
      if (n) animate(n,[{translate:`0 -${(fromRow-b.row)*field.cellSize}px`},{translate:'0 0'}],300);
      sandShower(b,12);
      for (const r of roles()) {
        const p = bodyPoint(r);
        if (field.xToCol(p.x) !== b.col || p.y < field.tierTopY(fromRow) || p.y < b.y-field.cellSize) continue;
        jump(r,p.x+field.cellSize*.55,p.y,42);
        spark(hand(r));
        setFace?.(r,'surprised');
      }
    }
    for (const {kind,block:b,dc,dr,extended} of result.events || []) {
      if (kind === 'noteblock') note(b);
      if (kind === 'tnt') ignite(b);
      if (kind !== 'piston') continue;
      sound('pistonMove',b);
      if (extended) for (const role of roles()) {
        const p = bodyPoint(role);
        if (Math.abs(p.x-b.x-dc*field.cellSize)<field.cellSize*.6 && Math.abs(p.y-b.y+dr*field.cellSize)<field.cellSize) {
          jump(role,p.x+dc*field.cellSize*1.5,p.y,field.cellSize*1.5);
        }
      }
    }
    const housed = field.detectHouses().length>0;
    if (plain()) trail?.scan();
    if (housed && !wasHouse && !director?.building()) celebrate('新家落成！');
    if (userCell) {
      director?.edit(userCell);
      if (!director?.building()) life?.onUserPlace(userCell);
    }
    wasHouse = housed;
    recheckFeet();
    save();
  }
  function celebrate(message) {
    notice(message);
    for (const r of roles()) {
      const p = bodyPoint(r);
      setFace?.(r,'love');
      jump(r,p.x,p.y,36,430);
      spark(hand(r),'✦','#ffd481',9);
    }
    sound('craftSuccess');
  }

  function render() {
    const active = new Set(field.blocks.map(b => b.id));
    for (const [id,n] of tiles) if (!active.has(id)) {
      n.remove();
      tiles.delete(id);
      if (fuses.has(id)) { cancel(fuses.get(id)); fuses.delete(id); }
    }
    blocks.dataset.layer = layer;
    const hints = {
      door:'点击开关门', bed:'点击上床小憩 · R 翻转床头', cushion:'点击坐上去休息', slime:'点击跳上去蹦床',
      lever:'点击拨动拉杆', lantern:'点击开关暖灯', chest:'点击打开星空宝箱', workbench:'点击打开合成台',
      noteblock:'点击调音试响', crystal:'点击敲响紫水晶', piston:'点击或按 R 旋转朝向', tnt:'点击点燃引信',
    };
    for (const b of field.blocks) {
      const { w, h } = blockDims(b.type);
      let n = tiles.get(b.id);
      if (!n) {
        n = button(blocks,'','block',b.label);
        tiles.set(b.id,n);
        n.className = 'cabin-block';
        n.dataset.blockType = b.type;
        n.dataset.blockId = b.id;
        skin(n,b.type,b.state);
      } else if (b.type === 'door' && n.dataset.open !== String(!!b.state.open)) {
        skin(n,b.type,b.state);
      }
      n.dataset.layer = b.layer;
      n.dataset.cell = b.col+','+b.row;
      n.dataset.w = String(w);
      n.dataset.h = String(h);
      n.dataset.dir = b.state.dir || '';
      n.dataset.facing = b.state.facing || '';
      n.dataset.open = b.type === 'door' ? String(!!b.state.open) : '';
      n.dataset.interactive = b.layer === 'fg' && interactive.has(b.type) ? '1' : '0';
      if (hints[b.type]) n.title = `${b.label} · ${hints[b.type]}`;
      n.classList.toggle('powered',!!(b.state.powered || b.state.on));
      n.classList.toggle('is-open',!!b.state.open);
      n.classList.toggle('lantern-glow',!!b.state.lit);
      n.classList.toggle('scaffold',!!b.temporary);
      markRect(n,b.x,b.y,w*field.cellSize,h*field.cellSize);
    }
    renderCounts();
    renderAmbiance();
    const undoBtn = hud.querySelector('[data-action="undo"]');
    const isBlastUndo = Boolean(blast && field.past.at(-1)===blast);
    undoBtn.textContent = isBlastUndo ? '复原爆前小屋' : '↶ 撤回';
    undoBtn.classList.toggle('undo-highlight',isBlastUndo);
    undoBtn.disabled = !field.past.length;
    hud.querySelector('[data-action="redo"]').disabled = !field.future.length;
  }
  function renderCounts() {
    hud.querySelector('output').textContent = field.blocks.length+' / '+field.maxBlocks;
    for (const n of ui.querySelectorAll('[data-type]')) {
      const type = n.dataset.type;
      const qty = field.supplyMode === 'quota' ? field.inventory[type] : '∞';
      n.dataset.count = qty;
      n.disabled = qty === 0 || (layer==='bg' && !BLOCK_TYPE_MAP[type].bg);
    }
  }
  function renderBar() {
    if (deps.adventure) stageRoot.classList.toggle('trip-editing',mode!=='use');
    syncAutoplayButton();
    bar.replaceChildren();
    for (const [id,text] of [['use','互动 Q'],['build','放置 B'],['mine','挖掘 X']]) {
      button(bar,text,id).classList.toggle('selected',mode===id);
    }
    button(bar,layer === 'fg' ? '前景' : '背景墙','layer','Tab 切换前景与背景墙');
    const strip = el(bar,'div','cabin-slots');
    slots.forEach((type,i) => {
      const n = button(strip,'','slot',label(type)+(type==='piston' ? ' '+symbol[dir]:''));
      n.dataset.type = type;
      n.dataset.slot = i+1;
      n.classList.toggle('selected',slot===i);
      skin(n,type);
    });
    button(bar,'方块库 E','palette');
    const drill=button(bar,'','practice','积木练习 V · 双宠接力，单宠练习挥镐和抛投');
    el(drill,'span','cabin-pick-icon').innerHTML=pickaxeArt;
    el(drill,'span','','练习 V');
    const homestead=button(bar,'','homestead','自主探路、采集、做工具和建家，按 H 开始或暂停');
    el(homestead,'span','cabin-home-icon').innerHTML=homesteadArt('house');
    homeLabel=el(homestead,'span','');
    const loungeButton=button(bar,'','parlor','客厅 G · 星灯游戏厅 J、下棋、看电视、听唱片');
    el(loungeButton,'span','parlor-icon is-still').innerHTML=parlorArt('tv');
    el(loungeButton,'span','','客厅 G');
    syncHomeButton();
    renderCounts();
  }
  function closePanel() {
    panel.hidden = true;
    panel.id = '';
    panel.dataset.view = '';
    panel.replaceChildren();
  }
  function drawer(view,title) {
    stopActions();
    moments?.interrupt();
    closeBench();
    closePanel();
    ghost.hidden = true;
    panel.hidden = false;
    panel.dataset.view = view;
    panel.id = 'cabin-'+view;
    const header = el(panel,'header');
    el(header,'strong','',title);
    button(header,'×','close','关闭');
  }
  function applyAtmosphere() {
    world.dataset.sky = sky;
    world.classList.toggle('cabin-dim', dim);
    if (deps.adventure) {
      stageRoot.dataset.weather=sky;
      stageRoot.dataset.light=dim?'night':'day';
      trail?.resize();
    }
  }
  function buildCompany() {
    return createCompany({
      aiming:on=>{ if(deps.adventure)stageRoot.classList.toggle('trip-calling',on); },
      field: () => field, roles, point: bodyPoint, hand, move: moveRoleToCell, canReach,
      face: setPose, spark, sound, fly, later, notice, jump, reduced, stop: stopRoleMotion,
      say(role, text, ms = 2400) {
        bubbleCooldowns.set(role, now());
        deps.showBubble?.(role, text, ms);
      },
      clearBubble: role => deps.clearBubble?.(role),
      wake(role) {
        wakeFromBed(role);
        life?.wake(role, { silent: true });
        stopRoleMotion(role);
        setPose(role, 'stand');
      },
      availableBed({ bed, col }, actors) {
        return ![...bedOccupants].some(([role, occ]) =>
          !actors.includes(role) && occ.id === bed.id && occ.col === col);
      },
      sleep(role, block, slot) {
        life?.onPetDropped(role, {type:'bed',block,slot});
        return bedOccupants.get(role)?.id === block.id;
      },
      turn(role, face) { const p = bodyPoint(role); place(role,p.x,p.y,face); },
      ball() {
        const ball = el(effects,'div','cabin-yarn');
        ball.innerHTML = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
          '<path fill="#57213e" d="M5 0h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H5v-1H3v-2H1v-2H0V5h1V3h2V1h2z"/>' +
          '<path fill="#e95273" d="M5 1h6v1h2v2h1v2h1v5h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2z"/>' +
          '<path d="M2 10 10 2M4 13 13 4M7 10l4 4M10 7l4 4M2 5l2 2" stroke="#ffbd94" fill="none"/></svg>';
        return ball;
      },
    });
  }
  function companions(target) {
    if (!field || loading || exit || drag || roles().some(role => deps.isDragging?.(role))) return;
    if (!target && panel.dataset.view==='company') return closePanel();
    if (company?.calling) company.clear();
    drawer('company','一起做点什么？');
    const pair = roles().length > 1;
    companion = pair ? (roles().includes(target) ? target : 'both') : roles()[0];
    const name = role => deps.getName?.(role) || (role === 'host' ? '主宠' : '伙伴');
    const together = pair && companion==='both';
    const tabs = el(panel,'div','cabin-companions');
    for (const r of pair ? ['both', ...roles()] : roles()) {
      const tab = button(tabs, r==='both' ? '两只一起' : name(r), 'with-'+r);
      tab.setAttribute('aria-pressed',String(companion === r));
      tab.classList.toggle('selected',companion === r);
    }
    const items = el(panel,'div','cabin-company-items');
    for (const [kind, title, art] of [
      ['call', '过来这里', 'grass'], ['snack', together ? '分点心' : '喂点心','cakebox'],
      ['jump', '跳一跳','slime'], ['ball', together ? '玩接球' : '抛绒球','crystal'],
      [together ? 'meet' : 'pat', together ? '贴贴' : '摸摸头','cushion'], ['story','讲故事','bookshelf'],
      ['nap', together ? '一起盖被' : '去睡觉','bed'], ['wake','起床啦','lantern'],
    ]) {
      const label = kind==='call' && together ? '一起走到指定地点' : title;
      const n = button(items,'','company-'+kind,label);
      skin(el(n,'span','cabin-company-icon'), art);
      el(n,'span','',title);
    }
    const tools=el(panel,'div','cabin-action-tools');
    button(tools,pair ? '积木接力 V':'挥镐练习 V','blocks-practice','用练习积木挥镐、抛接和追逐');
    button(tools,'搬积木','blocks-carry','先点一块积木，再选要搬去的地方');
    button(tools,'抛积木','blocks-throw','先点一块积木，再瞄准地面或黏液块');
    const setting=el(panel,'footer');
    button(setting,dim?'点亮壁灯':'调暗壁灯','light');
    const weather=button(setting,'窗外 · '+({clear:dim||!deps.adventure?'晴夜':'晴天',snow:'飘雪',rain:'细雨'})[sky],'sky','切换窗外天气');
    weather.disabled=world.classList.contains('has-custom-art');
    const sizes = el(panel, 'div', 'cabin-room-scale');
    const adapted = field.cellSize < Math.round(baseCellSize(field.width,field.portalRightReserve) * roomScale / 100);
    el(sizes,'span','',adapted ? '已适配布局' : '角色与积木');
    for (const value of ROOM_SCALES) {
      const size = button(sizes, value+'%', 'scale-'+value, '将角色和积木调至 '+value+'%');
      size.setAttribute('aria-pressed', String(value === roomScale));
      size.disabled = director.building();
    }
    const journey=button(panel,'','journey','出发计划 · 选地点、建材和房型');
    journey.className='cabin-album-link cabin-journey-link';
    el(journey,'span','').innerHTML=homesteadArt('map');
    el(journey,'strong','','出发计划');
    const label=({live:'双宠商量',demo:'演示商量'})[deps.councilMode?.()] || '本地建造';
    el(journey,'span','',(pair?label:'单宠')+'　›');
    if (pair) {
      const album=button(panel,'','moments','打开双宠手记');
      album.className='cabin-album-link';
      el(album,'span','').innerHTML=momentArt('book');
      el(album,'strong','','双宠手记');
      el(album,'span','',momentMarks.size+' / '+MOMENTS.length+'　›');
    }
    el(panel,'small','',company?.busy ? '点一下小伙伴，就能停下当前互动。' :
      '右键点名 · 招呼后点地面或平台 · 拖到床上可直接入睡');
  }
  function journey() {
    drawer('journey','出发计划');
    const mode=roles().length===2 && deps.councilMode?.();
    const stock=home.snapshot();
    const note=stock.plan ? '继续已商定的路线　'+planLabel(stock.plan):
      mode==='live' ? '让两只商量会向各自主会话发送邀请，可能计费。手选出发不调用模型。':
      mode==='demo' ? '演示使用两套模拟回复，不连接聊天模型。也可以自己选路线。':
      '这里可以手选路线。真实商量需要在两端的木屋设置中开启主位和伙伴。';
    el(panel,'small','',note);
    if (stock.lastTrip) el(panel,'small','journey-last','上次落成　'+planLabel(stock.lastTrip));
    const current=stock.plan || {place:'pine',style:'hearth',priority:'split'};
    function choices(key,items) {
      const list=el(panel,'div','journey-options');
      list.dataset.group=key;
      for (const [id,title,note] of items) {
        const n=button(list,'','trip-choice',title);
        n.dataset.value=id;
        n.setAttribute('aria-pressed',String(id===current[key]));
        if (key==='place') el(n,'span','journey-map').innerHTML=homesteadArt(id);
        if (key==='style') {
          const preview=el(n,'div','cabin-mini');
          for (const s of houseSteps(0,id)) {
            const cell=el(preview,'span');
            const {w,h}=blockDims(s.type);
            markRect(cell,(s.col+w/2-3.5)*10+48,(6-s.row-h)*10,w*10,h*10);
            skin(cell,s.type,s.state);
            if (s.layer==='bg') cell.style.filter='brightness(.7)';
          }
        }
        el(n,'strong','',title);
        if (note) el(n,'small','',note);
      }
    }
    choices('place',Object.entries(PLACES).map(([id,p])=>[id,p.label,p.wood+' · '+p.stone]));
    choices('style',HOUSE_STYLES.map(s=>[s.id,s.label,'木 '+s.wood+'　石 '+s.stone]));
    choices('priority',Object.entries(PRIORITIES));
    const foot=el(panel,'footer');
    button(foot,'‹  陪伴','company');
    if (stock.plan || mode==='live' || mode==='demo') {
      button(foot,stock.plan?'继续原计划':mode==='live'?'让她们商量':'看演示商量','homestead');
    }
    button(foot,'按选择出发','trip-go').className='primary';
    panel.scrollTop=0;
  }
  function album() {
    drawer('moments','双宠手记');
    const count=el(panel.querySelector('header'),'span','cabin-mark-count',momentMarks.size+' / '+MOMENTS.length);
    count.title='已经一起完成的互动';
    el(panel,'small','',!autoBuild ? '正在专心搭建。仍可点选互动，开启自主玩耍后会自己相约。' :
      mode!=='use' ? '搭建时暂停自主玩耍，按 Q 回到互动模式。' :
      '两只闲下来会自己相约。也可以选一张，邀请它们一起玩。');
    const list=el(panel,'div','cabin-album');
    for (const item of MOMENTS) {
      const reason=moments.hint(item);
      const marked=momentMarks.has(item.id);
      const tile=button(list,'','invite-'+item.id,reason ? item.title+' · '+reason : '邀请它们玩「'+item.title+'」');
      tile.dataset.marked=String(marked);
      tile.disabled=!!reason || director.building();
      el(tile,'span','cabin-stamp').innerHTML=momentArt(item.id);
      const label=el(tile,'span','');
      el(label,'strong','',item.title);
      el(label,'small','',reason || (marked ? '再玩一次' : '邀请一起玩'));
    }
    const bottom=el(panel,'footer');
    button(bottom,'‹  陪伴','company');
    el(bottom,'small','','一起玩到最后，图章就会点亮。');
  }
  function palette() {
    drawer('palette',`方块库 · 装入第 ${slot+1} 格`);
    const list = el(panel,'div','cabin-library');
    for (const {id,label:caption} of BLOCK_TYPES) {
      const n = button(list,'','select',caption);
      n.dataset.type = id;
      skin(n,id);
      el(n,'span','',caption);
    }
    el(panel,'small','',layer==='bg' ? '背景墙可使用木板、原木、圆石、草块、玻璃和书架' : '左键放置 · 右键挖掘 · Shift 替换 · R 旋转活塞/翻转床头');
    renderCounts();
  }
  function number(parent,title,name,value,min,max) {
    const box = el(parent,'label','',title);
    const input = el(box,'input');
    Object.assign(input,{type:'number',name,value,min,max});
    return input;
  }
  function quantities() {
    drawer('quantity','数量设置');
    const top = el(panel,'div','cabin-row');
    number(top,'房间上限','limit',field.maxBlocks,60,600);
    for (const [n,text] of [[120,'轻量'],[240,'标准'],[480,'大宅']]) button(top,text+' '+n,'limit-'+n);
    el(panel,'small','warning','超过 400 块时，低配设备可能变慢').hidden = field.maxBlocks<=400;
    const modes = el(panel,'div','cabin-row');
    for (const [id,title] of [['creative','无限建造'],['quota','自定义配额']]) {
      const opt = el(modes,'label');
      const radio = el(opt,'input');
      Object.assign(radio,{type:'radio',name:'supply',value:id,checked:field.supplyMode===id});
      el(opt,'span','',title);
    }
    button(modes,'按上限均分','split');
    const list = el(panel,'div','cabin-quotas');
    for (const {id,label:title} of BLOCK_TYPES) number(list,title,id,field.quotas[id],0,99);
    const foot = el(panel,'footer');
    el(foot,'small','','每种 0–99 · 调整后仅重置改过的库存');
    button(foot,'一键补满','refill');
    button(foot,'保存','apply').className='primary';
  }
  function plans() {
    drawer('plans','一起搭房子');
    const list=el(panel,'div','cabin-plans');
    for (const bp of BLUEPRINTS) {
      const n=button(list,'','plan-'+bp.id,bp.name);
      const preview=el(n,'div','cabin-mini');
      for (const b of bp.blocks) {
        const cell=el(preview,'span');
        const size=Math.min(13,86/bp.width,64/bp.height);
        const {w,h}=blockDims(b.type);
        markRect(cell,(b.dx+w/2-bp.width/2)*size+48,(bp.height-b.dy-h)*size,w*size,h*size);
        skin(cell,b.type,b.state);
        if (b.layer==='bg') cell.style.filter='brightness(.68)';
      }
      el(n,'span','',bp.name);
      el(n,'small','',bp.width+' × '+bp.height+' · '+bp.blocks.length+' 块');
    }
    if (deps.editBlueprint && canSave) {
      const row=el(panel,'div','cabin-row');
      const input=el(row,'input');
      Object.assign(input,{type:'text',name:'blueprint',maxLength:24,placeholder:'给蓝图起名（同名覆盖）'});
      input.setAttribute('aria-label','蓝图名称');
      button(row,`保存当前布局 ${blueprints.length}/8`,'save-bp').disabled=savingPlan;
      for (const bp of blueprints) {
        const item=el(panel,'div','cabin-saved');
        el(item,'span','',bp.name);
        el(item,'small','',bp.width+'×'+bp.height+' · '+bp.blocks.length+' 块');
        button(item,'搭建','plan-'+bp.id).disabled=savingPlan;
        button(item,'删除','delete-'+bp.id).disabled=savingPlan;
      }
    }
    el(panel,'small','', '优先在空地搭建；若空地不足会自动腾出冲突格（可 Ctrl+Z 撤回）。下方预设会重置场地和库存。');
    for (const [id,title] of [['cozy','温馨摆设'],['stairs','阶梯'],['scatter','散落'],['empty','清空木屋']]) {
      button(panel,title,'reset-'+id);
    }
  }
  function findOpenGroundCols(count=1,adjacent=false) {
    const mid = Math.floor(field.cols/2);
    const order = [];
    for (let d=0;d<field.cols;d++) {
      if (mid+d<field.cols) order.push(mid+d);
      if (d>0 && mid-d>=0) order.push(mid-d);
    }
    const safeCol = c => field.inside(c,0) &&
      field.colToX(c)+field.cellSize/2 <= field.width-field.portalRightReserve && !field.at(c,0,'fg');
    if (adjacent && count===2) {
      for (const c of order) if (safeCol(c) && safeCol(c+1)) return [c,c+1];
      return [];
    }
    const free = [];
    for (const c of order) {
      if (safeCol(c)) {
        free.push(c);
        if (free.length>=count) break;
      }
    }
    return free;
  }
  function ensureSkitProps(kind) {
    if (!field) return false;
    const avail = listAvailableSkits(field,played);
    if (avail.has(kind)) return true;
    if (kind==='house_living') {
      notice('屋里还没有完整房子，先点「搭房子 → 温馨小木屋」就能看安居演出啦！');
      return false;
    }
    if (kind==='tnt_panic' && field.blocks.some(b => b.layer==='fg' && b.type==='tnt')) return true;
    const placed = [];
    let lastErr = '';
    const addStageProp = (type,col,row=0,opts={}) => {
      if (field.blocks.length>=field.maxBlocks) { lastErr = 'limit'; return false; }
      const res = field.place(type,col,row,{layer:'fg',by:opts.by || 'init',state:opts.state});
      if (res.block) { placed.push(res.block); return true; }
      if (res.error) lastErr = res.error;
      return false;
    };
    if (kind==='craft_skit') {
      const [c] = findOpenGroundCols(1);
      if (c!=null) addStageProp('workbench',c,0);
    } else if (kind==='noteblock_jam') {
      const need = 2 - field.blocks.filter(b => b.layer==='fg' && b.type==='noteblock').length;
      if (need>0) {
        const cols = findOpenGroundCols(need);
        cols.forEach((c,i) => addStageProp('noteblock',c,0,{state:{semitone:i===0 ? 2 : 9}}));
      }
    } else if (kind==='slime_bounce') {
      const pair = findOpenGroundCols(2,true);
      if (pair.length===2) { addStageProp('slime',pair[0],0); addStageProp('slime',pair[1],0); }
      else {
        const [c] = findOpenGroundCols(1);
        if (c!=null) addStageProp('slime',c,0);
      }
    } else if (kind==='sand_prank') {
      const [c] = findOpenGroundCols(1);
      if (c!=null) addStageProp('sand',c,0);
    } else if (kind==='redstone_gag') {
      const pair = findOpenGroundCols(2,true);
      if (pair.length===2) {
        addStageProp('lever',pair[0],0,{state:{on:false}});
        addStageProp('lantern',pair[1],0,{state:{manual:false}});
      }
    } else if (kind==='chest_loot') {
      const [c] = findOpenGroundCols(1);
      if (c!=null) addStageProp('chest',c,0);
    } else if (kind==='tnt_panic') {
      const [c] = findOpenGroundCols(1);
      if (c!=null) addStageProp('tnt',c,0,{by:'user'});
    }
    if (placed.length) {
      update();
      notice('已自动摆好所需道具，马上开演！');
    }
    const ok = kind==='tnt_panic'
      ? field.blocks.some(b => b.layer==='fg' && b.type==='tnt')
      : listAvailableSkits(field,played).has(kind);
    if (!ok && lastErr) {
      notice(lastErr==='short' ? '当前配额模式缺少该演出道具，请先补充库存或切回无限建造' : problems[lastErr] || '空地不足，无法自动摆放道具');
    }
    return ok;
  }
  function skits() {
    drawer('skits','主题演出 · 手动点播');
    const quick = el(panel,'div','cabin-row');
    button(quick,'🎲 随机演一幕','skit-random').className='primary';
    el(quick,'small','','缺道具时会自动在空地摆好再开演');
    const list = el(panel,'div','cabin-skit-list');
    const avail = listAvailableSkits(field,played);
    const hasHouse = field.detectHouses().length>0;
    for (const meta of SKIT_CATALOG) {
      const ready = avail.has(meta.kind) || (meta.kind==='tnt_panic' && field.blocks.some(b => b.layer==='fg' && b.type==='tnt'));
      const item = el(list,'div','cabin-skit-item');
      const info = el(item,'div','cabin-skit-info');
      const title = el(info,'strong','',`${meta.icon} ${meta.label} `);
      const tag = el(title,'span','cabin-skit-tag'+(ready ? ' ready':''),
        ready ? '可演' : (meta.kind==='house_living' && !hasHouse ? '需搭房子' : '自动摆道具'));
      tag.dataset.ready = ready ? '1' : '0';
      el(info,'small','',meta.desc);
      button(item,'▶ 播放','play-skit-'+meta.kind,`播放 ${meta.label}`);
    }
  }
  async function changeBlueprint(command) {
    if (savingPlan || !canSave) return;
    const scope=controller;
    savingPlan=true;
    try {
      const result=await deps.editBlueprint(command);
      if (scope!==controller || exit) return;
      blueprints=result.blueprints;
      notice(command.op==='saveBlueprint'?'蓝图已保存':'蓝图已删除');
    } catch (error) {
      if (scope===controller && !exit) notice(error.message || '蓝图保存失败');
    } finally {
      if (scope===controller && !exit) {
        savingPlan=false;
        if (panel.dataset.view==='plans') plans();
      }
    }
  }
  function select(i) {
    stopActions();
    moments?.interrupt();
    slot = (i+9)%9;
    if (bench) return feed(bench,slots[slot]);
    mode = 'build';
    closePanel();
    renderBar();
  }
  function action(e) {
    const n = e.target.closest('button');
    if (exit || !n || n.disabled || !ui.contains(n)) return;
    lastEdit = now();
    const id = n.dataset.action;
    const input = name => panel.querySelector(`input[name="${name}"]`);
    if (id === 'exit') return onExitRequest?.();
    if (loading) return;
    if (id==='use' && plain() && trail.editor && panel.hidden && !bench) trail.edit(false);
    if (id.startsWith('watch-')) return parlor.control(id.slice(6));
    if (id==='parlor') return lounge();
    if (id==='lounge-auto') {
      parlor.toggle();
      const on=parlor.snapshot().auto;
      n.setAttribute('aria-pressed',String(on));
      n.textContent=on?'自主相约 · 开':'自主相约 · 关';
      return;
    }
    if (id.startsWith('lounge-')) return chooseParlor(id.slice(7));
    if (id==='homestead') return toggleHome();
    if (id==='journey') return journey();
    if (id==='trip-choice') {
      for (const b of n.parentElement.children) b.setAttribute('aria-pressed',String(n===b));
      return;
    }
    if (id==='trip-go') {
      const selected=Array.from(panel.querySelectorAll('.journey-options'),row=>
        [row.dataset.group,row.querySelector('[aria-pressed=true]').dataset.value]);
      return toggleHome(Object.fromEntries(selected));
    }
    stopActions();
    moments?.interrupt();
    if (id.startsWith('blocks-')) return startBlocks(id.slice(7),companion);
    if (id==='practice') return startBlocks('practice',null);
    if (id === 'moments') return album();
    if (id.startsWith('invite-')) {
      if (director.building()) return notice('等蓝图搭完再来玩吧。');
      if (director.active()) director.stop();
      company.clear();
      closePanel();
      const reason=moments.request(id.slice(7));
      if (reason) notice(reason);
      return;
    }
    if (id==='save-bp') {
      const name=input('blueprint').value.trim();
      if (!name) return notice('请先给蓝图起名');
      const plan=serializeBlueprint(field.blocks,name);
      if (!plan) return notice('请选择含 1 至 300 块的布局');
      return changeBlueprint({op:'saveBlueprint',...plan});
    }
    if (id.startsWith('delete-bp-')) {
      if (n.textContent==='删除') { n.textContent='确认删除'; return; }
      return changeBlueprint({op:'deleteBlueprint',id:id.slice(7)});
    }
    if (id === 'close' || panel.dataset.view === id) return closePanel();
    if (id === 'company') return companions();
    if (id.startsWith('with-')) return companions(id.slice(5));
    if (id.startsWith('scale-')) {
      const value = Number(id.slice(6));
      if (!ROOM_SCALES.includes(value) || director.building() || drag || roles().some(r => deps.isDragging?.(r))) return;
      if (roomScale !== value) {
        if (director.active()) director.stop();
        roomScale = value;
        onResize(true);
        save();
      }
      return companions(companion);
    }
    if (id === 'light' || id === 'sky') {
      if (id === 'light') {
        dim = !dim;
        sound(dim ? 'lampDim' : 'lampOn');
      } else sky = ({clear:'snow',snow:'rain',rain:'clear'})[sky];
      applyAtmosphere();
      moments.soon();
      save();
      return companions(companion);
    }
    if (id.startsWith('company-')) {
      closePanel();
      if (director.building()) return notice('等蓝图搭完，或先取消搭建。');
      if (director.active()) director.stop();
      const kind = id.slice(8);
      company.run(kind, companion);
      return;
    }
    company?.clear();
    if (id === 'quantity') return quantities();
    if (id === 'plans') return plans();
    if (id === 'skits') return skits();
    if (id === 'palette') return palette();
    if (id === 'skit-random') {
      closePanel();
      if (director.building()) return notice('正在搭房子，先暂停或取消蓝图再演吧');
      if (director.active()) director.stop();
      life?.wakeAll({ silent: true });
      wakeAllFromBed();
      if (!triggerRoutine()) notice(director.active()?'正在忙，稍等一会':'放个工作台或宝箱吧');
      return;
    }
    if (id.startsWith('play-skit-')) {
      const kind = id.slice(10);
      closePanel();
      if (director.building()) return notice('正在搭房子，先暂停或取消蓝图再演吧');
      if (director.active()) director.stop();
      life?.wakeAll({ silent: true });
      wakeAllFromBed();
      if (!ensureSkitProps(kind)) return;
      if (!director.play(kind)) notice('当前舞台条件暂不支持该演出，请清出一点空地再试');
      return;
    }
    if (id.startsWith('limit-')) {
      input('limit').value = id.slice(6);
      panel.querySelector('.warning').hidden = input('limit').valueAsNumber<=400;
      return;
    }
    if (id === 'split') {
      const total = clamp(Math.floor(input('limit').valueAsNumber || 240),60,600);
      BLOCK_TYPES.forEach(({id},i) => { input(id).value = Math.floor((total+20-i)/21); });
      panel.querySelector('[value="quota"]').checked = true;
      return;
    }
    if (id === 'apply' || id === 'refill') {
      const quotas = Object.fromEntries(BLOCK_TYPES.map(({id}) => [id,input(id).valueAsNumber]));
      const other=field===indoor ? outdoor : indoor;
      if (other && other.blocks.length>Math.max(60,input('limit').valueAsNumber || 0)) return notice('另一张地图上的积木超过了新上限。');
      const result = field.configure({maxBlocks:input('limit').valueAsNumber, quotas,
        supplyMode:panel.querySelector(':checked').value, refill:id==='refill'});
      if (result.error) return notice('请先减少场上的方块');
      other?.configure({maxBlocks:field.maxBlocks,quotas,supplyMode:field.supplyMode,refill:id==='refill'});
      update(result);
      closePanel();
      return;
    }
    if (id === 'select') { slots[slot] = n.dataset.type; return select(slot); }
    if (id === 'slot') return select(Number(n.dataset.slot)-1);
    if (id === 'safe') {
      safe = !safe;
      n.textContent = safe ? '防爆开' : '防爆关';
      n.classList.toggle('danger',!safe);
      save();
      return;
    }
    if (id === 'autoplay') {
      autoBuild = !autoBuild;
      syncAutoplayButton();
      trail?.refresh();
      if (!autoBuild) {
        if (director?.active() && !director.building()) director.stop();
        notice('专心搭建时，桌宠会安静在旁围观');
      } else {
        if (mode!=='use') { mode='use'; renderBar(); }
        trail?.resumeOpening();
        if (!exploring()) {
          if (roles().length===2) moments.soon();
          else if (!life?.isAnySleeping()) life?.triggerNow();
        }
        notice('已开启自主玩耍，桌宠可以自由探索啦');
      }
      save();
      return;
    }
    if (id.startsWith('plan-')) {
      const bp=getBlueprint(id.slice(5)) || blueprints.find(b=>b.id===id.slice(5));
      closePanel();
      if (director.building()) return notice('请先取消当前蓝图');
      if (bp && !director.start(bp,{allowClear:true})) {
        notice('舞台尺寸小于该蓝图，请放大窗口后再试');
      }
      return;
    }
    if (id==='pause') return director.paused() ? director.resume() : director.pause();
    if (id==='cancel') return director.stop();
    if (id === 'skit') {
      if (!triggerRoutine()) notice(director.active()?'正在忙，稍等一会':'放个工作台或宝箱吧');
      return;
    }
    if (id === 'undo' || id === 'redo') return history(id);
    if (id.startsWith('reset-')) return resetPreset(id.slice(6));
    if (id === 'layer') {
      layer = layer==='fg' ? 'bg':'fg';
      if (layer==='bg' && !BLOCK_TYPE_MAP[slots[slot]].bg) {
        const i = slots.findIndex(t => BLOCK_TYPE_MAP[t].bg);
        if (i<0) slots[slot]='oak';
        else slot=i;
      }
      render();
    } else mode=id;
    closePanel();
    closeBench();
    renderBar();
  }
  function keydown(e) {
    if (exit || e.defaultPrevented || e.isComposing || e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const k = e.key.toLowerCase();
    if (loading && k!=='escape') return;
    if (e.altKey) return;
    if (parlor?.key(e) || (k==='escape' && e.repeat)) return;
    if (!e.ctrlKey && !e.metaKey && trail?.key(k,e.repeat)) { e.preventDefault();return; }
    if (e.ctrlKey || e.metaKey) {
      if (!['z','y'].includes(k)) return;
      history(k==='y' || e.shiftKey ? 'redo':'undo');
    } else if (k==='escape') {
      if (!panel.hidden) closePanel();
      else if (selection) { stopActions(); notice('已取消搬运'); }
      else if (company?.calling) { company.clear(); notice('已取消招呼'); }
      else if (bench) closeBench();
      else onExitRequest?.();
    } else if (k==='g' || k==='j') {
      if (!e.repeat) lounge(k==='j');
    } else if (k==='h') {
      if (!e.repeat) toggleHome();
    } else if (k==='v') {
      if (!e.repeat) startBlocks('practice',panel.dataset.view==='company' ? companion : null);
    } else if (k==='c') {
      if (panel.dataset.view === 'company') closePanel();
      else companions();
    } else if (/^[1-9]$/.test(k)) select(Number(k)-1);
    else if (k==='r') {
      stopActions();
      moments?.interrupt();
      const b = pointer && field.hitTest(pointer.x,pointer.y);
      if (b?.type==='piston') toggle(b);
      else if (b?.type==='bed') {
        const result = field.toggle(b,'user');
        sound('blockPlace',b);
        notice('床头朝向 '+(b.state.facing==='right'?'右 →':'左 ←'));
        update(result);
      } else if (mode==='build' && slots[slot]==='bed') {
        bedFacing = bedFacing==='right' ? 'left' : 'right';
        notice('床头朝向 '+(bedFacing==='right'?'右 →':'左 ←'));
        if (ghost && !ghost.hidden) ghost.dataset.facing = bedFacing;
      } else { dir = direction[dir]; notice('活塞朝向 '+symbol[dir]); renderBar(); }
    } else {
      const id = {q:'use',b:'build',x:'mine',tab:'layer',e:'palette'}[k];
      if (!id) return;
      bar.querySelector(`[data-action="${id}"]`).click();
    }
    e.preventDefault();
  }

  function petPriority(x,y) {
    return !!(field && !trail?.drawer && !trail?.crossing && deps.petAt?.(x,y) && (mode==='use' || !field.hitTest(x+pan(),y,layer)));
  }
  function ignored(e) {
    return !!e.target.closest?.('.cabin-ui,.cabin-return-portal,.pet-menu,#chat-box,#conversation-tools,#concert-bar,.stage-bubble');
  }
  function contextMenu(e) {
    if (!field || exit || loading) return false;
    if (trail?.drawer || trail?.crossing || exploring() && !trail.editor) {e.preventDefault();return true;}
    if (e.target.closest?.('.cabin-ui,.cabin-return-portal')) { e.preventDefault(); return true; }
    if (ignored(e)) return false;
    if (selection) { e.preventDefault(); stopActions(); return true; }
    if (petPriority(e.clientX,e.clientY)) {
      e.preventDefault();
      companions(deps.petAt(e.clientX,e.clientY));
      return true;
    }
    const b = field.hitTest(e.clientX+pan(),e.clientY,layer);
    if (!b) return false;
    stopActions();
    moments?.interrupt();
    e.preventDefault();
    if (!director.building()) director.stop();
    lastEdit = now();
    mine(b);
    return true;
  }
  function paint(cell,replace,first=false) {
    if (!cell) return;
    const {col,row} = cell;
    const k = col+','+row;
    if (drag?.seen.has(k)) return;
    drag?.seen.add(k);
    const b = field.at(col,row,layer);
    if (mode==='mine') return mine(b);
    if (!replace && b) {
      if (first && interactive.has(b.type)) toggle(b);
      return;
    }
    const type = slots[slot];
    const st = type==='bed' ? {facing:bedFacing} : {dir};
    const result = field.place(type,col,row,{layer,replace,state:st,snap:true,checkPortal:true});
    if (result.block) sound('blockPlace',result.block);
    update(result,result.block);
  }
  function down(e) {
    if (exit || loading || e.button!==0 || drag || !e.isPrimary) return;
    if(e.target.closest?.('[data-trail="local-choice"],.cabin-hall,.cabin-arcade,.arcade-result'))return;
    trail?.input();
    if (trail?.drawer || trail?.crossing) return;
    const x=e.clientX+pan(), y=e.clientY;
    const quick = e.target.closest?.('#cabin-hotbar [data-slot]');
    if (!quick && (ignored(e) || !stageRoot.contains(e.target))) return;
    if (exploring() && !trail.editor) {
      if (!panel.hidden) return closePanel();
      if (!petPriority(e.clientX,y)) trail.ground(x);
      return;
    }
    if (!quick && selection) {
      e.preventDefault();
      e.stopPropagation();
      selectBlock(field.cellAt(x,y));
      return;
    }
    stopActions();
    moments?.interrupt();
    if (!quick && !panel.hidden) { closePanel(); return; }
    if (!quick && company?.calling) {
      e.preventDefault();
      e.stopPropagation();
      company.callTo(x,y);
      return;
    }
    company?.clear();
    if (director.active() && !director.building()) {
      director.stop();
      if (petBench) closeBench();
    }
    if (!quick && petPriority(e.clientX,y)) return;
    const cell = field.cellAt(x,y);
    if (!cell && !quick) return;
    const b = cell && field.at(cell.col,cell.row,layer);
    if (!quick && mode==='use' && !b) { closeBench(); return; }
    lastEdit = now();
    drag = {id:e.pointerId, x,y, seen:new Set(), source:quick?.dataset.type || (mode==='use' ? b:null)};
    if (!drag.source) paint(cell,e.shiftKey,true);
    else if (!quick) e.preventDefault();
  }
  function move(e) {
    if (exit || loading) return;
    const x=e.clientX+pan(), y=e.clientY;
    pointer = {x,y};
    pointerAt = now();
    ghost.hidden = true;
    if (drag && drag.id!==e.pointerId) return;
    const cell = field.cellAt(x,y);
    if (selection) return aimAt(ignored(e) ? null:cell);
    if (drag?.source && Math.hypot(drag.x-x,drag.y-y)>10) {
      const type = drag.source.type || drag.source;
      if (!drag.icon) {
        drag.icon = el(effects,'div','cabin-item');
        skin(drag.icon,type);
      }
      mark(drag.icon,x,y,34);
      return;
    }
    if (ignored(e) || !cell || !panel.hidden || deps.isBusy?.() || petPriority(e.clientX,y)) return;
    if (drag && !drag.source) paint(cell,e.shiftKey);
    if (mode!=='build') return;
    const type = slots[slot];
    const {col,row}=cell;
    const {w,h}=blockDims(type);
    const snap=field.resolvePlaceAnchor(type,col,row,layer,e.shiftKey,{checkPortal:true});
    const ac=snap?.col ?? col, ar=snap?.row ?? row;
    const center=field.blockCenter(type,ac,ar);
    ghost.hidden=false;
    markRect(ghost,center.x,center.y,center.width,center.height);
    ghost.classList.toggle('invalid',!snap);
    ghost.dataset.facing=type==='bed' ? bedFacing : '';
    ghost.dataset.w=String(w);
    ghost.dataset.h=String(h);
    if (ghost.dataset.type!==type) {
      skin(ghost,type);
      ghost.dataset.type=type;
    }
  }
  function up(e) {
    if (!drag || (e.pointerId!=null && e.pointerId!==drag.id)) return;
    const {source,icon}=drag;
    drag=null;
    icon?.remove();
    lastEdit=now();
    if (e.type!=='pointerup' || !source || exit) return;
    if (!icon) {
      if (source.type && layer==='fg') toggle(source);
      return;
    }
    const x=e.clientX+pan(),y=e.clientY;
    const target = field.hitTest(x,y);
    if (target?.type==='workbench' && target!==source) return feed(target,source);
    if (grid?.contains(e.target)) return feed(bench,source);
    const cell = field.cellAt(x,y);
    if (!cell || ignored(e)) return;
    const result = source.type ? field.move(source,cell.col,cell.row) :
      field.place(source,cell.col,cell.row,{layer,state:source==='bed'?{facing:bedFacing}:{dir},snap:true,checkPortal:true});
    if (result.block) sound('blockPlace',result.block);
    update(result,result.block);
  }

  function cancelActivity() {
    stopActions();
    moments?.interrupt();
    company?.clear();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const role of new Set([...routes.keys(), ...moves.keys()])) stopRoleMotion(role);
    landingPending = false;
    for (const timer of autoCloseDoors.values()) clearTimeout(timer);
    autoCloseDoors.clear();
    for (const node of bedBlankets.values()) node.remove();
    bedBlankets.clear();
    wakeAllFromBed();
    bedOccupants.clear();
    life?.reset();
    if (frame) cabinClock.cancel(frame);
    frame=null;
    dropGuide=null;
    lifeTimer=null;
    for (const n of tiles.values()) {
      n.classList.remove('fuse','open-chest','slime-squish','sand-impact');
      n.querySelector('.cabin-crack')?.remove();
    }
    world?.classList.remove('cabin-shake');
    blocks?.classList.remove('cabin-shake');
    ui.querySelectorAll('.cabin-craft').forEach(n => n.remove());
    toast.textContent = '';
    closeBench();
    fuses.clear();
    mining.clear();
    petMining.clear();
    drops.clear();
    effects.replaceChildren();
    ghost.hidden = true;
    pointer = drag = null;
    deps.stopSound?.();
  }
  function history(op) {
    stopActions();
    director.stop();
    if (!field[op]()) return;
    cancelActivity();
    closePanel();
    update();
    scheduleLife();
    schedule();
  }
  function resetPreset(name='cozy') {
    if (!field || exit) return;
    stopActions();
    director.stop();
    field.remember();
    cancelActivity();
    closePanel();
    field.spawnPreset(name);
    played.clear();
    field.inventory = {...field.quotas};
    if (field.supplyMode==='quota') {
      for (const b of [...field.blocks]) {
        if (field.inventory[b.type]) field.inventory[b.type]--;
        else field.erase(b);
      }
    }
    sound('blockPlace');
    update();
    scheduleLife();
    schedule();
  }
  function triggerRoutine() {
    if (selection || actions?.busy || parlor?.busy) return false;
    if (!field || exit || drag || bench || fuses.size || company?.busy || deps.isBusy?.()) return false;
    if (director.building()) return false;
    if (director.active()) director.stop();
    life?.wakeAll({ silent: true });
    wakeAllFromBed();
    if (director.play()) return true;
    return Boolean(life?.triggerNow());
  }
  function schedule() {
    cancel(skitTimer);
    skitTimer = later(() => {
      if (!exploring() && !trail?.reserved && canPlay() && !playBlocked() && !moments?.peaceful && now()-lastEdit>=10000 && !life?.isAnySleeping()) {
        triggerRoutine();
      }
      schedule();
    },25000+Math.random()*20000);
  }
  function project(steps) {
    guides.replaceChildren();
    for (const s of steps) {
      const g=el(guides,'div','cabin-guide');
      const {w,h}=blockDims(s.type);
      const center=field.blockCenter(s.type,s.col,s.row);
      g.dataset.cell=s.col+','+s.row;
      g.dataset.layer=s.layer;
      g.dataset.type=s.type;
      g.dataset.w=String(w);
      g.dataset.h=String(h);
      markRect(g,center.x,center.y,center.width,center.height);
      if (!field.at(s.col,s.row,s.layer)) skin(g,s.type,s.state);
    }
  }
  function choreography() {
    function turn(r,x) {
      const p=bodyPoint(r);
      if (!isMoving(r) && !bedOccupants.has(r)) place(r,p.x,p.y,x<p.x ? -1:1);
    }
    return createCabinChoreo({
      field,roles,later,cancel,move:moveRoleToCell,jump,point:bodyPoint,hand,turn,
      isMoving, canReach, stopMotion:stopRoleMotion,
      look(a,b) { turn(a,bodyPoint(b).x); turn(b,bodyPoint(a).x); },
      face(r,expr) { if (roles().includes(r)) setFace?.(r,expr); },
      status(state) {
        controls.replaceChildren();
        controls.hidden=state==='idle';
        if (!controls.hidden) {
          button(controls,state==='paused'?'继续施工':'暂停施工','pause');
          button(controls,'取消蓝图','cancel');
        }
      },
      busy:()=>exit || drag || !panel.hidden || (bench && !petBench) || deps.isBusy?.(),
      cancelPetMining() {
        for (const [id,crack] of petMining) { crack.remove(); mining.delete(id); }
        petMining.clear();
      },
      spark,fly,notice,sound,update,project,celebrate,played,mine,toggle,openBench,feed,note,loot,ignite,
      squishSlime:squishSlimePad,sandShower,
      sleepOnBed:(role, block, slot) => life?.onPetDropped(role, {type:'bed', block, slot}),
      wakeAll:()=>{
        for (const role of roles()) if (routes.has(role) && !moves.has(role)) stopRoleMotion(role);
        life?.wakeAll({silent:true});
        wakeAllFromBed();
      },
      onRoutineEnd:()=>{},
      pose:setPose,
      bubble:emitCabinBubble,
    });
  }
  function fitRoom() {
    const {width:innerWidth,height:innerHeight}=viewport();
    if (plain()) {
      // A column remains at the same position in the landscape across resizes.
      // The viewport and the physics grid have different widths outdoors.
      field.viewWidth=innerWidth;
      field.portalRightReserve=0;
      field.buildLeftPx=innerWidth*.375;
      field.fixedSize=innerWidth/field.span;
      field.resize({width:innerWidth*3,height:innerHeight,floor:floorVal()});
      return;
    }
    // A zoom preference changes the grid, never the positions stored for existing furniture.
    const used = Math.max(0, ...field.blocks.map(b => b.col + blockDims(b.type).w));
    const available = innerWidth - field.portalRightReserve - 32;
    const preferred = Math.round(baseCellSize(innerWidth,field.portalRightReserve) * roomScale / 100);
    const rows = Math.max(1, ...field.blocks.map(b => b.row + blockDims(b.type).h));
    const height = innerHeight - floorVal() - (innerWidth <= 1210 ? 116 : 96);
    field.fixedSize = clamp(Math.floor(Math.min(available / Math.max(6,used),height / rows)),10,preferred);
    field.resize({width:innerWidth,height:innerHeight,floor:floorVal()});
  }
  function onResize(scaleChanged = false) {
    // The game has a separate camera. Resize the cabin once on return so a
    // rotation or a maximized window cannot silently forfeit a round.
    if (!field || exit || parlor?.projecting) return;
    const {width:innerWidth,height:innerHeight}=viewport();
    const resized = scaleChanged === true || innerWidth!==(field.viewWidth || field.width) || innerHeight!==field.height;
    if (resized) {
      if(trail?.cooperation)trail.cancel();
      stopActions(false);
      moments?.interrupt();
      company?.clear();
    }
    if (resized && director?.building()) {
      director.stop();
      notice('画面尺寸变了，已保留当前进度');
    }
    const previous = resized ? roles().map(role => {
      const p = bodyPoint(role);
      return { role, col:field.xToCol(p.x), row:Math.round((field.height-field.floor-p.y)/field.cellSize) };
    }) : [];
    const sleepers = [...bedOccupants].map(([role, occ]) => {
      const bed = field.blocks.find(b => b.id === occ.id);
      return {role, occ, bed, offset: occ.col - (bed?.col ?? 0)};
    });
    fitRoom();
    stageRoot.style.setProperty('--cabin-pet-scale',String(petScale()));
    deps.setPetScale?.(petScale());
    for (const {role,occ,bed,offset} of sleepers) if (bed) {
      Object.assign(occ,{ col:bed.col + offset, x:bed.x, y:bed.y });
      place(role,field.colToX(occ.col),field.tierTopY(bed.row-1),offset ? -1 : 1,{airborne:true});
      alignSleepers(bed);
    }
    for (const { role,col,row } of previous) {
      if (deps.isDragging?.(role) || bedOccupants.has(role)) continue;
      stopRoleMotion(role);
      const x = clamp(field.colToX(Math.min(col, field.cols-1)),40*petScale(),field.width-field.portalRightReserve-16);
      place(role,x,field.tierTopY(clamp(row,0,field.maxRows-1)-1));
    }
    world.style.setProperty('--cabin-floor',field.floor+'px');
    blocks.style.setProperty('--cabin-cell',field.cellSize+'px');
    blocks.style.setProperty('--cabin-origin-x',field.originX+'px');
    blocks.style.setProperty('--cabin-floor',field.floor+'px');
    Object.assign(portalEl.style,{width:PORTAL_W+'px',height:PORTAL_H+'px',bottom:field.floor+'px',left:(innerWidth-80)+'px'});
    if (exploring()) Object.assign(portalEl.style,{left:'94.8%',width:Math.min(PORTAL_W,innerWidth*.084)+'px',height:Math.min(PORTAL_H,innerWidth*.112)+'px'});
    render();
    recheckFeet();
    trail?.resize();
  }
  function connectField(supplies,results) {
    director=choreography();
    life=buildLife();
    company=buildCompany();
    moments=buildMoments();
    actions=buildActions();
    home=buildHomestead(supplies);
    parlor=buildParlor(results);
    ambianceSig='';
    renderBar();
  }
  function prepareTrip() {
    stopActions();
    director.stop();
    company.clear();
    moments.interrupt();
    closePanel();
    closeBench();
    life.wakeAll({silent:true});
    for (const r of roles()) releaseActor(r);
    mode='use';
    layer='fg';
    renderBar();
    ghost.hidden=true;
  }
  function visitField(scene) {
    if (scene==='plain') return outdoor;
    if (scene==='mine') return cavern;
    if (scene!=='home') return indoor;
    const key=trail.state.residence;
    const entry=findResidences(outdoor).find(h=>h.key===key);
    if (!entry || (!rooms.has(key) && rooms.size>=MAX_ROOMS)) {
      trail.state.scene='plain';
      return outdoor;
    }
    const room=rooms.get(key) || {};
    if (!room.field) {
      const {width:innerWidth,height:innerHeight}=viewport();
      const saved=room.layout;
      const base=indoor.exportState().prefs;
      const size=Math.max(10,Math.min(42,Math.floor((innerWidth-196)/22)));
      const plot=new CabinBlockField({width:innerWidth,height:innerHeight,cellSize:size,...base,inventory:saved?.inventory});
      if (!saved) furnishResidence(plot,entry.style);
      else for (const b of saved.blocks) plot.add(b);
      plot.solveRedstone({restore:true});
      plot.settleGravity();
      rooms.set(key,{field:plot});
    }
    return rooms.get(key).field;
  }
  function swapField(scene,x) {
    const stock=home.snapshot(),record=parlor.snapshot();
    for (const id of field.drops.keys()) field.collect(id);
    cancelActivity();
    for(const n of tiles.values()) n.remove();
    tiles.clear();played.clear();bubbleCooldowns.clear();
    field=visitField(scene);
    blast=null;
    lastEdit=now();
    wasHouse=!!field.detectHouses().length;
    fitRoom();
    connectField(stock,record);
    arrivalX=x;
    placePetsSafely();
    arrivalX=undefined;
    onResize();
    seatArrivalsTogether();
    scheduleLife();
    schedule();
  }
  function mountTrail(saved) {
    return createTrail({
      root:stageRoot,wall:world,el,now,roles,name:roomName,field:()=>field,home:()=>home,
      arrival:deps.arrival?.()!==false,consult:deps.consult,councilMode:deps.councilMode,
      arcadeInvite:deps.arcadeInvite?.()===true,
      parlor:()=>parlor.snapshot(),canSeat:()=>parlor.canSeat(),
      play(id){
        if(id==='board' || isParlor(id)) {
          const game=id==='board'?(Math.random()<.5?'four':'gomoku'):id;
          return parlor.start(game,'auto')==='started';
        }
        if(id==='read' && roles().length===2 && !moments.request('book'))return true;
        company.run(id==='read'?'story':'ball');
        return company.busy;
      },
      outdoor,rooms,petHeight:r=>getBodies?.()?.[r]?.layout?.box?.h ?? 92*petScale(),
      canRoll:()=>mode==='use' && !parlor?.busy && !actions?.busy && !selection,
      pan(offset) {
        const translate=offset?-offset+'px 0':'';
        blocks.style.translate=effects.style.translate=translate;
        deps.camera?.(offset);
      },
      clearBubble:deps.clearBubble,
      canReach,move:moveRoleToCell,stop:stopRoleMotion,point:bodyPoint,hand,jump,turn:turnTo,moving:isMoving,
      place,gait:deps.setGait,stopNod:deps.stopNod,
      zoom(value) {
        const scale=petScale()*value;
        stageRoot.style.setProperty('--cabin-pet-scale',String(scale));
        deps.setPetScale?.(scale);
      },
      say:deps.showBubble,speaking:deps.speaking,face:setPose,sound,spark,notice,save,reduced,
      effects,gaze:(role,aim)=>deps.setPetGaze?.(role,aim),
      nod:r=>{if(!reduced())deps.nod?.(r);},sleeping:r=>bedOccupants.has(r) || deps.getPetMode?.(r)==='sleep',
      dragging:r=>!!deps.isDragging?.(r),autoplay:()=>autoBuild,
      locked:()=>exit || loading || !!drag || !!deps.isBusy?.(),
      occupied:()=>playBlocked() || moments.busy || roles().some(isMoving) || life.isAnySleeping(),
      canTravel:()=>{
        if (!director.building() && !fuses.size && !mining.size && !savingPlan) return true;
        notice('等手上的工作结束再推门吧。');
        return false;
      },
      exit:onExitRequest,prepare:prepareTrip,swap:swapField,lounge,startHome:toggleHome,company:companions,
      stepOut(x) {
        // Walk away from the threshold on a clear floor. In a furnished
        // doorway keep the safe landing already selected by the pathfinder.
        const list=roles().sort((a,b)=>bodyPoint(a).x-bodyPoint(b).x);
        return Promise.all(list.map((role,i)=>{
          const end=bodyPoint(role).x,start=x+(i*1.65+.32)*field.cellSize;
          if (end<=start || !deps.walkRole) return;
          for(let c=field.xToCol(start);c<=field.xToCol(end);c++) {
            if(isSolid(field.at(c,0)) || isSolid(field.at(c,1)) || field.at(c,0)?.type==='bed')return;
          }
          place(role,start,field.tierTopY(-1),1);
          return deps.walkRole(role,end,{run:true,yPx:field.tierTopY(-1),timeoutMs:545});
        }));
      },
      panelOpen:()=>!panel.hidden || !!bench || !!selection || !!company.calling,
      closePanels(){ closePanel();closeBench(); },
      soundToggle:deps.soundToggle,soundOn:deps.soundOn,
      action:id=>ui.querySelector('[data-action="'+id+'"]')?.click(),
    },saved);
  }
  function hydrate(state) {
    const {width:innerWidth,height:innerHeight}=viewport();
    loading=false;
    safe=state?.prefs?.safeTnt!==false;
    autoBuild=state?.prefs?.autoBuild!==false;
    dim=state?.prefs?.dim === true;
    sky=state?.prefs?.sky || 'clear';
    roomScale=ROOM_SCALES.includes(state?.prefs?.roomScale) ? state.prefs.roomScale : 75;
    momentMarks=new Set(state?.prefs?.momentMarks || []);
    applyAtmosphere();
    blueprints=state?.blueprints ?? [];
    field=new CabinBlockField({width:innerWidth,height:innerHeight,floor:floorVal(),...state?.prefs,inventory:state?.layout?.inventory});
    if (state?.layout?.blocks) {
      for (const b of state.layout.blocks) field.add(b);
      fitRoom();
      field.solveRedstone({restore:true});
      field.settleGravity();
      wasHouse=!!field.detectHouses().length;
    } else if (field.supplyMode==='creative') {
      // Size the first layout before furnishing. Five columns on the left,
      // nine for two approaches and the house, four for the workbench area.
      if (field.cols<18) {
        field.fixedSize=Math.max(10,Math.floor((field.width-field.portalRightReserve-32)/18));
        field.resize();
      }
      furnishRoom(field);
    }
    if (deps.adventure) {
      indoor=field;
      if (!state?.layout?.blocks) fitRoom();
      outdoor=new CabinBlockField({width:innerWidth*3,height:innerHeight,...state?.prefs,
        portalRightReserve:0,inventory:state?.plain?.inventory});
      outdoor.span=state?.prefs?.trail?.span || clamp(Math.round((state?.plain?.cols ? (state.plain.cols+1)/.89 :
        innerWidth/(baseCellSize(innerWidth,0)*roomScale/100))),26,256);
      cavern=new CabinBlockField({width:innerWidth,height:innerHeight,portalRightReserve:Math.round(innerWidth*.09)});
      for(const [key,layout] of Object.entries(state?.rooms || {})) rooms.set(key,{layout});
      for (const b of state?.plain?.blocks ?? []) outdoor.add(b);
      // Both maps are saved together, even if one has never been shown.
      field=outdoor;
      fitRoom();
      outdoor.solveRedstone({restore:true});
      outdoor.settleGravity();
      trail=mountTrail(state?.prefs?.trail);
      field=visitField(trail.state.scene);
      fitRoom();
      wasHouse=!!field.detectHouses().length;
    }
    const shield=hud.querySelector('[data-action="safe"]');
    shield.textContent=safe?'防爆开':'防爆关';
    shield.classList.toggle('danger',!safe);
    syncAutoplayButton();
    connectField(state?.prefs?.homestead,state?.prefs?.parlor);
    if (exploring() || trail?.state.scene==='home') placePetsSafely();
    onResize();
    if (deps.getBodies) {
      // A clear tile behind the two-high workbench can still trap an arriving
      // pet. Check access to the room once, before normal movement starts.
      const arrivals=roles();
      const landing=findSafeSpawnCols(arrivals);
      const blocked = arrivals.filter((r,i) => {
        const p = bodyPoint(r);
        const col = field.xToCol(p.x);
        const row = clamp(Math.round((field.height - field.floor - p.y) / field.cellSize), 0, field.maxRows - 1);
        return isSolid(field.at(col,row)) || isSolid(field.at(col,row+1)) || field.at(col,row)?.type==='bed' ||
          p.x>field.width-field.portalRightReserve || !canReach(r,landing[i],0);
      });
      if (blocked.length) placePetsSafely(blocked);
    }
    seatArrivalsTogether();
    scheduleLife();
    schedule();
  }
  function enter({customArt={}}={}) {
    if (field) return;
    exit=false;
    wasHouse=false;
    lastEdit=now();
    slot=0;
    layer='fg';
    dir='right';
    bedFacing='left';
    mode='use';
    slots=['oak','log','glass','door','lantern','workbench','sand','slime','lever'];
    safe=canSave=loading=true;
    savingPlan=false;
    blueprints=[];
    field=new CabinBlockField({width:innerWidth,height:innerHeight,floor:floorVal()});
    world = el(stageRoot,'div','#cabin-world');
    if (!deps.adventure) world.innerHTML = createCabinBackdropSvg();
    ambiance=el(world,'div','cabin-ambiance');
    ambianceSig='';
    el(world,'div','cabin-vignette');
    el(world,'div','cabin-floor-strip');
    stageRoot.prepend(world);
    const returnLabel=globalThis.document?.documentElement?.dataset?.localGame ? '存档退出' :
      cabinClock.fullscreen ? '保存离屋' : '穿门回桌面';
    portalEl=button(stageRoot,'','exit',returnLabel+' (Esc)');
    portalEl.className='cabin-return-portal';
    portalEl.innerHTML=createPortalSvgMarkup({idPrefix:'cabin-ret-np'});
    el(portalEl,'span','portal-badge',returnLabel);
    blocks=el(stageRoot,'div','#cabin-blocks');
    guides=el(blocks,'div','cabin-guides');
    ghost=el(blocks,'div','cabin-snap-ghost');
    ghost.hidden=true;
    effects=el(stageRoot,'div','cabin-effects');
    ui=el(stageRoot,'div','cabin-ui');
    hud=el(ui,'div','#cabin-hud');
    el(hud,'output');
    for (const [key,title] of [['plans','搭房子 ▾'],['quantity','数量设置'],['undo','↶ 撤回'],['redo','↷ 重做'],
      ['autoplay','🐾 自主玩耍'],['skit','🎲 演一幕'],['skits','🎬 选演出 ▾'],['safe',safe?'防爆开':'防爆关'],['exit',returnLabel+' (Esc)']]) {
      const n=button(hud,title,key);
      if (key==='exit') {
        n.className='primary';
        if (cabinClock.fullscreen) n.title='保存并结束本次进屋。想让桌宠继续玩，请点左上角「切回工作」。';
      }
      if (key==='safe' && !safe) n.className='danger';
    }
    controls=el(ui,'div','cabin-build-controls');
    controls.hidden=true;
    bar=el(ui,'div','#cabin-hotbar');
    toast=el(ui,'div','cabin-notice');
    toast.setAttribute('role','status');
    panel=el(ui,'section','cabin-panel');
    panel.hidden=true;
    controller=new AbortController();
    const listen=(node,event,fn,capture=false) => node.addEventListener(event,fn,{capture,signal:controller.signal});
    listen(ui,'click',action);
    listen(panel,'input',e => {
      if (e.target.name==='limit') panel.querySelector('.warning').hidden = e.target.valueAsNumber<=400;
    });
    listen(window,'pointerdown',down,true);
    listen(window,'pointermove',move);
    for (const type of ['pointerup','pointercancel','blur']) listen(window,type,up);
    listen(window,'keydown',keydown,true);
    listen(window,'keyup',e=>trail?.release(e.key.toLowerCase()),true);
    listen(window,'blur',()=>trail?.release());
    listen(window,'visibilitychange',()=>{if(document.hidden)trail?.release();},true);
    if (document.addEventListener) listen(document,'visibilitychange',()=>{
      if (cabinClock.paused) { stopActions(false); moments?.interrupt(); }
    });
    listen(portalEl,'click',() => onExitRequest?.());
    listen(stageRoot,'wheel',e => {
      if (parlor?.projecting) return;
      if (!exit && !loading && !trail?.drawer && !trail?.crossing && panel.hidden && !bench && !drag && e.deltaY && !e.ctrlKey && !e.target.closest?.('input,textarea,.pet-menu,#chat-box,.cabin-panel')) {
        e.preventDefault();
        if (!trail?.wheel(e.deltaY) && (!exploring() || trail?.editor)) select(slot+Math.sign(e.deltaY));
      }
    });
    setCustomArt(customArt);
    const scope=controller;
    const state=deps.loadState?.(scope.signal);
    if (!state?.then) return hydrate(state);
    onResize();
    state.then(saved=>{
      if (scope===controller && !exit) hydrate(saved);
    },()=>{
      if (scope!==controller || exit) return;
      canSave=false;
      hydrate(null);
      notice('存档读取失败，本次仅试玩，未覆盖原存档');
    });
  }
  function getReturnPortalCenter() {
    if (portalEl) {
      const rect = portalEl.getBoundingClientRect?.();
      if (rect && rect.width > 0 && rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5 + pan(),
          y: rect.top + rect.height * 0.5,
          width: rect.width,
          height: rect.height,
        };
      }
    }
    return {
      x: Math.max(44, innerWidth - 36 - PORTAL_W * 0.5),
      y: innerHeight - floorVal() - PORTAL_H * 0.52,
      width: PORTAL_W,
      height: PORTAL_H,
    };
  }

  function prepareExit() {
    if (!field) return null;
    if (!exit) {
      if(trail?.cooperation)trail.cancel();
      parlor?.stop('leave');
      stopActions(false);
      director?.stop();
      life?.wakeAll();
      save(true);
      exit=true;
      trail?.freeze();
      stageRoot.classList.remove('trip-working');
      controller.abort();
      cancelActivity();
      portalEl.disabled=true;
      ui.hidden=true;
      for (const r of roles()) {
        stopRoleMotion(r);
        deps.setPetGaze?.(r, null);
        placeRole?.(r,bodyPoint(r).x,1);
      }
    }
    return getReturnPortalCenter();
  }
  function destroy() {
    if (!field) return;
    prepareExit();
    trail?.close();
    for (const n of [world,blocks,ui,effects,portalEl]) n.remove();
    tiles.clear();
    played.clear();
    bedBlankets.clear();
    bedOccupants.clear();
    bubbleCooldowns.clear();
    field=world=blocks=portalEl=ui=hud=bar=panel=toast=ghost=effects=art=controller=dropGuide=ambiance=null;
    blast=skitTimer=lifeTimer=life=noticeTimer=lastRoutine=director=guides=controls=blueprints=saveTimer=null;
    moments=momentMarks=company=parlor=null;
    actions=actionView=actionCtx=selection=null;
    home=homeLabel=homeBoard=nextHome=null;
    trail=indoor=outdoor=cavern=null;
    rooms.clear();
    pointerAt=ambianceSig=null;
  }
  return {enter,destroy,prepareExit,onResize,resetPreset,triggerRoutine,getReturnPortalCenter,setCustomArt,chatAction,chatStatus,
    walkWidth:()=>plain()?field.width:null,pan,
    isOpen:()=>!!field,hit:()=>!!field,contextMenu,petPriority,onPetDropped,onPetDragMove,onPetDragEnd,
    moveRoleToCell,placePetsSafely,onPetPressed,
    floor:floorVal,partyChanged:()=>trail?.refresh(),trackPet:()=>trail?.point(),
    companions, cancelCompany: () => {
      stopActions();
      moments?.interrupt();
      company?.clear();
      if (['company','moments','parlor'].includes(panel?.dataset.view)) closePanel();
    },
    getBlocks:()=>field?.blocks.map(b => ({...b,state:{...b.state}})) || []};
}
