// Wooden cabin. The field owns mutations, the view owns input, timers and motion.
import { BLOCK_TYPES, BLOCK_TYPE_MAP, bedBlanketSvg, bedSlotCol, blockDims, blockSvg, CabinBlockField, isSolid } from './cabin-blocks.js';
import { BLUEPRINTS, getBlueprint, serializeBlueprint } from './cabin-blueprints.js';
import { SKIT_CATALOG, createCabinChoreo, listAvailableSkits } from './cabin-choreo.js';
import { createCabinLife } from './cabin-life.js';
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
    <g transform="translate(640, 310)">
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
  const floorVal = () => Math.max(64, floorOffset?.() || 0);
  const now = () => performance.now();
  const timers = new Set(), tiles = new Map(), drops = new Map(), fuses = new Map(), moves = new Map();
  const mining = new Set(), played = new Set(), petMining = new Map(), moveTokens = new Map(), autoCloseDoors = new Map();
  const bedBlankets = new Map(), bedOccupants = new Map(), bubbleCooldowns = new Map();
  const routes = new Map();
  const isMoving = role => routes.has(role) || moves.has(role);
  let landingPending = false;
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
    const face = endX >= startX ? 1 : -1;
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
        elapsed += clamp(t - last, 0, 42);
        last = t;
        const u = clamp(elapsed / Math.max(1, ms), 0, 1);
        const yLin = easing === 'gravity'
          ? startY + (endY - startY) * (u * u)
          : startY + (endY - startY) * u - 4 * u * (1 - u) * height;
        place(role, startX + (endX - startX) * u, Math.max(66, yLin), face, { airborne: airborne && u < 1 });
        if (u < 1) motion.frame = requestAnimationFrame(step);
        else {
          moves.delete(role);
          deps.setPetAirborne?.(role, false);
          resolve(true);
        }
      };
      motion.frame = requestAnimationFrame(step);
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
    cancelAnimationFrame(motion.frame);
    moves.delete(role);
    motion.resolve(false);
  }
  function routeTo(role, col, row, avoidCols) {
    const start = bodyPoint(role);
    const from = {
      col: field.xToCol(start.x),
      row: clamp(Math.round((field.tierTopY(-1) - start.y) / field.cellSize), 0, field.maxRows - 1),
    };
    if (!field.inside(col, row) || field.colToX(col) > innerWidth - 32) return null;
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
    const goalX = clamp(field.colToX(col) + (options.xOffset || 0), 40, innerWidth - 40);
    let estimate = 0, prevX = start.x, prevY = start.y;
    for (const seg of segments) {
      seg.x = seg === segments.at(-1) ? goalX : clamp(field.colToX(seg.col), 40, innerWidth - 40);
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
              run, yPx: destY, timeoutMs: Math.ceil(2000 + distX * 1000 / (run ? 90 : 45)),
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
  function findSafeSpawnCols(count = 1) {
    if (!field) return [];
    const safeMaxX = field.width - field.portalRightReserve;
    const candidates = [];
    for (let c = 0; c < field.cols; c++) {
      if (field.colToX(c) + field.cellSize * 0.5 > safeMaxX) continue;
      const b0 = field.at(c, 0), b1 = field.at(c, 1);
      if ((!isSolid(b0) || b0?.type === 'bed' || b0?.type === 'cushion') && !isSolid(b1)) {
        candidates.push(c);
      }
    }
    if (!candidates.length) return Array.from({ length: count }, (_, i) => Math.min(field.cols - 1, Math.max(1, 2 + i * 3)));
    const mid = Math.floor(field.cols * 0.42);
    candidates.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    const chosen = [candidates[0]];
    for (let i = 1; i < count; i++) {
      const next = candidates.find(c => chosen.every(p => Math.abs(c - p) >= 2)) ?? candidates[Math.min(i, candidates.length - 1)];
      chosen.push(next);
    }
    return chosen;
  }
  function placePetsSafely(targetRoles = roles()) {
    if (!field || exit) return;
    const list = targetRoles.filter(r => roles().includes(r));
    if (!list.length) return;
    const cols = findSafeSpawnCols(list.length);
    list.forEach((r, i) => {
      stopRoleMotion(r);
      const col = cols[i] ?? cols[0];
      const face = list.length > 1 && i === 1 ? -1 : 1;
      place(r, field.colToX(col), field.tierTopY(-1), face);
    });
  }
  function onPetDragMove(role, x, y) {
    if (!field || exit || !effects) return;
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
  }
  function emitCabinBubble(role, text, ms = 2500, { skit = false } = {}) {
    if (!text || exit || !roles().includes(role) || !deps.showBubble) return false;
    const freq = deps.getLocalLinesFrequency?.() || 'normal';
    if (freq === 'quiet') return false;
    if (deps.canShowLocalBubble && !deps.canShowLocalBubble(role)) return false;
    const t = now();
    const minGap = freq === 'lively' ? (skit ? 2000 : 4000) : (skit ? 3800 : 10000);
    if (t - (bubbleCooldowns.get(role) || 0) < minGap) return false;
    bubbleCooldowns.set(role, t);
    deps.showBubble(role, text, ms);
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
    btn.textContent = autoBuild ? '🐾 自主玩耍' : '🧱 专心搭建';
    btn.classList.toggle('is-focus-build', !autoBuild);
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
  function buildLife() {
    return createCabinLife({
      field: () => field,
      roles,
      autoPlay: () => autoBuild,
      busy: () => exit || loading || !!drag || !panel?.hidden || !!bench || !!fuses.size || !!deps.isBusy?.() || !!director?.active(),
      point: bodyPoint,
      drops: () => [...drops.values()],
      pointer: () => pointer ? { x: pointer.x, y: pointer.y, at: pointerAt || 0 } : null,
      move: moveRoleToCell,
      isMoving, canReach,
      jump,
      face: setPose,
      gaze: (role, aim) => { if (roles().includes(role) && !exit) deps.setPetGaze?.(role, aim); },
      turn(r, x) {
        const p = bodyPoint(r);
        if (!isMoving(r) && !bedOccupants.has(r)) place(r, p.x, p.y, x < p.x ? -1 : 1);
      },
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
        life?.step();
        scheduleLife();
      }
    }, 550);
  }
  function onPetPressed(role) {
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
    if (!deps.getPetGroundY || reduced() || Math.hypot(px-x,py-y) <= 6) {
      return finishDrop(role, px, py, level, pillow, slotIndex, support);
    }
    const token = moveTokens.get(role);
    const duration = clamp(Math.sqrt(2 * Math.abs(py-y) / 1400) * 1000, 130, 780);
    void animateArc(role, x, y, px, py, 0, duration, 'gravity', token).then(landed => {
      if (!landed || !field || exit || moveTokens.get(role) !== token) return;
      if ((rest && field.at(field.xToCol(px), pillow.row) !== pillow) ||
          (support && field.at(col,level-1) !== support) ||
          py !== field.tierTopY((rest ? pillow.row : level)-1)) return recheckFeet();
      finishDrop(role, px, py, level, pillow, slotIndex, support);
    });
  }
  function finishDrop(role, px, py, level, pillow, slotIndex, support) {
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
    }
  }
  function recheckFeet() {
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
    if (!frame) frame = requestAnimationFrame(attract);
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
    if (drops.size) frame = requestAnimationFrame(attract);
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
        jump(role,clamp(p.x+(p.x<b.x ? -64:64),44,innerWidth-44),p.y,96,520);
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
    mark(grid,clamp(b.x,51,innerWidth-51),Math.max(112,b.y-82),90);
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
    const data=field.exportState();
    Object.assign(data.prefs,{safeTnt:safe,autoBuild});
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
    renderCounts();
  }
  function closePanel() {
    panel.hidden = true;
    panel.id = '';
    panel.dataset.view = '';
    panel.replaceChildren();
  }
  function drawer(view,title) {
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
      const result = field.configure({maxBlocks:input('limit').valueAsNumber, quotas,
        supplyMode:panel.querySelector(':checked').value, refill:id==='refill'});
      if (result.error) return notice('请先减少场上的方块');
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
      if (!autoBuild) {
        if (director?.active() && !director.building()) director.stop();
        notice('已切换为专心搭建：桌宠会安静在旁围观');
      } else {
        life?.triggerNow();
        notice('已开启自主玩耍：桌宠可以自由探索啦');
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
    if (e.ctrlKey || e.metaKey) {
      if (!['z','y'].includes(k)) return;
      history(k==='y' || e.shiftKey ? 'redo':'undo');
    } else if (k==='escape') {
      if (!panel.hidden) closePanel();
      else if (bench) closeBench();
      else onExitRequest?.();
    } else if (/^[1-9]$/.test(k)) select(Number(k)-1);
    else if (k==='r') {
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
    return !!(field && deps.petAt?.(x,y) && (mode==='use' || !field.hitTest(x,y,layer)));
  }
  function ignored(e) {
    return !!e.target.closest?.('.cabin-ui,.cabin-return-portal,.pet-menu,#chat-box,#conversation-tools,#concert-bar,.stage-bubble');
  }
  function contextMenu(e) {
    if (!field || exit || loading) return false;
    if (e.target.closest?.('.cabin-ui,.cabin-return-portal')) { e.preventDefault(); return true; }
    if (ignored(e) || petPriority(e.clientX,e.clientY)) return false;
    const b = field.hitTest(e.clientX,e.clientY,layer);
    if (!b) return false;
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
    const x=e.clientX, y=e.clientY;
    const quick = e.target.closest?.('#cabin-hotbar [data-slot]');
    if (!quick && (ignored(e) || !stageRoot.contains(e.target))) return;
    if (!quick && !panel.hidden) { closePanel(); return; }
    if (director.active() && !director.building()) {
      director.stop();
      if (petBench) closeBench();
    }
    if (!quick && petPriority(x,y)) return;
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
    const x=e.clientX, y=e.clientY;
    pointer = {x,y};
    pointerAt = now();
    ghost.hidden = true;
    if (drag && drag.id!==e.pointerId) return;
    const cell = field.cellAt(x,y);
    if (drag?.source && Math.hypot(drag.x-x,drag.y-y)>10) {
      const type = drag.source.type || drag.source;
      if (!drag.icon) {
        drag.icon = el(effects,'div','cabin-item');
        skin(drag.icon,type);
      }
      mark(drag.icon,x,y,34);
      return;
    }
    if (ignored(e) || !cell || !panel.hidden || deps.isBusy?.() || petPriority(x,y)) return;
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
    const x=e.clientX,y=e.clientY;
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
    if (frame) cancelAnimationFrame(frame);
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
    if (!field || exit || drag || bench || fuses.size || deps.isBusy?.()) return false;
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
      if (autoBuild && now()-lastEdit>=10000 && panel.hidden && !bench && !director?.active() && !life?.isAnySleeping()) {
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
  function onResize() {
    if (!field || exit) return;
    const resized = innerWidth!==field.width || innerHeight!==field.height;
    if (resized && director?.building()) {
      director.stop();
      notice('画面尺寸变了，已保留当前进度');
    }
    field.resize({width:innerWidth,height:innerHeight,floor:floorVal()});
    world.style.setProperty('--cabin-floor',field.floor+'px');
    blocks.style.setProperty('--cabin-cell',field.cellSize+'px');
    blocks.style.setProperty('--cabin-origin-x',field.originX+'px');
    blocks.style.setProperty('--cabin-floor',field.floor+'px');
    Object.assign(portalEl.style,{width:PORTAL_W+'px',height:PORTAL_H+'px',bottom:field.floor+'px',left:(innerWidth-80)+'px'});
    render();
    recheckFeet();
  }
  function hydrate(state) {
    loading=false;
    safe=state?.prefs?.safeTnt!==false;
    autoBuild=state?.prefs?.autoBuild!==false;
    blueprints=state?.blueprints ?? [];
    field=new CabinBlockField({width:innerWidth,height:innerHeight,floor:floorVal(),...state?.prefs,inventory:state?.layout?.inventory});
    if (state?.layout?.blocks) {
      for (const b of state.layout.blocks) field.add(b);
      field.resize();
      field.solveRedstone({restore:true});
      field.settleGravity();
      wasHouse=!!field.detectHouses().length;
    } else if (field.supplyMode==='creative') field.spawnPreset();
    const shield=hud.querySelector('[data-action="safe"]');
    shield.textContent=safe?'防爆开':'防爆关';
    shield.classList.toggle('danger',!safe);
    syncAutoplayButton();
    director=choreography();
    life=buildLife();
    ambianceSig='';
    renderBar();
    onResize();
    if (deps.getBodies) {
      const blocked = roles().filter(r => {
        const p = bodyPoint(r);
        const col = field.xToCol(p.x);
        const row = clamp(Math.round((field.height - field.floor - p.y) / field.cellSize), 0, field.maxRows - 1);
        return isSolid(field.at(col, row)) || isSolid(field.at(col, row + 1));
      });
      if (blocked.length) placePetsSafely(blocked);
    }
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
    world.innerHTML = createCabinBackdropSvg();
    ambiance=el(world,'div','cabin-ambiance');
    ambianceSig='';
    el(world,'div','cabin-vignette');
    el(world,'div','cabin-floor-strip');
    stageRoot.prepend(world);
    portalEl=button(stageRoot,'','exit','穿门回桌面 (Esc)');
    portalEl.className='cabin-return-portal';
    portalEl.innerHTML=createPortalSvgMarkup({idPrefix:'cabin-ret-np'});
    el(portalEl,'span','portal-badge','穿门回桌面');
    blocks=el(stageRoot,'div','#cabin-blocks');
    guides=el(blocks,'div','cabin-guides');
    ghost=el(blocks,'div','cabin-snap-ghost');
    ghost.hidden=true;
    effects=el(stageRoot,'div','cabin-effects');
    ui=el(stageRoot,'div','cabin-ui');
    hud=el(ui,'div','#cabin-hud');
    el(hud,'output');
    for (const [key,title] of [['plans','搭房子 ▾'],['quantity','数量设置'],['undo','↶ 撤回'],['redo','↷ 重做'],
      ['autoplay','🐾 自主玩耍'],['skit','🎲 演一幕'],['skits','🎬 选演出 ▾'],['safe',safe?'防爆开':'防爆关'],['exit','穿门回桌面 (Esc)']]) {
      const n=button(hud,title,key);
      if (key==='exit') n.className='primary';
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
    listen(portalEl,'click',() => onExitRequest?.());
    listen(stageRoot,'wheel',e => {
      if (!exit && !loading && panel.hidden && !bench && !drag && e.deltaY && !e.ctrlKey && !e.target.closest?.('input,textarea,.pet-menu,#chat-box')) {
        e.preventDefault();
        select(slot+Math.sign(e.deltaY));
      }
    });
    setCustomArt(customArt);
    const scope=controller;
    const state=deps.loadState?.(scope.signal);
    if (!state?.then) return hydrate(state);
    onResize();
    state.then(saved=>{
      if (scope===controller && !exit) hydrate(saved);
    }).catch(()=>{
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
          x: rect.left + rect.width * 0.5,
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
      director?.stop();
      life?.wakeAll();
      save(true);
      exit=true;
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
    for (const n of [world,blocks,ui,effects,portalEl]) n.remove();
    tiles.clear();
    played.clear();
    bedBlankets.clear();
    bedOccupants.clear();
    bubbleCooldowns.clear();
    field=world=blocks=portalEl=ui=hud=bar=panel=toast=ghost=effects=art=controller=dropGuide=ambiance=null;
    blast=skitTimer=lifeTimer=life=noticeTimer=lastRoutine=director=guides=controls=blueprints=saveTimer=null;
    pointerAt=ambianceSig=null;
  }
  return {enter,destroy,prepareExit,onResize,resetPreset,triggerRoutine,getReturnPortalCenter,setCustomArt,
    isOpen:()=>!!field,hit:()=>!!field,contextMenu,petPriority,onPetDropped,onPetDragMove,onPetDragEnd,
    moveRoleToCell,placePetsSafely,onPetPressed,
    getBlocks:()=>field?.blocks.map(b => ({...b,state:{...b.state}})) || []};
}
