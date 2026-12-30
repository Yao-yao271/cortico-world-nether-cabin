// Standalone Wooden Cabin page controller: mounts createCabinWorld, renders animated
// solo/duo SVG pets with drag-and-drop & speech bubbles, manages custom art & SFX.
import { createCabinWorld } from './cabin-world.js';
import { cabinClock } from './cabin-clock.js';
import { groundTrip, mountCabinFigure } from './cabin-figure.js';
import { CUSTOM_ART_SLOTS, CUSTOM_ART_LABELS, customArtUrl } from './custom-art.js';
import { createSfx } from './sound.js';

const desktopView = document.documentElement.dataset.view === 'desktop';
const roomData = document.documentElement.dataset.stageRoom;
const stageRoom = roomData ? JSON.parse(decodeURIComponent(roomData)) : null;
let stageReady = false;
function notifyStage(event) {
  if (stageRoom && window.parent !== window) {
    window.parent.postMessage({type:'duo-cabin:' + event, visitNonce:stageRoom.visitNonce}, stageRoom.origin);
  }
}
const FLOOR_HEIGHT = 64;
const PET_W = 88;
const PET_H = 88;
let petScale = 1;
const PAT_LINES = {
  host: ['喵呜～摸摸头好舒服！', '呼噜呼噜～一起搭房子吧！', '嘿嘿，今天想盖什么呀？'],
  guest: ['呜噜～拍拍小尾巴！', '泡泡冒出来啦～', '我想去蹦黏液块！'],
};

const token = document.querySelector('meta[name="cabin-token"]')?.getAttribute('content') || '';
const stageRoot = document.getElementById('stage-root');
const petsRoot = document.getElementById('cabin-pets');
const btnDuo = document.getElementById('btn-toggle-duo');
const arrival = document.getElementById('cabin-arrival');
const btnArt = document.getElementById('btn-custom-art');
const btnSound = document.getElementById('btn-sound');
const artDrawer = document.getElementById('cabin-art-drawer');
const artGrid = document.getElementById('cabin-art-grid');
const artStatus = document.getElementById('cabin-art-status');
const artInput = document.getElementById('cabin-art-input');
const btnArtClose = document.getElementById('btn-art-close');
const leaveOverlay = document.getElementById('cabin-leave-overlay');
const btnReenter = document.getElementById('btn-reenter');
const btnClosePage = document.getElementById('btn-close-page');

const sfx = createSfx({ storageKey: 'nether-cabin.sound.v1', volume: 0.55 });
let record;
function syncRecord() {
  if (record) record.muted=!sfx.isOn() || cabinClock.background || document.hidden;
}
function playRecord(unavailable) {
  record?.pause();
  const song=record=new Audio('/web/pine-needle.mp3');
  song.volume=.56;
  syncRecord();
  void song.play().catch(()=>{ if (record===song) unavailable(); });
  return ()=>{
    if (record===song) record=null;
    song.pause();
    song.removeAttribute('src');
    song.load();
  };
}
let roomWidth = window.innerWidth || 1280, roomHeight = window.innerHeight || 720;
const walkWidth = () => cabin.walkWidth() || (cabinClock.background ? roomWidth : window.innerWidth);
let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  sfx.unlock();
}
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio, { passive: true });

let visit;
let source;
let councilMode='off';
let arrivalVisit=false;
let arcadeInvite=false;
function authHeaders(extra = {}) {
  return { Authorization: `Bearer ${token}`, ...(visit !== undefined && { 'x-cabin-visit': String(visit) }), ...extra };
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: authHeaders(options.headers || {}),
  });
  const data = await res.json().catch(() => ({ ok: false, reason: `HTTP ${res.status}` }));
  if (!res.ok || data.ok === false) {
    throw new Error(data.reason || `请求失败（HTTP ${res.status}）`);
  }
  return data;
}

async function consult(options,signal,onReply) {
  const body=JSON.stringify(Array.isArray(options)?{styles:options}:options);
  const res=await fetch('/api/cabin/council',{
    method:'POST',headers:authHeaders({'content-type':'application/json'}),body,signal,
  });
  if (!res.ok || !res.body) return null;
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='',plan;
  for (;;) {
    const {done,value}=await reader.read();
    if (done) return plan;
    buffer+=value;
    const lines=buffer.split('\n');
    buffer=lines.pop();
    for (const line of lines) {
      const item=JSON.parse(line);
      if (item.reply) onReply(item.reply);
      if (item.plan) plan=item.plan;
    }
  }
}

function kittenSvg(expr = 'stand', gaze = null, face = 1) {
  const gx = gaze ? Math.max(-2.5, Math.min(2.5, gaze.x * (face < 0 ? -1 : 1) * 2.5)) : 0;
  const gy = gaze ? Math.max(-2, Math.min(2, gaze.y * 2)) : 0;
  let eyes = `
    <ellipse cx="${37 + gx}" cy="${47 + gy}" rx="4.2" ry="5.4" fill="#3a285a"/>
    <ellipse cx="${61 + gx}" cy="${47 + gy}" rx="4.2" ry="5.4" fill="#3a285a"/>
    <circle cx="${35.5 + gx}" cy="${45 + gy}" r="1.8" fill="#ffffff"/>
    <circle cx="${59.5 + gx}" cy="${45 + gy}" r="1.8" fill="#ffffff"/>`;
  if (expr === 'sleep' || expr === 'yawn') {
    eyes = `
      <path d="M32 48 Q37 52 42 48" stroke="#473366" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M56 48 Q61 52 66 48" stroke="#473366" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'sad') {
    eyes = `
      <ellipse cx="${37 + gx}" cy="${48 + gy}" rx="4" ry="4.6" fill="#3a285a"/>
      <ellipse cx="${61 + gx}" cy="${48 + gy}" rx="4" ry="4.6" fill="#3a285a"/>
      <circle cx="${35.5 + gx}" cy="${46.5 + gy}" r="1.6" fill="#ffffff"/>
      <circle cx="${59.5 + gx}" cy="${46.5 + gy}" r="1.6" fill="#ffffff"/>
      <path d="M32 42 L42 44 M66 42 L56 44" stroke="#5c3e66" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'happy') {
    eyes = `
      <path d="M32 48 Q37 42 42 48" stroke="#473366" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <path d="M56 48 Q61 42 66 48" stroke="#473366" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'wink') {
    eyes = `
      <ellipse cx="${37 + gx}" cy="${47 + gy}" rx="4.2" ry="5.4" fill="#3a285a"/>
      <circle cx="${35.5 + gx}" cy="${45 + gy}" r="1.8" fill="#ffffff"/>
      <path d="M56 47 Q61 42 66 47" stroke="#473366" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'love') {
    eyes = `
      <path d="M37 51 C33 48 31 44 34 42 C36 41 37 43 37 44 C37 43 38 41 40 42 C43 44 41 48 37 51Z" fill="#f472b6"/>
      <path d="M61 51 C57 48 55 44 58 42 C60 41 61 43 61 44 C61 43 62 41 64 42 C67 44 65 48 61 51Z" fill="#f472b6"/>`;
  } else if (expr === 'surprised') {
    eyes = `
      <circle cx="37" cy="47" r="5.6" fill="#3a285a"/>
      <circle cx="61" cy="47" r="5.6" fill="#3a285a"/>
      <circle cx="35.5" cy="44.8" r="2.1" fill="#ffffff"/>
      <circle cx="59.5" cy="44.8" r="2.1" fill="#ffffff"/>`;
  }
  const mouth = expr === 'surprised' || expr === 'yawn'
    ? '<ellipse cx="49" cy="56.5" rx="3" ry="3.6" fill="#865268"/>'
    : expr === 'sad'
      ? '<path d="M44 57 Q49 53.5 54 57" stroke="#5c3e66" stroke-width="2.1" fill="none" stroke-linecap="round"/>'
      : '<path d="M44 55 Q46.5 58.5 49 54.5 Q51.5 58.5 54 55" stroke="#5c3e66" stroke-width="2.1" fill="none" stroke-linecap="round"/>';
  return `<svg class="cabin-pet-svg" viewBox="0 0 96 96" aria-hidden="true">
    <!-- Tail -->
    <path d="M23 76 C10 74 8 56 17 53 C24 51 22 61 18 62 C16 63 17 69 27 68" fill="#c7b2f2" stroke="#533d72" stroke-width="2.4" stroke-linecap="round"/>
    <!-- Body -->
    <ellipse cx="48" cy="70" rx="23" ry="18" fill="#fffaf2" stroke="#533d72" stroke-width="2.4"/>
    <ellipse class="cabin-paw" cx="38" cy="83" rx="6.5" ry="4.5" fill="#fffaf2" stroke="#533d72" stroke-width="2.2"/>
    <ellipse class="cabin-paw" cx="58" cy="83" rx="6.5" ry="4.5" fill="#fffaf2" stroke="#533d72" stroke-width="2.2"/>
    <!-- Head & Ears -->
    <path d="M24 38 Q22 18 32 13 Q39 14 45 25 Q53 23 60 26 Q69 13 74 16 Q79 25 74 42 C80 61 65 70 49 69 C30 68 18 57 24 38Z" fill="#fffaf2" stroke="#533d72" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M24 38 Q23 19 32 14 Q39 15 44 26 Q51 24 56 27 C55 34 49 38 41 37 C32 36 29 46 23 44Z" fill="#d7c2fc"/>
    <path d="M28 32 Q28 21 33 19 Q36 20 39 27Z" fill="#ffb8ce"/>
    <path d="M65 29 Q70 21 73 22 Q74 27 71 35Z" fill="#ffb8ce"/>
    <!-- Cheeks & Face -->
    <ellipse cx="29" cy="54" rx="5.5" ry="3.2" fill="#ffb3c6" opacity="0.85"/>
    <ellipse cx="69" cy="54" rx="5.5" ry="3.2" fill="#ffb3c6" opacity="0.85"/>
    <g class="pet-eyes">${eyes}</g>
    <polygon points="47,51 51,51 49,53.5" fill="#a25c7a"/>
    ${mouth}
  </svg>`;
}

function whaleSvg(expr = 'stand', gaze = null, face = 1) {
  const gx = gaze ? Math.max(-2.5, Math.min(2.5, gaze.x * (face < 0 ? -1 : 1) * 2.5)) : 0;
  const gy = gaze ? Math.max(-2, Math.min(2, gaze.y * 2)) : 0;
  let eyes = `
    <ellipse cx="${36 + gx}" cy="${53 + gy}" rx="4.2" ry="5.2" fill="#2f2559"/>
    <ellipse cx="${61 + gx}" cy="${53 + gy}" rx="4.2" ry="5.2" fill="#2f2559"/>
    <circle cx="${34.5 + gx}" cy="${51 + gy}" r="1.8" fill="#ffffff"/>
    <circle cx="${59.5 + gx}" cy="${51 + gy}" r="1.8" fill="#ffffff"/>`;
  if (expr === 'sleep' || expr === 'yawn') {
    eyes = `
      <path d="M31 54 Q36 58 41 54" stroke="#3c2f6b" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M56 54 Q61 58 66 54" stroke="#3c2f6b" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'sad') {
    eyes = `
      <ellipse cx="${36 + gx}" cy="${54 + gy}" rx="4" ry="4.5" fill="#2f2559"/>
      <ellipse cx="${61 + gx}" cy="${54 + gy}" rx="4" ry="4.5" fill="#2f2559"/>
      <circle cx="${34.5 + gx}" cy="${52.5 + gy}" r="1.6" fill="#ffffff"/>
      <circle cx="${59.5 + gx}" cy="${52.5 + gy}" r="1.6" fill="#ffffff"/>
      <path d="M31 48 L41 50 M66 48 L56 50" stroke="#42376e" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'happy') {
    eyes = `
      <path d="M31 54 Q36 48 41 54" stroke="#3c2f6b" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <path d="M56 54 Q61 48 66 54" stroke="#3c2f6b" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'wink') {
    eyes = `
      <ellipse cx="${36 + gx}" cy="${53 + gy}" rx="4.2" ry="5.2" fill="#2f2559"/>
      <circle cx="${34.5 + gx}" cy="${51 + gy}" r="1.8" fill="#ffffff"/>
      <path d="M56 53 Q61 48 66 53" stroke="#3c2f6b" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
  } else if (expr === 'love') {
    eyes = `
      <path d="M36 57 C32 54 30 50 33 48 C35 47 36 49 36 50 C36 49 37 47 39 48 C42 50 40 54 36 57Z" fill="#fb7185"/>
      <path d="M61 57 C57 54 55 50 58 48 C60 47 61 49 61 50 C61 49 62 47 64 48 C67 50 65 54 61 57Z" fill="#fb7185"/>`;
  } else if (expr === 'surprised') {
    eyes = `
      <circle cx="36" cy="53" r="5.4" fill="#2f2559"/>
      <circle cx="61" cy="53" r="5.4" fill="#2f2559"/>
      <circle cx="34.5" cy="51" r="2" fill="#ffffff"/>
      <circle cx="59.5" cy="51" r="2" fill="#ffffff"/>`;
  }
  const mouth = expr === 'surprised' || expr === 'yawn'
    ? '<ellipse cx="48.5" cy="61.5" rx="3" ry="3.5" fill="#4f4685"/>'
    : expr === 'sad'
      ? '<path d="M43 63 Q48.5 59 54 63" stroke="#42376e" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
      : '<path d="M43 60 Q48.5 66 54 60" stroke="#42376e" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  return `<svg class="cabin-pet-svg" viewBox="0 0 96 96" aria-hidden="true">
    <!-- Water spout -->
    <path d="M47 28 C44 18 35 19 33 14 C31 8 41 7 45 14 Q48 20 48 28 M52 28 C55 17 65 11 68 17 C71 23 59 21 52 28Z" fill="#90dafa" stroke="#4e70b5" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="49" cy="9" r="3.4" fill="#c7f2ff" stroke="#4e70b5" stroke-width="1.8"/>
    <!-- Body & tail -->
    <path d="M16 58 C16 37 33 27 52 28 C69 29 76 46 82 47 Q87 47 88 42 C82 42 78 36 78 31 Q86 29 91 36 C93 38 92 47 85 52 C83 74 66 84 44 84 C25 84 16 76 16 58Z" fill="#89c9ff" stroke="#464b82" stroke-width="2.4" stroke-linejoin="round"/>
    <!-- Cream belly -->
    <path d="M20 67 C34 73 48 64 62 69 Q71 72 79 71 C67 84 31 87 20 67Z" fill="#f0fbff"/>
    <!-- Side flipper -->
    <path class="cabin-flipper" d="M68 63 Q79 72 70 78 Q59 81 55 70" fill="#89c9ff" stroke="#464b82" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Highlight -->
    <path d="M32 38 Q40 33 50 34" stroke="#e0f7ff" stroke-width="3.6" fill="none" stroke-linecap="round"/>
    <!-- Cheeks & Face -->
    <ellipse cx="29" cy="61" rx="5.5" ry="3.2" fill="#ffa8c5" opacity="0.85"/>
    <ellipse cx="68" cy="61" rx="5.5" ry="3.2" fill="#ffa8c5" opacity="0.85"/>
    <g class="pet-eyes">${eyes}</g>
    ${mouth}
  </svg>`;
}

let duoMode = true;
let customArt = {};
let activeArtSlot = null;
let draggingRole = null;
let dragState = null;
let pendingSave = Promise.resolve();
let leaving = false;
let loaded = false;
let closingPage = false, finalSave, standalone;
let superseded = false;
let returnToDesktop, visitPoll;

const pets = {
  host: createPetRecord('host', '猫猫', 'kitten', 0.36),
  guest: createPetRecord('guest', '小鲸鱼', 'whale', 0.60),
};

function createPetRecord(role, name, figure, fracX) {
  const el = document.createElement('div');
  el.className = 'cabin-pet';
  el.dataset.role = role;
  el.dataset.face = role === 'guest' ? '-1' : '1';
  el.dataset.pose = 'stand';

  const shadow = document.createElement('div');
  shadow.className = 'cabin-pet-shadow';
  const body = document.createElement('div');
  body.className = 'cabin-pet-body';
  const fallback = document.createElement('div');
  fallback.className = 'cabin-pet-fallback';
  body.append(fallback);
  const tag = document.createElement('span');
  tag.className = 'cabin-pet-tag';
  tag.textContent = name;

  el.append(shadow, body, tag);
  petsRoot.append(el);

  return {
    role,
    name,
    figure,
    x: Math.round(window.innerWidth * fracX),
    y: window.innerHeight - FLOOR_HEIGHT,
    face: role === 'guest' ? -1 : 1,
    pose: 'stand',
    expr: 'stand',
    gaze: null,
    airborne: false,
    gait: null,
    pace: 1,
    walkRaf: null,
    walkCancel: null,
    exprTimer: null,
    bubbleEl: null,
    bubbleTimer: null,
    el,
    body,
    fallback,
    tag,
  };
}

function renderPetArtwork(pet) {
  const effectiveExpr = pet.pose === 'sleep' ? 'sleep' : pet.expr;
  if (pet.renderer) pet.renderer.update(pet.pose, effectiveExpr, pet.gait, pet.pace);
  if (pet.renderer || pet.fallback.hidden) return;
  // Replacing the SVG on every glance also restarts the feet and fins.
  const key = pet.figure + ':' + effectiveExpr;
  if (pet.drawn !== key) {
    pet.drawn = key;
    pet.fallback.innerHTML = pet.figure === 'whale'
      ? whaleSvg(effectiveExpr) : kittenSvg(effectiveExpr);
  }
  const dx = Math.max(-1, Math.min(1, pet.gaze?.x || 0)) * pet.face;
  const dy = Math.max(-1, Math.min(1, pet.gaze?.y || 0));
  pet.fallback.querySelector('.pet-eyes')?.setAttribute('transform',`translate(${2.5*dx} ${2*dy})`);
}

function updateArrival() {
  const roles = getActiveRoles();
  const linked = roles.filter(role => pets[role].el.dataset.art === 'linked');
  const loading = roles.some(role => pets[role].el.dataset.art === 'loading');
  const label = source === 'duo-stage' ? '猫和肥鱼' : '原生桌宠';
  arrival.hidden = !source || source === 'cabin';
  arrival.textContent = loading ? '正在穿门…' : linked.length === roles.length ? `来自${label}`
    : linked.length ? `${label} + 木屋伙伴` : '使用木屋形象';
  arrival.title = roles.map(role => pets[role].name).join(' · ') + (councilMode==='live'
    ? '。进门和建家时可使用各自的聊天模型与会话上下文，可能计费。':'。当前不调用聊天模型。');
  if (stageRoom && loaded && !loading && !stageReady && !leaving) {
    stageReady = true;
    notifyStage('ready');
  }
}

function receivePet(pet, visitor) {
  pet.renderer?.dispose();
  pet.renderer = null;
  pet.fallback.hidden = false;
  pet.name = visitor.name;
  pet.tag.textContent = pet.name;
  pet.figure = visitor.figure === 'whale' || visitor.figure === 'duo-tide' ? 'whale' : 'kitten';
  pet.el.dataset.art = visitor.art ? 'loading' : 'fallback';
  if (!visitor.art) return;
  pet.renderer = mountCabinFigure(pet.body, visitor.art, status => {
    pet.el.dataset.art = status;
    pet.fallback.hidden = status === 'linked';
    if (!pet.fallback.hidden) {
      pet.renderer = null;
      renderPetArtwork(pet);
    }
    updateArrival();
  });
  pet.renderer.update(pet.pose, pet.expr, pet.gait, pet.pace);
}

function syncPetElement(pet) {
  pet.el.style.left = `${pet.x}px`;
  pet.el.style.top = `${pet.y}px`;
  pet.el.dataset.face = String(pet.face);
  pet.el.dataset.pose = pet.pose;
  pet.el.classList.toggle('airborne', pet.airborne);
  cabin.trackPet();
  syncBubble(pet);
}
function syncBubble(pet) {
  if (pet.bubbleEl) {
    const x=pet.x-cabin.pan();
    pet.bubbleEl.hidden=x<0 || x>window.innerWidth;
    pet.bubbleEl.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, x))}px`;
    const other = pets.host;
    const lift = pet.role === 'guest' && other.bubbleEl && Math.abs(pet.x - other.x) < 225 &&
      Math.abs(pet.y - other.y) < 100 ? 62 : 0;
    pet.bubbleEl.style.top = `${Math.max(100, pet.y - (pet.pose === 'sleep' ? 54 : PET_H) * petScale - 8 - lift - pet.bubbleLift)}px`;
  }
}

function setBedPose(role, target) {
  const pet = pets[role];
  if (!target) {
    pet.el.style.removeProperty('--cabin-bed-pose');
    pet.el.style.removeProperty('clip-path');
    setPetPose(role, 'stand');
    return;
  }
  const { side, size, shared, center, mattress } = target;
  const whale = !pet.renderer && pet.figure === 'whale';
  const width = size * (shared ? 1.18 : 1.48);
  const shift = center + side * size * (shared ? .48 : .33) - pet.x;
  const height = mattress - pet.y + 46 - size * (pet.renderer || whale ? .30 : .24);
  const angle = side * (pet.renderer ? 58 : whale ? 19 : 53);
  if (pet.renderer) {
    const inverse = new DOMMatrix().translate(pet.x + shift, pet.y - 46 + height).rotate(angle).scale(width / 92).inverse();
    const clip = [[-1,-1.12],[1,-1.12],[1,.22],[-1,.22]].map(([across, down]) => {
      const local = inverse.transformPoint({ x: center + across * size, y: mattress + down * size });
      return `${46 + local.x}px ${46 + local.y}px`;
    });
    pet.el.style.clipPath = `polygon(${clip.join(',')})`;
  }
  pet.el.style.setProperty('--cabin-bed-pose',
    `translate(${shift}px,${height}px) rotate(${angle}deg) scale(${width / 92})`);
}

function getActiveRoles() {
  return duoMode ? ['host', 'guest'] : ['host'];
}

function syncDuoVisibility() {
  pets.guest.el.hidden = !duoMode;
  pets.guest.renderer?.pause(!duoMode);
  updateArrival();
  if (!duoMode) {
    stopWalk('guest');
    clearBubble('guest');
  }
  btnDuo.textContent = duoMode ? '🐾 双宠' : '🐱 单宠';
}

function clearBubble(role) {
  const pet = pets[role];
  if (!pet) return;
  if (pet.bubbleTimer) clearTimeout(pet.bubbleTimer);
  pet.bubbleTimer = null;
  pet.bubbleEl?.remove();
  pet.bubbleEl = null;
}

function showBubble(role, text, ms = 2500, lift = 0) {
  const pet = pets[role];
  if (!pet || !getActiveRoles().includes(role) || !text) return;
  clearBubble(role);
  const node = document.createElement('div');
  node.className = 'stage-bubble';
  node.textContent = text;
  document.body.append(node);
  pet.bubbleEl = node;
  pet.bubbleLift = lift;
  syncPetElement(pet);
  if (role === 'host' && pets.guest.bubbleEl) syncPetElement(pets.guest);
  pet.bubbleTimer = setTimeout(() => clearBubble(role), Math.max(1200, ms));
}

function stopWalk(role) {
  const pet = pets[role];
  if (!pet) return;
  if (pet.walkRaf) cabinClock.cancel(pet.walkRaf);
  pet.walkRaf = null;
  pet.el.classList.remove('walking', 'running');
  if (pet.walkCancel) {
    const cancel = pet.walkCancel;
    pet.walkCancel = null;
    cancel();
  }
}

// A rescuer can hurry to a ledge or climb in place while the camera moves.
// Use the same gait driver as normal travel, including the linked avatar rig.
function setGait(role, gait, pace = 1) {
  const pet=pets[role];
  if (pet.gait===gait && pet.pace===pace) return;
  pet.gait=gait;
  pet.pace=pace;
  pet.el.classList.toggle('walking',gait==='walk');
  pet.el.classList.toggle('running',gait==='run');
  renderPetArtwork(pet);
}

function walkRole(role, destX, { run = false, yPx, timeoutMs = 4000 } = {}) {
  const pet = pets[role];
  if (!pet || !getActiveRoles().includes(role)) return Promise.resolve('cancelled');
  stopWalk(role);
  const startX = pet.x;
  const startY = pet.y;
  const targetX = Math.max(40 * petScale, Math.min(walkWidth() - 40 * petScale, destX));
  const targetY = Number.isFinite(yPx) ? yPx : startY;
  const dist = Math.abs(targetX - startX);
  if (dist < 2) {
    pet.x = targetX;
    pet.y = targetY;
    syncPetElement(pet);
    return Promise.resolve('arrived');
  }
  pet.face = targetX >= startX ? 1 : -1;
  if (pet.pose !== 'stand') {
    pet.pose = 'stand';
    pet.expr = 'stand';
  }
  const trip = groundTrip(dist, run, petScale, timeoutMs, pet.renderer?.articulated);
  setGait(role,trip.gait,trip.rate);
  let previous = performance.now();
  let elapsed = 0;

  return new Promise((resolve) => {
    let done = false;
    const finish = (outcome) => {
      if (done) return;
      done = true;
      pet.walkRaf = null;
      pet.walkCancel = null;
      setGait(role,null);
      resolve(outcome);
    };
    pet.walkCancel = () => finish('cancelled');
    const step = (now) => {
      if (done || draggingRole === role) return finish('cancelled');
      elapsed += cabinClock.delta(now - previous);
      previous = now;
      const progress = trip.position(Math.min(1, elapsed / trip.duration));
      pet.x = startX + (targetX - startX) * progress;
      pet.y = startY + (targetY - startY) * progress;
      syncPetElement(pet);
      if (progress < 1) pet.walkRaf = cabinClock.request(step);
      else finish('arrived');
    };
    pet.walkRaf = cabinClock.request(step);
  });
}

async function walkThroughDoor(portal) {
  if (!portal || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const roles = getActiveRoles().sort((a,b) => Math.abs(pets[a].x - portal.x) - Math.abs(pets[b].x - portal.x));
  const gate = document.querySelector('.cabin-return-portal');
  showBubble(roles[0], document.documentElement.dataset.localGame ? '下次见，记得来玩呀！' :
    roles.length > 1 ? '走啦，穿门回桌面咯！' : '穿门回桌面啦！', 1800);
  const walks = roles.map(async role => {
    const pet = pets[role];
    const direction = Math.sign(pet.x - portal.x);
    const x = portal.x + direction * Math.min(portal.width * .25, Math.abs(pet.x - portal.x));
    const duration = Math.max(180, Math.abs(pet.x - x) * 2000 / Math.max(1, innerWidth));
    setBedPose(role, null);
    await walkRole(role, x, { yPx:portal.y + portal.height / 2, timeoutMs:duration });
    clearBubble(role);
    sfx.cue('portal');
    gate?.animate([{filter:'brightness(1.8)'},{filter:'brightness(1)'}], {duration:280});
    await pet.el.animate([{opacity:1}, {opacity:0, transform:'translate(-50%, -100%) scale(.32)'}],
      {duration:195, easing:'ease-in', fill:'forwards'}).finished;
  });
  // A throttled or hidden iframe must not block the real leave receipt.
  let timer;
  try { await Promise.race([Promise.all(walks), new Promise(resolve => { timer = setTimeout(resolve, 2500); })]); }
  finally { clearTimeout(timer); for (const role of roles) stopWalk(role); }
}

function setPetPose(role, pose) {
  const pet = pets[role];
  if (!pet) return;
  if (pose === 'cabinSleep') pose = 'sleep';
  if (['stand', 'sit', 'sleep'].includes(pose)) {
    pet.pose = pose;
    pet.expr = pose === 'sleep' ? 'sleep' : 'stand';
    if (pet.exprTimer) { clearTimeout(pet.exprTimer); pet.exprTimer = null; }
  } else {
    pet.expr = pose || 'stand';
    if (pet.exprTimer) clearTimeout(pet.exprTimer);
    pet.exprTimer = setTimeout(() => {
      pet.expr = 'stand';
      renderPetArtwork(pet);
    }, 1800);
  }
  renderPetArtwork(pet);
  syncPetElement(pet);
}

function petAt(x, y) {
  const order = getActiveRoles().slice().reverse();
  for (const role of order) {
    const p = pets[role];
    const rect = p.el.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return role;
    }
  }
  return null;
}

const cabin = createCabinWorld({
  stageRoot,
  adventure:true,
  viewport:()=>({width:roomWidth,height:roomHeight}),
  setGait,
  camera(offset) {
    petsRoot.style.translate=offset?-offset+'px 0':'';
    for (const role of getActiveRoles()) syncBubble(pets[role]);
  },
  soundToggle:()=>btnSound.click(),soundOn:()=>sfx.isOn(),
  speaking:r=>!!pets[r].bubbleEl,
  floorOffset: () => FLOOR_HEIGHT,
  getMotionMode: () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'low' : 'high'),
  getRoles: getActiveRoles,
  getName: role => pets[role]?.name,
  consult, councilMode:()=>councilMode,arrival:()=>arrivalVisit,arcadeInvite:()=>arcadeInvite,
  getPetFacing: role => pets[role]?.face,
  nod(role) {
    const p=pets[role];
    p.nod?.cancel();
    p.nod=p.body.animate([
      {rotate:'0deg',scale:'1 1'},
      {rotate:(p.face*7)+'deg',scale:'1.05 .90'},
      {rotate:'0deg',scale:'1 1'},
    ],{duration:450,easing:'ease-in-out'});
  },
  stopNod(role) { pets[role].nod?.cancel(); },
  setPetScale(value) {
    petScale = value;
    for (const role of getActiveRoles()) syncPetElement(pets[role]);
  },
  clearBubble,
  getBodies() {
    const out = {};
    for (const role of getActiveRoles()) {
      const p = pets[role];
      out[role] = {
        layout: {
          x: p.x,
          box: { x: p.x - PET_W * petScale / 2, y: p.y - PET_H * petScale, w: PET_W * petScale, h: PET_H * petScale },
          duoHand: { x: p.x + p.face * 22 * petScale, y: p.y - 44 * petScale },
        },
      };
    }
    return out;
  },
  placeRole(role, x, face, y, opts) {
    const p = pets[role];
    if (!p) return;
    p.x = Math.max(36 * petScale, Math.min(walkWidth() - 36 * petScale, x));
    if (Number.isFinite(y)) p.y = y;
    if (face === 1 || face === -1) p.face = face;
    if (typeof opts?.airborne === 'boolean') p.airborne = opts.airborne;
    syncPetElement(p);
  },
  setFace: setPetPose,
  setPetPose,
  setBedPose,
  getPetGroundY: role => pets[role]?.y,
  getPetMode: (role) => pets[role]?.pose || 'stand',
  setPetAirborne(role, airborne) {
    const p = pets[role];
    if (!p) return;
    p.airborne = Boolean(airborne);
    syncPetElement(p);
  },
  setPetGaze(role, aim) {
    const p = pets[role];
    if (!p) return;
    if (!aim) {
      if (!p.gaze) return;
      p.gaze = null;
      if (p.pose !== 'sleep') renderPetArtwork(p);
      return;
    }
    if (p.pose === 'sleep') return;
    if (p.gaze && Math.abs(p.gaze.x - aim.x) < 0.04 && Math.abs(p.gaze.y - aim.y) < 0.04) return;
    p.gaze = aim;
    renderPetArtwork(p);
  },
  walkRole,
  stopWalkRole: stopWalk,
  petAt,
  isDragging: (role) => draggingRole === role,
  isBusy: () => btnDuo.disabled || !artDrawer.hidden || !leaveOverlay.hidden,
  showBubble,
  getLocalLinesFrequency: () => 'normal',
  canShowLocalBubble: () => true,
  playSound(name, x, opts) {
    if (Number.isFinite(x) && window.innerWidth > 0) {
      sfx.setPan(Math.max(-1,Math.min(1,((x-cabin.pan()) / window.innerWidth) * 2 - 1)));
    }
    if (name === 'noteBlock') sfx.cue('noteBlock', opts || {});
    else sfx.cue(name);
  },
  stopSound: () => sfx.stopStage('props'),
  playRecord,
  async loadState(signal) {
    loaded = false;
    try {
      const data = await apiJson('/api/cabin-state', { signal });
      if (!signal.aborted) {
        loaded = true;
        if (stageRoom) requestAnimationFrame(updateArrival);
      }
      return data.state;
    } catch (err) {
      if (!signal.aborted) notifyStage('error');
      throw err;
    }
  },
  saveState(data) {
    if (superseded) return Promise.resolve();
    const body = JSON.stringify({ op: 'saveLayout', ...data });
    if (closingPage) {
      // Use one keepalive request so an exit cannot overtake the final debounced save.
      if (loaded && new Blob([body]).size < 60000) finalSave = body;
      return Promise.resolve();
    }
    const originVisit = visit;
    pendingSave = pendingSave.catch(() => {}).then(() => originVisit === visit && apiJson('/api/cabin-state', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: new Blob([body]).size < 60000,
    }));
    return pendingSave;
  },
  async editBlueprint(command) {
    return apiJson('/api/cabin-state', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(command),
    });
  },
  onExitRequest: leaveRoom,
});

async function leaveRoom() {
  if (leaving) return;
  leaving = true;
  visitPoll?.abort();
  notifyStage('leaving');
  artDrawer.hidden = true;
  const portal = cabin.prepareExit();
  const walk = stageRoom && walkThroughDoor(portal).catch(() => {});
  const saved = loaded && await pendingSave.then(() => true, () => false);
  if (walk) await walk;
  leaveOverlay.querySelector('p').textContent = saved
    ? '搭建布局与蓝图已保存。可以关闭本页面回到桌面，也可以再次进屋。'
    : '这次未能确认保存，重新进入会读取上一次成功保存的布局。';
  try {
    await apiJson('/api/cabin/leave', { method: 'POST' });
    notifyStage('returned');
  } catch {
    notifyStage('error');
    if (returnToDesktop) return finishRoom('未能确认离开，请在面板叫回桌宠。');
    leaveOverlay.querySelector('p').textContent += ' 舞台未收到离开通知，可在暮色传送门手动召回。';
  }
  if (returnToDesktop) return finishRoom(saved ? '' : '未能确认保存，请检查本机存档。');
  for (const role of getActiveRoles()) clearBubble(role);
  for (const pet of Object.values(pets)) pet.renderer?.dispose();
  if (!stageRoom && saved && new URLSearchParams(location.search).get('from') === 'desktop') {
    location.replace('/desktop');
    return;
  }
  if (!stageRoom && !cabinClock.fullscreen) leaveOverlay.hidden = false;
}

// Pet pointer drag-and-drop onto cabin blocks (bed, cushion, slime, shelves)
petsRoot.addEventListener('pointerdown', (e) => {
  if (leaving || dragState || e.button !== 0 || !e.isPrimary) return;
  const node = e.target.closest?.('.cabin-pet');
  if (!node) return;
  const role = node.dataset.role;
  const pet = pets[role];
  if (!pet || !cabin.isOpen() || !cabin.petPriority(e.clientX, e.clientY)) return;
  e.preventDefault();
  e.stopPropagation();
  unlockAudio();
  cabin.onPetPressed(role);
  draggingRole = role;
  dragState = {
    role,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    offsetX: pet.x - e.clientX,
    offsetY: pet.y - e.clientY,
    moved: false,
  };
  pet.el.setPointerCapture?.(e.pointerId);
});

window.addEventListener('pointermove', (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  const pet = pets[dragState.role];
  if (!pet) return;
  if (!dragState.moved) {
    if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) <= 6) return;
    dragState.moved = true;
    setPetPose(dragState.role, 'stand');
    pet.el.classList.add('dragging');
    sfx.play('grab', 'touch');
  }
  const left=cabin.pan();
  pet.x = Math.max(left+36 * petScale, Math.min(left+window.innerWidth-36 * petScale, e.clientX + dragState.offsetX));
  pet.y = Math.max(96 * petScale, Math.min(window.innerHeight - cabin.floor(), e.clientY + dragState.offsetY));
  pet.airborne = true;
  syncPetElement(pet);
  cabin.onPetDragMove(dragState.role, pet.x, pet.y);
});

function finishPetDrag(e) {
  if (!dragState || (e.pointerId != null && e.pointerId !== dragState.pointerId)) return;
  const { role, moved } = dragState;
  const pet = pets[role];
  dragState = null;
  draggingRole = null;
  if (!pet) return;
  pet.el.classList.remove('dragging');
  pet.airborne = false;
  syncPetElement(pet);
  if (!moved) {
    cabin.onPetDragEnd();
    setPetPose(role, 'love');
    sfx.play('happy', 'face');
    const lines = pet.renderer ? ['嘿嘿，再摸一下～', '一起搭个有天窗的小屋吧！', '今天也想和你待在一起。'] : PAT_LINES[role];
    showBubble(role, lines[Math.floor(Math.random() * lines.length)], 2200);
    return;
  }
  cabin.onPetDropped(role, pet.x, pet.y);
}
window.addEventListener('pointerup', finishPetDrag);
window.addEventListener('pointercancel', finishPetDrag);
window.addEventListener('blur', finishPetDrag);

// Context menu forwarding for right-click block mining
window.addEventListener('contextmenu', (e) => {
  cabin.contextMenu(e);
});

function resizeRoom() {
  // A minimized window can report an empty viewport. Keep the walking grid
  // until the window has its actual dimensions again.
  if (cabinClock.fullscreen && (cabinClock.background || !innerWidth || !innerHeight)) return;
  roomWidth = window.innerWidth;
  roomHeight = window.innerHeight;
  if (cabin.isOpen() && !leaving) cabin.onResize();
}
window.addEventListener('resize', resizeRoom);
if (cabinClock.fullscreen) cabinClock.watch(background => {
  sfx.setShown(!background);
  syncRecord();
  if (!background && (roomWidth !== innerWidth || roomHeight !== innerHeight)) resizeRoom();
});

// Standalone toolbar controls
if (cabinClock.fullscreen) {
  const minimize = document.getElementById('btn-cabin-minimize');
  minimize.hidden = false;
  minimize.addEventListener('click', async () => {
    if (leaving || visit === undefined || minimize.disabled) return;
    minimize.disabled = true;
    try {
      const result = await apiJson('/api/cabin/minimize', {method:'POST'});
      if (!result.minimized) throw Error('无法最小化');
    } catch {
      const original = minimize.querySelector('span');
      const label = original.textContent;
      original.textContent = '请按 Alt+Tab';
      setTimeout(() => { original.textContent = label; }, 2600);
    } finally { minimize.disabled = false; }
  });
}
document.getElementById('btn-company').addEventListener('click', () => {
  if (dragState || leaving) return;
  artDrawer.hidden = true;
  cabin.companions();
});
btnDuo.addEventListener('click', async () => {
  if (dragState || leaving || btnDuo.disabled) return;
  const next = !duoMode, current = visit;
  if (standalone) {
    btnDuo.disabled = true;
    if (!next) pets.guest.el.hidden = true;
    try {
      await apiJson('/api/desktop', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: next ? 'duo' : 'solo' }),
      });
    } catch (err) {
      if (leaving || current !== visit) return;
      syncDuoVisibility();
      showBubble('host', err.message, 2800);
      return;
    } finally { btnDuo.disabled = false; }
    if (leaving || current !== visit) return;
  }
  cabin.cancelCompany();
  if (duoMode) cabin.onPetPressed('guest');
  duoMode = next;
  syncDuoVisibility();
  cabin.partyChanged();
  if (duoMode) {
    pets.guest.x = Math.min(window.innerWidth - 130, Math.max(80, pets.host.x + 110));
    pets.guest.y = window.innerHeight - cabin.floor();
    setPetPose('guest', 'stand');
    cabin.placePetsSafely(['guest']);
    showBubble('guest', `${pets.guest.name}来帮你搭房子啦！`, 2200);
  }
});

function syncSoundButton() {
  btnSound.textContent = sfx.isOn() ? '🔊' : '🔇';
  btnSound.title = sfx.isOn() ? '点击静音木屋音效' : '点击开启木屋音效';
}
btnSound.addEventListener('click', () => {
  unlockAudio();
  sfx.set(!sfx.isOn());
  syncRecord();
  syncSoundButton();
  if (sfx.isOn()) sfx.cue('itemPop');
});

// Custom-art drawer
function renderArtDrawer() {
  artGrid.replaceChildren();
  for (const slot of CUSTOM_ART_SLOTS) {
    const card = document.createElement('div');
    card.className = 'cabin-art-slot';

    const head = document.createElement('div');
    head.className = 'cabin-art-head';
    const label = document.createElement('span');
    label.textContent = CUSTOM_ART_LABELS[slot] || slot;
    head.append(label);

    const thumb = document.createElement('div');
    thumb.className = 'cabin-art-thumb';
    const url = customArtUrl(customArt, slot);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = CUSTOM_ART_LABELS[slot] || slot;
      thumb.append(img);
    } else {
      thumb.textContent = '默认像素';
    }

    const actions = document.createElement('div');
    actions.className = 'cabin-art-actions';
    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.textContent = url ? '更换' : '上传';
    uploadBtn.addEventListener('click', () => {
      activeArtSlot = slot;
      artInput.value = '';
      artInput.click();
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = '还原';
    resetBtn.disabled = !url;
    resetBtn.addEventListener('click', async () => {
      artStatus.textContent = '正在还原默认贴图…';
      try {
        const res = await apiJson(`/api/custom-art/${encodeURIComponent(slot)}`, { method: 'DELETE' });
        customArt = res.customArt || {};
        cabin.setCustomArt(customArt);
        renderArtDrawer();
        artStatus.textContent = `已还原「${CUSTOM_ART_LABELS[slot] || slot}」默认贴图。`;
      } catch (err) {
        artStatus.textContent = err.message || '还原失败。';
      }
    });

    actions.append(uploadBtn, resetBtn);
    card.append(head, thumb, actions);
    artGrid.append(card);
  }
}

artInput.addEventListener('change', async () => {
  const file = artInput.files?.[0];
  const slot = activeArtSlot;
  artInput.value = '';
  if (!file || !slot) return;
  artStatus.textContent = `正在上传「${CUSTOM_ART_LABELS[slot] || slot}」…`;
  try {
    const buf = await file.arrayBuffer();
    const res = await apiJson(`/api/custom-art/${encodeURIComponent(slot)}`, {
      method: 'POST',
      headers: { 'content-type': file.type || 'application/octet-stream' },
      body: buf,
    });
    customArt = res.customArt || {};
    cabin.setCustomArt(customArt);
    renderArtDrawer();
    artStatus.textContent = `已更新「${CUSTOM_ART_LABELS[slot] || slot}」贴图。`;
  } catch (err) {
    artStatus.textContent = err.message || '上传失败，请检查图片格式和大小。';
  }
});

btnArt.addEventListener('click', () => {
  artDrawer.hidden = !artDrawer.hidden;
  if (!artDrawer.hidden) {
    cabin.cancelCompany();
    renderArtDrawer();
  }
});

btnArtClose.addEventListener('click', () => {
  artDrawer.hidden = true;
});

btnReenter.addEventListener('click', () => {
  location.reload();
});

btnClosePage.addEventListener('click', () => {
  window.close();
});

window.addEventListener('pagehide', event => {
  visitPoll?.abort();
  if (!leaveOverlay.hidden || leaving || !token || visit === undefined) return;
  closingPage = true;
  cabin.prepareExit();
  try {
    void fetch('/api/cabin/leave', {
      method: 'POST',
      headers: authHeaders({ 'content-type': 'application/json' }),
      body: finalSave,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore unload notification error.
  }
});

window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

async function bootstrap() {
  syncSoundButton();
  if (document.documentElement.dataset.localGame) document.title='风铃平原 · 地狱门与木屋';
  if (cabinClock.fullscreen) {
    if (!document.documentElement.dataset.localGame) document.title = '全屏木屋 · 地狱门';
    const id = Number(document.documentElement.dataset.cabinVisit);
    if (window.parent === window && Number.isSafeInteger(id) && id > 0) return enterRoom(id);
    return;
  }
  if (stageRoom && window.parent === window) return;
  if (desktopView) {
    const { mountDesktop } = await import('./cabin-desktop.js');
    return mountDesktop({
      apiJson, pets, getActiveRoles, walkRole, stopWalk, setPetPose, receivePet, showBubble,
      clearBubble, syncPetElement, setDuo(value) { duoMode = value; syncDuoVisibility(); },
      play: cue => sfx.cue(cue), enterRoom,
    });
  }
  return enterRoom();
}

function finishRoom(message) {
  const resume = returnToDesktop;
  returnToDesktop = null;
  visitPoll?.abort();
  superseded = true;
  cabin.destroy();
  visit = source = undefined;
  pendingSave = Promise.resolve();
  loaded = false;
  dragState = draggingRole = null;
  petScale = 1;
  for (const [role, pet] of Object.entries(pets)) {
    clearBubble(role);
    stopWalk(role);
    pet.el.classList.remove('dragging');
    pet.airborne = false;
    pet.nod?.cancel();
    pet.renderer?.dispose();
    pet.renderer = null;
    setBedPose(role,null);
  }
  return resume(message);
}

// Share the existing visit heartbeat with commands. Never overlap requests:
// a slow old page cannot claim work or acknowledge a newer renderer's action.
function watchRoom(attached, page) {
  visitPoll?.abort();
  const controller = visitPoll = new AbortController();
  const {signal} = controller;
  let timer, claim, ack, seq = 0;
  signal.addEventListener('abort', () => clearTimeout(timer), {once:true});
  const live = () => !signal.aborted && !leaving && visit === attached;
  function replaced() {
    controller.abort();
    leaving = superseded = true;
    artDrawer.hidden = true;
    cabin.prepareExit();
    if (returnToDesktop) return finishRoom();
    for (const pet of Object.values(pets)) pet.renderer?.dispose();
    leaveOverlay.querySelector('p').textContent = '这次串门结束了，小伙伴已离开木屋。';
    leaveOverlay.hidden = false;
  }
  async function poll() {
    if (!live()) return;
    let next = 400;
    let status = null;
    try { if (loaded) status = cabin.chatStatus(); }
    catch { /* A renderer in transition must still receive a recall. */ }
    const sent=ack;
    try {
      const response = await fetch('/api/cabin/commands', {
        method:'POST', headers:authHeaders({'content-type':'application/json','x-cabin-page':page}),
        body:JSON.stringify({seq:++seq,status,claim,ack}),
        signal:AbortSignal.any([signal,AbortSignal.timeout(900)]),
      });
      if (!live()) return;
      if (response.status === 401 || response.status === 409) return replaced();
      if (!response.ok) return;
      const state = await response.json();
      if (!live()) return;
      if (state.visit !== attached) return replaced();
      if (cabinClock.fullscreen && state.closing) return leaveRoom();
      const job = state.command;
      if (sent===ack) ack=undefined;
      if (job && job.id === claim && Date.now() < job.expires) {
        // Keep polling for a recall while both visitors walk to the door.
        const receipt=result=>{
          if (live() && Date.now()<job.expires) ack={id:job.id,ok:result?.ok===true,code:result?.code ?? 'unavailable'};
        };
        try {
          const result=cabin.chatAction(job.cmd);
          if (result?.then) void result.then(receipt,()=>receipt(null));
          else receipt(result);
        } catch { receipt(null); }
      }
      claim = state.offer;
      if (claim || ack) next = 0;
    } catch { /* Keep an unsent receipt for the next heartbeat. */ }
    finally { if (live()) timer = setTimeout(poll,next); }
  }
  void poll();
}

async function enterRoom(initialVisit, resume) {
  visitPoll?.abort();
  visit = initialVisit;
  returnToDesktop = resume;
  leaving = superseded = false;
  try {
    // Bind the first attachment to the visit that served the frame. An unattached
    // document must never close somebody else's room during pagehide.
    const entry = await apiJson('/api/cabin/enter', {
      method: 'POST', headers: stageRoom ? { 'x-cabin-visit': String(stageRoom.visit) } : {},
    });
    visit = entry.visit;
    arrivalVisit=entry.arrival===true;
    arcadeInvite=arrivalVisit && entry.arcadeInvite===true;
    const meta = await apiJson('/api/cabin-meta');
    if (meta.visit !== entry.visit || !meta.active) throw Error('这次串门已结束，请重新进屋。');
    if (stageRoom && meta.source !== 'duo-stage') throw Error('舞台来访已变化。');
    source = meta.source;
    councilMode=meta.council || 'off';
    standalone = meta.mode === 'standalone';
    for (const role of ['host', 'guest']) receivePet(pets[role], meta.pets[role]);
    if (typeof meta.defaultDuo === 'boolean') duoMode = meta.defaultDuo;
    if (meta.customArt && typeof meta.customArt === 'object') customArt = meta.customArt;
    renderPetArtwork(pets.host);
    renderPetArtwork(pets.guest);
    syncPetElement(pets.host);
    syncPetElement(pets.guest);
    syncDuoVisibility();
    if (stageRoom || (cabinClock.fullscreen && source === 'duo-stage')) btnDuo.hidden = true;
    cabin.enter({ customArt });
    watchRoom(visit,entry.page);
  } catch (error) {
    leaving = true;
    notifyStage('error');
    if (returnToDesktop) {
      await apiJson('/api/cabin/leave', { method:'POST' }).catch(() => {});
      return finishRoom(error.message);
    }
    leaveOverlay.querySelector('h2').textContent = '暂时进不了木屋';
    leaveOverlay.querySelector('p').textContent = error.message;
    leaveOverlay.hidden = false;
    return;
  }
}

void bootstrap();
