import { createPortalSvgMarkup, isTouchingPortal, patchPortal } from './portal-layout.js';
import { customArtUrl } from './custom-art.js';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = id => document.getElementById(id);

export async function mountDesktop({
  apiJson, pets, getActiveRoles, walkRole, stopWalk, setPetPose, receivePet, showBubble,
  clearBubble, syncPetElement, setDuo, play, enterRoom,
}) {
  const host = window.petHost;
  const id = new URLSearchParams(location.search).get('window');
  const native = !!host && !!id;
  const canSwitch = native && typeof host.grabFocus==='function' && typeof host.releaseFocus==='function';
  const view = byId('porch'), door = byId('porch-door'), enter = byId('door-enter');
  const stow = byId('door-stow'), recall = byId('door-recall'), message = byId('porch-message');
  const preview = byId('porch-preview'), toggle = byId('porch-duo'), group = byId('cabin-pets');
  const command = action => apiJson('/api/desktop', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, id,
      ...(action === 'ready' && { guest:data.pets?.guest?.art?.base ? new URL(data.pets.guest.art.base).origin : null }),
    }),
  });
  const key = 'nether-cabin.desktop.v1';
  let x = .16, floor = 55, drag, busy = false, hideTimer, data, state, mounted = false;
  let idleAt = performance.now() + 8500, choosing = false;
  const doorX = () => clamp(innerWidth * x, 64, innerWidth - 64);
  const owners = () => state?.stowOwner === 'nether';
  let inside = false;
  const available = () => !inside && owners() && !state?.active && !state?.stowed;
  const rest = () => { idleAt = performance.now() + 10000; };
  document.documentElement.classList.toggle('simulated', !native);
  document.title = '地狱门 · 桌面';
  try { x = patchPortal({ x: Number(localStorage.getItem(key)) || x }).x; } catch {}
  function feedback(text, permanent = false) {
    clearTimeout(hideTimer);
    message.hidden = false;
    message.textContent = text;
    if (!permanent) hideTimer = setTimeout(() => { message.hidden = true; }, 3000);
  }

  function resize() {
    if (inside) return;
    view.style.setProperty('--floor', floor + 'px');
    door.style.left = doorX() + 'px';
    for (const role of getActiveRoles()) {
      const p = pets[role];
      if (drag?.role !== role) {
        stopWalk(role);
        p.x = clamp(p.x, 54, innerWidth - 54);
        p.y = innerHeight - floor;
        syncPetElement(p);
      }
    }
  }

  function setGroup(duo) {
    data.defaultDuo = duo;
    setDuo(duo);
    toggle.textContent = duo ? '切换单宠' : '邀请伙伴';
    resize();
  }

  function populate() {
    for (const role of ['host', 'guest']) {
      receivePet(pets[role], data.pets[role]);
      setPetPose(role, 'stand');
    }
    setGroup(state.duo ?? data.defaultDuo);
    mounted = true;
  }

  function releasePets() {
    if (!mounted) return;
    for (const [role, pet] of Object.entries(pets)) {
      stopWalk(role);
      clearBubble(role);
      pet.renderer?.dispose();
      pet.renderer = null;
    }
    mounted = false;
  }

  function render(info) {
    if (inside) return;
    const wasAway = !!(state?.stowed || state?.active);
    state = info;
    const show = available();
    if (!show) cancelDrag();
    door.hidden = group.hidden = !show;
    stow.hidden = !show;
    if (!show) choosing = false;
    preview.hidden = (native && !choosing) || !show;
    if (show && mounted && info.duo != null && info.duo !== data.defaultDuo) setGroup(info.duo);
    recall.hidden = !info.stowed || !owners();
    if (!show) releasePets();
    if (!owners() || info.active) {
      feedback(info.active ? '小伙伴正在屋里，穿门回来后会在这里见面。' :
        info.mode === 'waiting' ? '正在等待本实例控制台，暂不接管桌面。' : '双宠舞台已接管桌面，请从舞台的地狱门进屋。', true);
    } else if (show && !mounted) {
      message.hidden = true;
      populate();
      if (wasAway && !reduced()) {
        for (const role of getActiveRoles()) {
          const p = pets[role];
          p.el.animate([
            { translate: '0 -55vh', opacity: .1 }, { translate: '0 0', offset: .76, opacity: 1 },
            { translate: '0 -14px', offset: .87 }, { translate: '0 0' },
          ], { duration: 650, easing: 'ease-in' });
        }
      }
    }
  }

  function cancelDrag() {
    if (!drag) return;
    const p = pets[drag.role];
    if (p) {
      p.el.classList.remove('dragging');
      p.airborne = false;
      p.y = innerHeight - floor;
      syncPetElement(p);
    }
    drag = null;
    door.classList.remove('near');
  }

  // Keep the original transparent host and its URL. Its cursor subscription must
  // lease the whole room until teardown, then only the pets and door again.
  let captured = false, renewed = 0, focused = false;
  function interactive(over) {
    if (over === captured && (!over || performance.now()-renewed <= 450)) return;
    host.setInteractive(over);
    captured = over;
    renewed = performance.now();
  }
  function release() {
    if (inside) interactive(false);
    if (focused) {
      focused = false;
      try { host.releaseFocus(); } catch { /* The host may already have closed. */ }
    }
  }
  window.addEventListener('pagehide', release);

  async function switchRoom() {
    const entry = await command('inside');
    const positions = Object.values(pets).map(p => ({x:p.x, face:p.face}));
    render(entry);
    inside = true;
    view.hidden = true;
    group.hidden = false;
    delete document.documentElement.dataset.view;
    document.title = '地狱门 · 木头小屋';
    const resume = async messageText => {
      release();
      inside = false;
      document.documentElement.dataset.view = 'desktop';
      document.title = '地狱门 · 桌面';
      view.hidden = false;
      group.hidden = true;
      Object.values(pets).forEach((pet,i) => Object.assign(pet,positions[i]));
      rest();
      try {
        data = await apiJson('/api/cabin-meta');
        render(data);
        if (messageText) feedback(messageText);
      } catch { feedback('桌面连接中断，请回木屋面板检查。', true); }
    };
    interactive(true);
    await enterRoom(entry.visit, resume);
  }

  async function go(action) {
    if (busy || drag || (!available() && action !== 'recall')) return;
    busy = true;
    const animations = [];
    try {
      // Borrow focus only on the user's gesture, never from a timer or cursor report.
      if (action === 'enter' && canSwitch) {
        try { host.grabFocus(); focused = true; } catch { /* External window fallback. */ }
      }
      if (action !== 'recall') {
        for (const role of getActiveRoles()) {
          stopWalk(role);
          clearBubble(role);
          const p = pets[role];
          p.face = p.x < doorX() ? 1 : -1;
          syncPetElement(p);
          if (!reduced()) animations.push(p.el.animate([
            { translate: '0 0', scale: 1, opacity: 1 },
            { translate: (doorX() - p.x) * .7 + 'px -44px', scale: .78, opacity: 1, offset: .7 },
            { translate: doorX() - p.x + 'px -12px', scale: .12, opacity: 0 },
          ], { duration: 520, fill: 'forwards', easing: 'ease-in' }));
        }
        door.classList.add('near');
        play('portal');
        if (animations.length) await wait(540);
      }
      if (action === 'enter' && !native) {
        location.assign('/cabin?from=desktop');
        return;
      }
      if (action === 'enter' && focused) {
        await switchRoom();
        return;
      }
      const next = await command(action);
      if (action === 'recall') {
        data = await apiJson('/api/cabin-meta');
        play('portal');
      }
      render(next);
      if (action === 'stow') feedback('已收容。点右下角的小门或控制台里的「唤回桌宠」。');
    } catch (err) { feedback(err.message); }
    finally {
      if (!inside) release();
      animations.forEach(a => a.cancel());
      door.classList.remove('near');
      busy = false;
      rest();
    }
  }

  function start(e, role) {
    if (busy || drag || !available() || e.button !== 0 || !e.isPrimary) return;
    const p = pets[role];
    if (p) stopWalk(role);
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, role, x: e.clientX, y: e.clientY, left: p?.x ?? doorX(), top: p?.y };
    rest();
  }
  const nearDoor = p => isTouchingPortal(p.x, doorX()) && p.y >= innerHeight - floor - 98;
  window.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const p = pets[drag.role];
    if (p) {
      p.el.classList.add('dragging');
      p.x = clamp(drag.left + dx, 45, innerWidth - 45);
      p.y = clamp(drag.top + dy, 90, innerHeight - floor);
      p.airborne = true;
      door.classList.toggle('near', nearDoor(p));
      syncPetElement(p);
    } else {
      x = patchPortal({ x: (drag.left + dx) / innerWidth }).x;
      door.style.left = doorX() + 'px';
    }
  });
  window.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const { role, moved } = drag, p = pets[role];
    const crossed = p && moved && nearDoor(p);
    cancelDrag();
    if (crossed || (!p && !moved)) return void go('enter');
    if (!p) {
      try { localStorage.setItem(key, String(x)); } catch {}
    } else if (!moved) {
      setPetPose(role, 'love');
      showBubble(role, '摸摸收到啦，要一起回家吗？');
      play('happy');
    }
  });
  for (const type of ['pointercancel', 'blur']) window.addEventListener(type, cancelDrag);
  for (const role of ['host', 'guest']) pets[role].el.addEventListener('pointerdown', e => start(e, role));
  enter.addEventListener('pointerdown', e => start(e, 'door'));
  enter.addEventListener('click', e => { if (!e.detail) void go('enter'); });
  stow.onclick = () => go('stow');
  recall.onclick = () => go('recall');
  if (native) {
    enter.title = '点击进屋，拖动可摆放，右键切换单双宠';
    enter.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (busy || !available()) return;
      choosing = !choosing;
      preview.hidden = !choosing;
      preview.style.left = clamp(doorX() - 52, 10, innerWidth - 120) + 'px';
    });
    window.addEventListener('pointerdown', e => {
      if (e.button === 0 && !preview.contains(e.target)) {
        choosing = false;
        preview.hidden = true;
      }
    });
  }
  toggle.onclick = async () => {
    if (busy || drag || !available()) return;
    busy = true;
    choosing = false;
    const solo = data.defaultDuo;
    if (solo) setGroup(false);
    try { render(await command(solo ? 'solo' : 'duo')); }
    catch (err) {
      if (solo) setGroup(true);
      feedback(err.message);
    }
    finally { busy = false; }
  };
  window.addEventListener('resize', resize);
  host?.onFloor?.(n => { floor = clamp(Number(n) || 0, 0, innerHeight / 3) + 6; resize(); });
  host?.setInteractive?.(false);
  host?.onCursor?.(point => {
    interactive(inside || Boolean(drag || (point && document.elementFromPoint(point.x, point.y)?.closest('.cabin-pet, #porch button'))));
  });

  view.hidden = false;
  try {
    data = await apiJson('/api/cabin-meta');
    const art = customArtUrl(data.customArt, 'portal');
    if (art) {
      const img = document.createElement('img');
      img.src = art;
      img.alt = '';
      enter.append(img);
    } else enter.innerHTML = createPortalSvgMarkup({ idPrefix: 'porch' });
    if (native) {
      if (typeof host.onCursor !== 'function' || typeof host.setInteractive !== 'function') {
        throw Error('当前桌面宿主不支持鼠标交互。');
      }
      render(await command('ready'));
    } else render(data);
  } catch (err) { feedback(err.message, true); return; }

  let polling = false;
  setInterval(async () => {
    if (inside || busy || polling) return;
    polling = true;
    try {
      const info = await apiJson('/api/desktop');
      if (!busy) render(info);
      if (busy || drag || !available() || performance.now() < idleAt) return;
      rest();
      const roles = getActiveRoles();
      const role = roles[Math.floor(Math.random() * roles.length)];
      const dest = clamp(pets[role].x + (Math.random() - .5) * 340, 60, innerWidth - 60);
      if (!isTouchingPortal(dest, doorX(), 90, 128)) void walkRole(role, dest);
    } catch { feedback('桌面连接中断，请回木屋面板检查。', true); }
    finally { polling = false; }
  }, 1200);
}
