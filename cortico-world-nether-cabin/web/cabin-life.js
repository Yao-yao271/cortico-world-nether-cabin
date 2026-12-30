// Pure autonomous life-cycle state machine for Wooden Cabin pets.
// Zero DOM dependencies so it stays fast, deterministic and unit-testable.
import { bedSlotCol, isSolid } from './cabin-blocks.js';

const ADMIRE_TYPES = new Set(['bed', 'lantern', 'chest', 'cakebox', 'fish', 'bookshelf']);
const SOFT_TOSS_TYPES = new Set(['cushion', 'cakebox', 'grass']);
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];

const ADMIRE_LINES = {
  bed: '软绵绵的新床！好想扑上去打个盹～',
  lantern: '暖呼呼的灯亮起来啦～',
  chest: '哇，是星空宝箱！',
  cakebox: '好香的草莓甜点～',
  fish: '小鱼桶！眼睛都看直啦～',
  bookshelf: '好多好看的书呀～',
};

const WANDER_LINES = ['慢慢逛逛～', '来看看这边～', '唔，心情真好～'];
const GREET_LINES = ['贴贴～', '嘿嘿，你也在这儿呀', '一起搭点什么好呢？'];
const SLEEP_LINES = ['困啦，窝在被子里打个盹～', '枕头好软，晚安一会儿～'];
const CONAP_LINES = ['挤一挤一起睡～', '我帮你守着被角啦～'];
const LANTERN_LINES = ['把灯点亮，屋里暖暖的～', '啪嗒，开灯啦！'];
const SLIME_LINES = ['蹦高高——', '弹起来咯！'];
const NOTE_LINES = ['叮咚～', '来个小旋律♪'];

const pick = (arr, rng) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createCabinLife(ctx) {
  const now = () => (ctx.now ? ctx.now() : performance.now());
  const rng = () => (ctx.random ? ctx.random() : Math.random());
  const states = new Map();
  const editTimes = [];

  function ensure(role) {
    let s = states.get(role);
    if (!s) {
      s = {
        phase: 'idle',
        until: 0,
        idleSince: now(),
        idleWait: 1500 + rng() * 2500,
        targetId: null,
        bedId: null,
        bedSlot: 0,
        lastKind: '',
        lastSocialAt: 0,
        lastSleepSparkAt: 0,
        lastGazeAt: 0,
        gazeActive: false,
        cooldowns: new Map(),
      };
      states.set(role, s);
    }
    return s;
  }

  function clearGaze(role, s) {
    if (s.gazeActive) {
      s.gazeActive = false;
      ctx.gaze?.(role, null);
    }
  }

  function roleCell(role) {
    const field = ctx.field?.();
    if (!field) return { col: 0, row: 0, x: 0, y: 0 };
    const p = ctx.point?.(role) || { x: field.width * 0.5, y: field.height - field.floor };
    return {
      col: field.xToCol(p.x),
      row: clamp(Math.round((field.height - field.floor - p.y) / field.cellSize), 0, Math.max(0, field.maxRows - 1)),
      x: p.x,
      y: p.y,
    };
  }

  function wake(role, { silent = false } = {}) {
    const s = states.get(role);
    if (!s) return;
    clearGaze(role, s);
    const wasSleeping = s.phase === 'sleeping';
    const wasSitting = s.phase === 'sitting';
    s.phase = 'idle';
    s.until = 0;
    s.bedId = null;
    s.targetId = null;
    s.idleSince = now();
    s.idleWait = 1600 + rng() * 2000;
    if (!silent) {
      if (wasSleeping) ctx.wakeFromBed?.(role);
      else if (wasSitting) ctx.face?.(role, 'stand');
    }
  }

  function wakeAll(opts) {
    for (const role of [...states.keys()]) wake(role, opts);
  }

  function isSleeping(role) {
    return states.get(role)?.phase === 'sleeping';
  }

  function isAnySleeping() {
    for (const s of states.values()) if (s.phase === 'sleeping') return true;
    return false;
  }

  function setPhase(role, phase, ms, extra = {}) {
    const s = ensure(role);
    const t = now();
    clearGaze(role, s);
    Object.assign(s, extra, { phase, until: t + Math.max(200, ms) });
    return s;
  }

  function cooldownReady(s, key, t) {
    return t >= (s.cooldowns.get(key) || 0);
  }

  function setCooldown(s, key, t, ms) {
    s.cooldowns.set(key, t + ms);
  }

  function moveOpts(role, partnerCols, extra = {}) {
    return { avoidCols: partnerCols, ...extra };
  }

  function approachRest(role, block, slot, kind, partnerCols, companion) {
    const sleeping = kind === 'co_nap' || kind === 'bed_sleep';
    const col = sleeping ? bedSlotCol(block, slot) : kind === 'bed_guard'
      ? block.col + (block.state.facing === 'right' ? -1 : 2) : block.col;
    const state = setPhase(role, 'approaching', Infinity, {
      bedId: sleeping ? block.id : null, bedSlot: slot, targetId: block.id, lastKind: kind,
    });
    const pending = () => states.get(role) === state && state.phase === 'approaching' && state.targetId === block.id;
    const cancel = () => { if (pending()) wake(role, {silent:true}); };
    ctx.move(role, col, block.row, {
      avoidCols:partnerCols, onFail:cancel,
      onArrive() {
        if (!pending()) return;
        if (!ctx.field?.()?.blocks.includes(block) || ctx.isDragging?.(role)) return cancel();
        if (companion && (!ctx.roles().includes(companion) || !isSleeping(companion) ||
            states.get(companion)?.bedId!==block.id)) return cancel();
        if (sleeping) {
          if (ctx.sleepOnBed?.(role, block, slot) === false) return cancel();
          setPhase(role, 'sleeping', 10000 + rng() * 8000, {lastSleepSparkAt:now()});
          if (kind === 'co_nap' || rng() < .65) ctx.bubble?.(role, pick(kind === 'co_nap' ? CONAP_LINES : SLEEP_LINES, rng), 2500);
        } else {
          if (kind === 'bed_guard') {
            ctx.turn?.(role, block.x);
            ctx.face?.(role, 'sit');
            ctx.spark?.(block, '♥', '#fda4af', 2);
          } else if (ctx.sitOnCushion?.(role, block) === false) return cancel();
          setPhase(role, 'sitting', 6000 + rng() * 4000);
        }
      },
    });
  }

  function safeWanderCol(field, fromCol, avoidCols, role) {
    const safeMaxX = field.width - field.portalRightReserve;
    const candidates = [];
    for (let c = 0; c < field.cols; c++) {
      const dist = Math.abs(c - fromCol);
      if (dist < 2 || dist > 6) continue;
      if (field.colToX(c) + field.cellSize * 0.5 > safeMaxX) continue;
      if (avoidCols.includes(c)) continue;
      const b0 = field.at(c, 0), b1 = field.at(c, 1);
      if (!isSolid(b0) && !isSolid(b1) && ctx.canReach?.(role, c, 0) !== false) {
        candidates.push({ col: c, row: 0 });
      }
    }
    return candidates.length ? pick(candidates, rng) : null;
  }

  function tryOwnerRapidStepAside(block) {
    const t = now();
    editTimes.push(t);
    while (editTimes.length && t - editTimes[0] > 2500) editTimes.shift();
    if (editTimes.length < 2) return false;
    const field = ctx.field?.();
    if (!field) return false;
    let stepped = false;
    for (const role of ctx.roles?.() || []) {
      const s = ensure(role);
      if (ctx.isDragging?.(role) || ctx.isMoving?.(role) || s.phase === 'sleeping') continue;
      const rc = roleCell(role);
      if (Math.abs(rc.col - block.col) <= 1 && Math.abs(rc.row - block.row) <= 1) {
        const dir = rc.col < block.col ? -2 : 2;
        const targetCol = clamp(rc.col + dir, 0, field.cols - 1);
        if (targetCol !== rc.col && field.colToX(targetCol) + field.cellSize * 0.5 <= field.width - field.portalRightReserve) {
          const ms = ctx.move?.(role, targetCol, 0, { speed: 128 }) || 480;
          ctx.face?.(role, 'happy');
          ctx.spark?.(block, '✦', '#fde68a', 2);
          setPhase(role, 'reacting', ms + 800, { lastKind: 'step_aside' });
          stepped = true;
        }
      }
    }
    return stepped;
  }

  function onUserPlace(block) {
    if (!block || ctx.busy?.()) return;
    if (tryOwnerRapidStepAside(block)) return;
    const field = ctx.field?.();
    if (!field) return;
    const activeRoles = ctx.roles?.() || [];
    if (!activeRoles.length) return;
    const idleRoles = activeRoles.filter(r => {
      const s = ensure(r);
      return !ctx.isDragging?.(r) && !ctx.isMoving?.(r) && s.phase === 'idle';
    });
    const pool = idleRoles.length ? idleRoles : activeRoles.filter(r => !ctx.isDragging?.(r) && !ctx.isMoving?.(r) && ensure(r).phase !== 'sleeping');
    if (!pool.length) return;
    const actor = pool.sort((a, b) => Math.abs(roleCell(a).x - block.x) - Math.abs(roleCell(b).x - block.x))[0];
    const rc = roleCell(actor);
    if (ADMIRE_TYPES.has(block.type) && ctx.autoPlay?.() !== false) {
      const standCol = clamp(block.col + (rc.col <= block.col ? -1 : 1), 0, field.cols - 1);
      const ms = Math.abs(rc.col - standCol) >= 1
        ? (ctx.move?.(actor, standCol, block.row, { onArrive: () => {
            if (!ctx.field?.()?.blocks.includes(block)) return;
            ctx.turn?.(actor, block.x);
            ctx.face?.(actor, 'love');
            ctx.spark?.(block, '♥', '#fda4af', 2);
          } }) || 450)
        : 220;
      ctx.turn?.(actor, block.x);
      ctx.face?.(actor, 'happy');
      if (ADMIRE_LINES[block.type]) ctx.bubble?.(actor, ADMIRE_LINES[block.type], 2400);
      setPhase(actor, 'reacting', ms + 1600, { lastKind: 'admire', targetId: block.id });
    } else {
      ctx.turn?.(actor, block.x);
      ctx.face?.(actor, 'happy');
      setPhase(actor, 'reacting', 900, { lastKind: 'glance' });
    }
  }

  function onPetDropped(role, info = {}) {
    const s = ensure(role);
    const t = now();
    clearGaze(role, s);
    if (s.phase === 'sleeping' && info.type !== 'bed') {
      ctx.wakeFromBed?.(role);
    }
    if (info.type === 'bed' && info.block) {
      const slot = info.slot ?? 0;
      if (ctx.sleepOnBed?.(role, info.block, slot, info.dropped) === false) return wake(role);
      ctx.bubble?.(role, pick(SLEEP_LINES, rng), 2500);
      setPhase(role, 'sleeping', 11000 + rng() * 7000, {
        bedId: info.block.id,
        bedSlot: slot,
        lastSleepSparkAt: t,
        lastKind: 'bed_sleep',
      });
    } else if (info.type === 'cushion' && info.block) {
      if (ctx.sitOnCushion?.(role, info.block, info.dropped) === false) return wake(role);
      setPhase(role, 'sitting', 6500 + rng() * 4000, {
        targetId: info.block.id,
        lastKind: 'cushion_sit',
      });
    } else if (info.type === 'slime') {
      setPhase(role, 'reacting', 1200, { lastKind: 'slime_bounce' });
      ctx.bubble?.(role, pick(SLIME_LINES, rng), 2000);
    } else if (info.type === 'high') {
      ctx.face?.(role, 'surprised');
      setPhase(role, 'reacting', 1300, { lastKind: 'high_gaze' });
    } else {
      ctx.face?.(role, 'happy');
      setPhase(role, 'reacting', 800, { lastKind: 'landed' });
    }
  }

  function tryDuoSocial(role, s, field, activeRoles, t) {
    if (activeRoles.length < 2) return false;
    if (t - s.lastSocialAt < 14000) return false;
    const partner = activeRoles.find(r => r !== role);
    if (!partner || ctx.isDragging?.(partner) || ctx.isMoving?.(partner) || ctx.held?.(partner)) return false;
    const ps = ensure(partner);
    const rc = roleCell(role);
    const pc = roleCell(partner);

    // 1. Partner sleeping on a 2x1 bed -> co-nap on slot 1 or sit watching at foot of bed
    if (ps.phase === 'sleeping' && ps.bedId) {
      const bed = field.blocks.find(b => b.id === ps.bedId && b.type === 'bed');
      if (bed) {
        const coNap = rng() < 0.6;
        const slot = ps.bedSlot === 0 ? 1 : 0;
        const destCol = coNap ? bedSlotCol(bed, slot) : bed.col + (bed.state.facing === 'right' ? -1 : 2);
        if (ctx.canReach?.(role, destCol, bed.row) === false) return false;
        s.lastSocialAt = t;
        ps.lastSocialAt = t;
        approachRest(role, bed, slot, coNap ? 'co_nap' : 'bed_guard', undefined, partner);
        return true;
      }
    }

    if (ps.phase !== 'idle') return false;
    // 2. Partner inside a detected house -> follow through the door
    const houses = field.detectHouses();
    const mateHouse = houses.find(h => pc.col > h.left && pc.col < h.right && pc.row >= h.bottom && pc.row <= h.top);
    const selfInMateHouse = mateHouse && rc.col > mateHouse.left && rc.col < mateHouse.right;
    if (mateHouse && !selfInMateHouse) {
      const targetCol = clamp(Math.floor((mateHouse.left + mateHouse.right) / 2), 0, field.cols - 1);
      const ms = ctx.move?.(role, targetCol, mateHouse.bottom, {
        onArrive: () => {
          ctx.turn?.(role, pc.x);
          ctx.face?.(role, 'happy');
        },
      }) || 600;
      s.lastSocialAt = t;
      ps.lastSocialAt = t;
      setPhase(role, 'social', ms + 1600, { lastKind: 'follow_house' });
      return true;
    }

    if (rng() > 0.35) return false;

    // 3. Soft-block playful toss (visual only, never removes structural blocks)
    const soft = field.blocks.find(b => b.layer === 'fg' && !b.carriedBy && !b.temporary &&
      SOFT_TOSS_TYPES.has(b.type) && field.isExposed(b));
    if (soft && rng() < 0.4 && Math.abs(rc.col - pc.col) <= 6) {
      ctx.turn?.(role, pc.x);
      ctx.turn?.(partner, rc.x);
      ctx.fly?.(soft.type, { x: rc.x, y: rc.y - 38 }, { x: pc.x, y: pc.y - 38 }, 460);
      ctx.face?.(role, 'wink');
      ctx.face?.(partner, 'happy');
      ctx.spark?.({ x: pc.x, y: pc.y - 40 }, '✦', '#fde68a', 2);
      s.lastSocialAt = t;
      ps.lastSocialAt = t;
      setPhase(role, 'social', 1500, { lastKind: 'soft_toss' });
      setPhase(partner, 'social', 1500, { lastKind: 'soft_toss' });
      return true;
    }

    // 4. Greet & short chat bubble
    const meetCol = clamp(pc.col + (rc.col <= pc.col ? -1 : 1), 0, field.cols - 1);
    if (meetCol===pc.col || ctx.canReach?.(role,meetCol,pc.row)===false) return false;
    const ms = Math.abs(rc.col - meetCol) >= 1
      ? (ctx.move?.(role, meetCol, pc.row, {
          onArrive: () => {
            ctx.turn?.(role, pc.x);
            ctx.turn?.(partner, rc.x);
            ctx.face?.(role, 'happy');
            ctx.face?.(partner, 'happy');
            const arrival=roleCell(role);
            ctx.spark?.({ x: (arrival.x + pc.x) / 2, y: Math.min(arrival.y, pc.y) - field.cellSize }, '♥', '#fda4af', 2);
          },
        }) || 480)
      : 180;
    ctx.bubble?.(role, pick(GREET_LINES, rng), 2400);
    s.lastSocialAt = t;
    ps.lastSocialAt = t;
    setPhase(role, 'social', ms + 1800, { lastKind: 'greet' });
    setPhase(partner, 'social', ms + 1800, { lastKind: 'greet' });
    return true;
  }

  function tryAffordance(role, s, field, partnerCols, t) {
    const rc = roleCell(role);
    const fg = field.blocks.filter(b => b.layer === 'fg' && !b.carriedBy && !b.temporary && b.type !== 'tnt');
    const choices = [];

    // Collect nearby drops first (high priority)
    const drops = (ctx.drops?.() || []).filter(d => !d.taken);
    if (drops.length) {
      const nearDrop = drops
        .map(d => ({ d, col: field.xToCol(d.x) }))
        .filter(({ col }) => Math.abs(col - rc.col) <= 6)
        .sort((a, b) => Math.abs(a.col - rc.col) - Math.abs(b.col - rc.col))[0];
      if (nearDrop) {
        const ms = ctx.move?.(role, nearDrop.col, 0, moveOpts(role, partnerCols, {
          run: true,
          onArrive: () => ctx.face?.(role, 'happy'),
        })) || 420;
        setPhase(role, 'interacting', ms + 500, { lastKind: 'collect_drop' });
        return true;
      }
    }

    const add = (kind, weight, fn) => {
      if (kind !== s.lastKind && cooldownReady(s, kind, t)) choices.push({ kind, weight, fn });
    };

    const beds = fg.filter(block => block.type === 'bed').map(bed => {
      const partner = [...states.entries()].find(([other, state]) => other !== role && state.bedId === bed.id);
      return {bed, slot:partner ? 1 - partner[1].bedSlot : 0, free:!partner};
    }).filter(({bed, slot}) => ctx.canReach?.(role, bedSlotCol(bed, slot), bed.row) !== false);
    if (beds.length) add('bed_sleep', 2.2, () => {
      const freeBeds = beds.filter(option => option.free);
      const {bed, slot} = pick(freeBeds.length ? freeBeds : beds, rng);
      setCooldown(s, 'bed_sleep', t, 28000);
      approachRest(role, bed, slot, 'bed_sleep', partnerCols);
    });

    const cushions = fg.filter(block => block.type === 'cushion' && ctx.canReach?.(role, block.col, block.row) !== false);
    if (cushions.length) add('cushion_sit', 1.6, () => {
      const cushion = pick(cushions, rng);
      setCooldown(s, 'cushion_sit', t, 18000);
      approachRest(role, cushion, 0, 'cushion_sit', partnerCols);
    });

    const darkLanterns = fg.filter(b => b.type === 'lantern' && !b.state.lit);
    if (darkLanterns.length) add('light_lantern', 2.4, () => {
      const lamp = pick(darkLanterns, rng);
      const standCol = clamp(lamp.col + (rc.col <= lamp.col ? -1 : 1), 0, field.cols - 1);
      const ms = ctx.move?.(role, standCol, Math.max(0, lamp.row - 1), moveOpts(role, partnerCols, {
        onArrive: () => {
          if (!ctx.field?.()?.blocks.includes(lamp) || lamp.state.lit) return;
          ctx.toggle?.(lamp, 'pet');
          ctx.face?.(role, 'happy');
          ctx.bubble?.(role, pick(LANTERN_LINES, rng), 2300);
        },
      })) || 480;
      setCooldown(s, 'light_lantern', t, 20000);
      setPhase(role, 'interacting', ms + 900, { targetId: lamp.id, lastKind: 'light_lantern' });
    });

    const music = fg.filter(b => b.type === 'noteblock' || b.type === 'crystal');
    if (music.length) add('play_note', 1.8, () => {
      const blk = pick(music, rng);
      const standRow = blk.type === 'noteblock' ? blk.row + 1 : blk.row;
      const ms = ctx.move?.(role, blk.col, standRow, moveOpts(role, partnerCols, {
        onArrive: () => {
          if (!ctx.field?.()?.blocks.includes(blk)) return;
          const pitch = pick(PENTATONIC, rng);
          ctx.jump?.(role, blk.x, field.tierTopY(blk.row), 18, 220);
          ctx.note?.(blk, pitch);
          ctx.face?.(role, 'wink');
          if (rng() < 0.45) ctx.bubble?.(role, pick(NOTE_LINES, rng), 1800);
        },
      })) || 480;
      setCooldown(s, 'play_note', t, 12000);
      setPhase(role, 'interacting', ms + 900, { targetId: blk.id, lastKind: 'play_note' });
    });

    const slimes = fg.filter(b => b.type === 'slime');
    if (slimes.length) add('slime_hop', 1.7, () => {
      const pad = pick(slimes, rng);
      const ms = ctx.move?.(role, pad.col, pad.row + 1, moveOpts(role, partnerCols, {
        onArrive: () => {
          if (!ctx.field?.()?.blocks.includes(pad)) return;
          ctx.squishSlime?.(pad);
          ctx.sound?.('slimeBounce', pad);
          ctx.jump?.(role, pad.x, field.tierTopY(pad.row), field.cellSize * 2.5, 640);
          ctx.face?.(role, 'happy');
          if (rng() < 0.5) ctx.bubble?.(role, pick(SLIME_LINES, rng), 1800);
        },
      })) || 500;
      setCooldown(s, 'slime_hop', t, 14000);
      setPhase(role, 'interacting', ms + 1200, { targetId: pad.id, lastKind: 'slime_hop' });
    });

    const doors = fg.filter(b => b.type === 'door');
    if (doors.length) add('door_walk', 1.5, () => {
      const door = pick(doors, rng);
      const destCol = clamp(rc.col <= door.col ? door.col + 1 : door.col - 1, 0, field.cols - 1);
      const ms = ctx.move?.(role, destCol, door.row, moveOpts(role, partnerCols, {
        onArrive: () => ctx.face?.(role, 'happy'),
      })) || 560;
      setCooldown(s, 'door_walk', t, 12000);
      setPhase(role, 'interacting', ms + 600, { targetId: door.id, lastKind: 'door_walk' });
    });

    const curios = fg.filter(b => b.type === 'bookshelf' || b.type === 'chest' || b.type === 'fish');
    if (curios.length) add('inspect_curio', 1.4, () => {
      const blk = pick(curios, rng);
      const standCol = clamp(blk.col + (rc.col <= blk.col ? -1 : 1), 0, field.cols - 1);
      const ms = ctx.move?.(role, standCol, blk.row, moveOpts(role, partnerCols, {
        onArrive: () => {
          if (!ctx.field?.()?.blocks.includes(blk)) return;
          ctx.turn?.(role, blk.x);
          ctx.face?.(role, 'happy');
          ctx.spark?.(blk, '?', '#fde68a', 2);
          if (rng() < 0.45 && ADMIRE_LINES[blk.type]) ctx.bubble?.(role, ADMIRE_LINES[blk.type], 2200);
        },
      })) || 480;
      setCooldown(s, 'inspect_curio', t, 14000);
      setPhase(role, 'interacting', ms + 1400, { targetId: blk.id, lastKind: 'inspect_curio' });
    });

    if (!choices.length) return false;
    // Weighted pick
    const total = choices.reduce((sum, c) => sum + c.weight, 0);
    let roll = rng() * total;
    const chosen = choices.find(c => (roll -= c.weight) <= 0) || choices.at(-1);
    chosen.fn();
    return true;
  }

  function startWander(role, s, field, partnerCols, t) {
    const rc = roleCell(role);
    const dest = safeWanderCol(field, rc.col, partnerCols, role);
    if (!dest) {
      s.idleSince = t;
      s.idleWait = 2000 + rng() * 1500;
      return false;
    }
    const ms = ctx.move?.(role, dest.col, dest.row, moveOpts(role, partnerCols, {
      speed: 96 + rng() * 30,
      onArrive: () => {
        if (rng() < 0.28) ctx.bubble?.(role, pick(WANDER_LINES, rng), 2000);
      },
    })) || 600;
    setPhase(role, 'wandering', ms + 900 + rng() * 1100, { lastKind: 'wander' });
    return true;
  }

  function step() {
    const field = ctx.field?.();
    if (!field) return;
    const activeRoles = ctx.roles?.() || [];
    const t = now();

    for (const r of [...states.keys()]) {
      if (!activeRoles.includes(r)) states.delete(r);
    }

    if (ctx.busy?.()) {
      for (const r of activeRoles) {
        const s = states.get(r);
        if (s) clearGaze(r, s);
      }
      return;
    }

    const ptr = ctx.pointer?.();
    const canAuto = ctx.autoPlay?.() !== false;

    for (const role of activeRoles) {
      const s = ensure(role);
      if (ctx.held?.(role) || ctx.isDragging?.(role) || ctx.isMoving?.(role)) {
        clearGaze(role, s);
        continue;
      }

      if (s.phase === 'sleeping') {
        const bed = s.bedId ? field.blocks.find(b => b.id === s.bedId && b.type === 'bed') : null;
        if (!bed) {
          wake(role);
          continue;
        }
        if (t >= s.until) {
          wake(role);
          continue;
        }
        if (t - s.lastSleepSparkAt >= 3200) {
          s.lastSleepSparkAt = t;
          ctx.spark?.(bed, rng() < 0.5 ? 'z' : '☾', '#e9d5ff', 1);
        }
        continue;
      }

      if (s.phase !== 'idle') {
        if (t >= s.until) {
          if (s.phase === 'sitting') ctx.face?.(role, 'stand');
          s.phase = 'idle';
          s.targetId = null;
          s.idleSince = t;
          s.idleWait = 1500 + rng() * 2500;
        }
        continue;
      }

      // Gentle cursor gaze when idle
      if (ptr && t - (ptr.at ?? t) < 2500) {
        const rc = roleCell(role);
        const dx = ptr.x - rc.x;
        const dy = ptr.y - (rc.y - 44);
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && dist < 240) {
          s.gazeActive = true;
          ctx.gaze?.(role, { x: clamp(dx / 120, -1, 1), y: clamp(dy / 120, -1, 1) });
        } else {
          clearGaze(role, s);
        }
      } else {
        clearGaze(role, s);
      }

      if (!canAuto) continue;
      if (t - s.idleSince < s.idleWait) continue;

      const partnerCols = activeRoles.filter(r => r !== role).map(r => roleCell(r).col);
      if (tryDuoSocial(role, s, field, activeRoles, t)) continue;
      if (rng() < 0.62 && tryAffordance(role, s, field, partnerCols, t)) continue;
      startWander(role, s, field, partnerCols, t);
    }
  }

  function triggerNow(role = null) {
    const field = ctx.field?.();
    const activeRoles = ctx.roles?.() || [];
    if (!field || !activeRoles.length || ctx.busy?.()) return false;
    const target = role && activeRoles.includes(role) ? role : pick(activeRoles, rng);
    const s = ensure(target);
    if (s.phase === 'sleeping') wake(target);
    s.phase = 'idle';
    s.idleSince = 0;
    const partnerCols = activeRoles.filter(r => r !== target).map(r => roleCell(r).col);
    return tryAffordance(target, s, field, partnerCols, now()) || startWander(target, s, field, partnerCols, now());
  }

  function getState(role) {
    const s = states.get(role);
    return s ? { phase: s.phase, until: s.until, bedId: s.bedId, bedSlot: s.bedSlot, lastKind: s.lastKind } : { phase: 'idle' };
  }

  function reset() {
    states.clear();
    editTimes.length = 0;
  }

  return {
    step,
    onUserPlace,
    onPetDropped,
    wake,
    wakeAll,
    triggerNow,
    isSleeping,
    isAnySleeping,
    getState,
    reset,
  };
}
