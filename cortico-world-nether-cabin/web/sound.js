import { createWeatherAudio } from './weather-audio.js';
/**
 * The pages' sounds: tones synthesized with Web Audio, bundled stage CC0 effects,
 * and a figure pack's own audio files (`sounds` in its figure.json). The body in
 * the figure frame asks for its sounds by name (`play`); the page plays them here,
 * so the settings' switches by kind and the master switch hold for every pack.
 */
/** Which kind each sound belongs to; a kind can be silenced on its own (`sfx.configure`). */
const CABIN_CUES = ['blockCrack', 'blockBreak', 'itemPop', 'doorToggle', 'leverClick', 'pistonMove', 'slimeBounce', 'sandFall', 'craftSuccess', 'chestOpen', 'tntFuse', 'tntPop', 'noteBlock'];
const TWILIGHT_CUES = ['twilightToss', 'twilightZap'];
export const SOUND_KINDS = {
  move: ['step', 'skid', 'jump', 'land', 'whoosh', 'chirps', 'shake', 'nod', 'spin', 'shiver', 'dance', 'look'],
  touch: ['grab', 'squeak', 'purr', 'poke'],
  face: ['happy', 'wink', 'love', 'surprised', 'angry', 'sad', 'shy', 'yawn'],
  snore: ['snore'],
  talk: ['babble', 'blub'],
  ui: ['tick', 'pop', 'sparkle', 'select', 'listenStart', 'listenEnd'],
  alert: ['alert'],
  explore: ['climb', 'windowJump', 'hook', 'slide', 'canopy', 'touchdown'],
  props: ['cake', 'lampOn', 'lampDim', 'swing', 'seesaw', 'kick', 'water', 'flower', 'flutter', 'portal', 'blockPlace', 'blockPickup', ...CABIN_CUES, ...TWILIGHT_CUES],
};
export const STAGE_EFFECT_NAMES = [...SOUND_KINDS.explore, ...SOUND_KINDS.props];
export const STAGE_CLIP_NAMES = STAGE_EFFECT_NAMES.filter((name) => !['climb', 'windowJump', 'slide', 'lampDim', 'flower', 'seesaw', 'flutter', 'portal', 'blockPlace', 'blockPickup', ...CABIN_CUES, ...TWILIGHT_CUES].includes(name));
/** The kinds a body's sounds are filed under; the rest belong to the page. */
export const BODY_SOUND_KINDS = ['move', 'touch', 'face', 'snore'];
/** The smallest change of pan worth passing to the audio graph. */
const PAN_STEP = .01;
/** The farthest a sound leans to one side; at ±1 the far channel all but falls silent. */
const PAN_MAX = .5;
/** Seconds the fade of a pack's `restart` sound takes (playOwn). */
const RESTART_FADE = .03;
const KIND_OF = Object.fromEntries(Object.entries(SOUND_KINDS).flatMap(([kind, names]) => names.map((n) => [n, kind])));
/** `volume`: the master gain at 100%; the setting (`configure`) scales it. */
export function createSfx({ storageKey = 'cortico-pet.sound.v1', volume = .55 } = {}) {
  let ctx = null, master = null, unlocked = false, on = true, noiseBuf = null, level = 1;
  // left to right, -PAN_MAX to PAN_MAX: `pan` is what plays, `where` is Coo's place (setPan), heard while `byPosition`;
  // a context without StereoPannerNode plays everything centred
  let panner = null, pan = 0, where = 0, byPosition = true;
  // kinds turned off, and seconds of snoring per sleep (0 = the whole sleep)
  let muted = new Set(), snoreSeconds = 0;
  // whether the window is shown: a window that does not throttle its page keeps document.hidden false while hidden
  let shown = true, destroyed = false;
  // Synthesis is synchronous, even for starts scheduled in the future. Track each
  // source under the effective category (a face may borrow a movement sound).
  let renderingKind, seesawFlip = 0;
  const active = new Map(), heard = new WeakMap(), lastCue = new Map();
  function track(src, nodes, kind = renderingKind, ended) {
    function release() {
      active.delete(src);
      src.onended = null;
      src.disconnect();
      for (const node of nodes) node.disconnect();
      ended?.();
    }
    active.set(src, { kind, release });
    src.onended = release;
  }
  function stop(kind) {
    for (const [src, entry] of active) {
      if (kind !== undefined && entry.kind !== kind) continue;
      src.stop();
      entry.release();
    }
  }
  function synth(kind, render, ...args) {
    if (muted.has(kind)) return;
    renderingKind = kind;
    try { render(...args); } finally { renderingKind = undefined; }
  }
  try { on = localStorage.getItem(storageKey) !== 'off'; } catch (e) { /* default on */ }
  const R = (a, b) => a + Math.random() * (b - a);
  function ready() {
    if (destroyed || !on || !level || !unlocked || !shown || document.hidden) return null;
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain(); master.gain.value = volume * level;
      const comp = ctx.createDynamicsCompressor();
      if (ctx.createStereoPanner) {
        panner = ctx.createStereoPanner(); panner.pan.value = pan;
        master.connect(panner); panner.connect(comp);
      } else master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    for (const o of own.values()) decode(o);
    for (const o of stageClips.values()) decode(o);
    return ctx;
  }
  function applyPan() {
    const p = byPosition ? where : 0;
    if (Math.abs(p - pan) < PAN_STEP) return;
    pan = p;
    panner?.pan.setTargetAtTime(p, ctx.currentTime, .03);
  }
  function tone({ type = 'sine', f0 = 440, f1 = f0, dur = .1, vol = .2, at = 0, attack = .005, vib = 0, vibRate = 0, filter = 0 }) {
    const c = ready(); if (!c) return;
    const t0 = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    if (vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = vibRate; lg.gain.value = vib;
      track(l, [lg]);
      l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + .05);
    }
    g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    let node = o;
    if (filter) { const bq = c.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = filter; o.connect(bq); node = bq; }
    node.connect(g); g.connect(master);
    track(o, node === o ? [g] : [node, g]);
    o.start(t0); o.stop(t0 + dur + .03);
  }
  function noise({ type = 'bandpass', f0 = 1000, f1 = f0, q = 1, dur = .2, vol = .15, at = 0, attack = .01 }) {
    const c = ready(); if (!c) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + at, s = c.createBufferSource(), bq = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; bq.type = type; bq.Q.value = q;
    bq.frequency.setValueAtTime(f0, t0);
    bq.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    s.connect(bq); bq.connect(g); g.connect(master);
    track(s, [bq, g]);
    s.start(t0, Math.random() * .5); s.stop(t0 + dur + .03);
  }
  /**
   * The pack's own sounds by name: kind, volume, `repeat` (the manifest's, absent for overlap), the file's bytes,
   * the buffer once an audio context decoded them, and the plays of it not yet ended (`playing`: source and gain).
   */
  let own = new Map();
  /** Stage-owned CC0 clips for `explore` and `props`; completely isolated from figure packs. */
  const stageClips = new Map();
  /** The pack's voice: its `talk` sounds, which babble in place of the tone, and the pitch both are played at. */
  let voice = { talk: [], pitch: 1 };
  function decode(o) {
    if (o.buffer || o.decoding || !ctx) return o.decoding || null;
    o.decoding = o.bytes.then((b) => !destroyed && ctx?.decodeAudioData(b.slice(0))).then((buf) => {
      if (!destroyed && buf) o.buffer = buf;
    }, (err) => { if (!destroyed && o.logError !== false) console.error(`音效 ${o.name} 没能解码:`, err); });
    return o.decoding;
  }
  /** While the last play of `o` has not ended, a `finish` sound is not played and a `restart` sound fades that play out and starts after it. */
  function playOwn(o, rate = 1) {
    const c = ready(); if (!c) return;
    // the first ask before the file is decoded goes unheard; the decode starts with the audio context
    if (!o.buffer) { decode(o); return; }
    if (o.repeat === 'finish' && o.playing.size) return;
    let at = c.currentTime;
    if (o.repeat === 'restart' && o.playing.size) {
      for (const p of o.playing) {
        p.g.gain.setValueAtTime(o.volume, at);
        p.g.gain.linearRampToValueAtTime(0, at + RESTART_FADE);
        p.src.stop(at + RESTART_FADE);
      }
      o.playing.clear();
      at += RESTART_FADE;
    }
    const src = c.createBufferSource(), g = c.createGain(), p = { src, g };
    src.buffer = o.buffer; src.playbackRate.value = rate; g.gain.value = o.volume;
    src.connect(g); g.connect(master);
    o.playing.add(p);
    track(src, [g], o.kind, () => o.playing.delete(p));
    src.start(at);
  }
  function playStageClip(o, kind) {
    const c = ready(); if (!c) return false;
    if (!o.buffer) { decode(o); return false; }
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = o.buffer; g.gain.value = o.volume;
    src.connect(g); g.connect(master);
    track(src, [g], kind);
    src.start(c.currentTime);
    return true;
  }
  const tones = {
    step(run, i) {
      const k = run ? 1.25 : 1;
      tone({ f0: (i ? 520 : 440) * k, f1: (i ? 380 : 330) * k, dur: .06, vol: run ? .07 : .05 });
      if (run) noise({ f0: 2500, q: .8, dur: .05, vol: .03 });
    },
    skid() { noise({ type: 'highpass', f0: 1800, f1: 900, dur: .22, vol: .08 }); },
    jump() { tone({ type: 'triangle', f0: 200, f1: 720, dur: .24, vol: .22, vib: 40, vibRate: 22 }); },
    land(hard) {
      tone({ f0: hard ? 160 : 190, f1: 48, dur: hard ? .28 : .16, vol: hard ? .4 : .25 });
      noise({ type: 'lowpass', f0: hard ? 700 : 500, f1: 120, dur: .12, vol: hard ? .25 : .12 });
      if (hard) tone({ type: 'square', f0: 420, f1: 300, dur: .08, vol: .06, at: .02, filter: 1600 });
    },
    grab() { tone({ type: 'triangle', f0: 680, f1: 1500, dur: .14, vol: .18, vib: 60, vibRate: 30 }); },
    squeak() { tone({ type: 'triangle', f0: R(900, 1200), f1: R(1300, 1700), dur: .09, vol: .08, vib: 40, vibRate: 35 }); },
    whoosh() { noise({ f0: 300, f1: 2400, q: 1.4, dur: .38, vol: .22, attack: .08 }); },
    chirps() { for (let i = 0; i < 3; i++) tone({ f0: 2300 + i * 120, f1: 3200, dur: .06, vol: .06, at: i * .11 }); },
    shake() { for (let i = 0; i < 5; i++) tone({ type: 'square', f0: 180, f1: 160, dur: .05, vol: .05, at: i * .06, filter: 900 }); },
    hmm() { tone({ type: 'triangle', f0: 330, f1: 360, dur: .12, vol: .08 }); tone({ type: 'triangle', f0: 392, f1: 470, dur: .16, vol: .08, at: .14 }); },
    yawn() { tone({ type: 'triangle', f0: 520, f1: 240, dur: 1, vol: .1, vib: 12, vibRate: 5, filter: 1500, attack: .15 }); },
    snore() {
      noise({ type: 'lowpass', f0: 250, f1: 700, dur: .7, vol: .09, attack: .35 });
    },
    purr() { tone({ type: 'sawtooth', f0: 62, f1: 58, dur: .9, vol: .08, vib: 6, vibRate: 24, filter: 320, attack: .1 }); },
    poke() { tone({ f0: 320, f1: 200, dur: .09, vol: .16 }); },
    shiver() { for (let i = 0; i < 8; i++) tone({ type: 'square', f0: 900, f1: 820, dur: .03, vol: .035, at: i * .07, filter: 2400 }); },
    // looking about hums like the thinking 'hmm', but counts as a motion sound
    look() { tones.hmm(); },
    dance() { [523, 659, 784, 659, 880].forEach((fr, i) => tone({ type: 'triangle', f0: fr, dur: .13, vol: .09, at: i * .15 })); },
    nod() { tone({ type: 'triangle', f0: 520, f1: 440, dur: .07, vol: .08 }); tone({ type: 'triangle', f0: 520, f1: 440, dur: .07, vol: .08, at: .2 }); },
    spin() { tone({ type: 'triangle', f0: 300, f1: 1200, dur: .3, vol: .12, vib: 30, vibRate: 18 }); },
    happy() { tone({ type: 'triangle', f0: 660, f1: 700, dur: .1, vol: .14 }); tone({ type: 'triangle', f0: 990, f1: 1050, dur: .14, vol: .14, at: .09 }); },
    wink() { tone({ f0: 1760, dur: .5, vol: .1 }); tone({ f0: 2637, dur: .45, vol: .06, at: .04 }); },
    love() { tone({ f0: 480, f1: 820, dur: .1, vol: .14 }); tone({ f0: 600, f1: 1000, dur: .12, vol: .14, at: .13 }); },
    surprised() { tone({ f0: 380, f1: 1500, dur: .2, vol: .16, vib: 15, vibRate: 12 }); },
    angry() { tone({ type: 'sawtooth', f0: 120, f1: 95, dur: .5, vol: .12, vib: 12, vibRate: 14, filter: 700 }); },
    sad() { tone({ type: 'triangle', f0: 440, f1: 392, dur: .3, vol: .13, vib: 8, vibRate: 6 }); tone({ type: 'triangle', f0: 392, f1: 262, dur: .55, vol: .13, at: .3, vib: 10, vibRate: 5 }); },
    shy() { tone({ f0: 1300, f1: 1600, dur: .07, vol: .07 }); tone({ f0: 1450, f1: 1750, dur: .07, vol: .06, at: .1 }); },
    tick() { tone({ f0: 1200, f1: 1000, dur: .03, vol: .05 }); },
    pop() { tone({ f0: 240, f1: 720, dur: .07, vol: .14 }); },
    sparkle() { [1568, 2093, 2637].forEach((fr, i) => tone({ f0: fr, dur: .25, vol: .06, at: i * .06 })); },
    select() { tone({ type: 'triangle', f0: 520, f1: 1040, dur: .1, vol: .12 }); },
    babble(ch) {
      if (typeof ch !== 'string' || !ch.length) return;
      // the same character always gets the same syllable or tone, so a word sounds alike each time
      const n = ch.codePointAt(0);
      if (voice.talk.length) { playOwn(voice.talk[n % voice.talk.length], voice.pitch * R(.95, 1.05)); return; }
      const fr = (330 + (n % 9) * 28) * voice.pitch;
      tone({ type: 'square', f0: fr, f1: fr * R(.85, 1.1), dur: .05, vol: .05, filter: 1800 });
    },
    blub() { tone({ f0: R(500, 700), f1: R(900, 1200), dur: .05, vol: .05 }); },
    listenStart() { tone({ f0: 880, dur: .12, vol: .1 }); tone({ f0: 1320, dur: .16, vol: .1, at: .1 }); },
    // a two-note chime, louder and longer than the other cues, for a question that needs the person
    alert() { tone({ type: 'triangle', f0: 1319, dur: .3, vol: .2 }); tone({ type: 'triangle', f0: 1047, dur: .55, vol: .2, at: .16 }); },
    listenEnd() { tone({ f0: 1320, dur: .1, vol: .09 }); tone({ f0: 990, dur: .16, vol: .09, at: .09 }); },
  };
  // Stage-only fallback synthesis calibrated to match native `tones` loudness.
  // Never resolve these names against a figure pack.
  const effects = {
    climb() {
      const k = R(.97, 1.04);
      tone({ type: 'triangle', f0: 320 * k, f1: 860 * k, dur: .135, vol: .21, vib: 26, vibRate: 25 });
      tone({ f0: 240 * k, f1: 430 * k, dur: .05, vol: .11, attack: .004 });
    },
    windowJump() { tones.jump(); },
    hook() {
      noise({ type: 'highpass', f0: 2200, f1: 900, dur: .16, vol: .22 });
      tone({ type: 'triangle', f0: 520, f1: 1380, dur: .11, vol: .18 });
      tone({ type: 'triangle', f0: 1680, f1: 1120, dur: .09, vol: .24, at: .11 });
      tone({ f0: 2350, f1: 1900, dur: .07, vol: .16, at: .11 });
    },
    slide() {
      noise({ f0: 2200, f1: 420, q: 1.6, dur: .36, vol: .34, attack: .045 });
      tone({ f0: 740, f1: 270, dur: .34, vol: .15, attack: .04, vib: 10, vibRate: 13 });
    },
    canopy() {
      tone({ type: 'triangle', f0: 220, f1: 520, dur: .16, vol: .2 });
      noise({ type: 'lowpass', f0: 350, f1: 2600, dur: .26, vol: .28, attack: .04 });
    },
    touchdown() {
      tone({ f0: 190, f1: 55, dur: .16, vol: .28 });
      noise({ type: 'lowpass', f0: 600, f1: 140, dur: .12, vol: .18 });
    },
    cake() {
      noise({ f0: 2200, f1: 700, q: .75, dur: .1, vol: .22 });
      tone({ type: 'triangle', f0: 440, f1: 660, dur: .1, vol: .2, at: .035 });
    },
    lampOn() {
      tone({ type: 'triangle', f0: 740, f1: 1180, dur: .14, vol: .18 });
      tone({ f0: 1480, f1: 1520, dur: .22, vol: .14, at: .045 });
    },
    lampDim() {
      tone({ type: 'triangle', f0: 560, f1: 260, dur: .024, vol: .14, attack: .003, filter: 1400 });
      noise({ type: 'lowpass', f0: 1000, f1: 320, q: .8, dur: .032, vol: .12, attack: .003 });
      tone({ f0: 659, f1: 646, dur: .21, vol: .17, at: .025, attack: .012 });
      tone({ type: 'triangle', f0: 659, f1: 646, dur: .15, vol: .07, at: .025, attack: .012, filter: 1300 });
      tone({ f0: 494, f1: 440, dur: .34, vol: .18, at: .135, attack: .022 });
      tone({ type: 'triangle', f0: 330, f1: 294, dur: .31, vol: .08, at: .135, attack: .025, filter: 850 });
    },
    swing() {
      noise({ f0: 420, f1: 1450, q: 1.6, dur: .3, vol: .24, attack: .05 });
      tone({ f0: 440, f1: 560, dur: .26, vol: .14, attack: .04 });
    },
    seesaw() {
      const up = (seesawFlip++ % 2) === 0;
      const k = R(.97, 1.03);
      tone({ type: 'triangle', f0: (up ? 245 : 375) * k, f1: (up ? 395 : 230) * k, dur: .185, vol: .175, attack: .016, vib: 9, vibRate: 14, filter: 1050 });
      tone({ f0: 165 * k, f1: 80 * k, dur: .105, vol: .23, at: .135, attack: .005 });
      noise({ type: 'lowpass', f0: 580, f1: 190, q: .9, dur: .055, vol: .11, at: .135, attack: .004 });
    },
    kick() {
      tone({ f0: 165, f1: 48, dur: .19, vol: .45 });
      noise({ type: 'lowpass', f0: 1200, f1: 260, dur: .12, vol: .32 });
    },
    water() {
      [680, 820, 960].forEach((f0, i) => tone({ f0, f1: f0 * 1.9, dur: .09, vol: .16, at: i * .11 }));
      noise({ f0: 1400, f1: 2800, q: .9, dur: .36, vol: .18, attack: .05 });
    },
    flower() {
      noise({ f0: 1900, f1: 3400, q: 1.8, dur: .095, vol: .09, attack: .016 });
      [[784, .02, .18, .135], [988, .085, .2, .145], [1175, .15, .22, .155], [1568, .215, .28, .135]].forEach(([fr, at, dur, vol]) => {
        tone({ f0: fr, f1: fr * 1.008, dur, vol, at, attack: .008 });
        tone({ type: 'triangle', f0: fr * 2, f1: fr * 2.008, dur: dur * .6, vol: vol * .24, at, attack: .008, filter: 3800 });
      });
    },
    flutter() {
      [[0, 720, 1680, .22], [.058, 860, 1950, .26], [.116, 780, 1800, .25], [.176, 920, 2100, .21], [.24, 820, 1850, .15]].forEach(([at, f0, f1, vol]) => {
        noise({ f0, f1, q: 1.85, dur: .072, vol, at, attack: .018 });
      });
      tone({ f0: 1568, f1: 1760, dur: .15, vol: .055, at: .045, attack: .025 });
      tone({ f0: 2093, f1: 2349, dur: .17, vol: .05, at: .155, attack: .025 });
      tone({ f0: 2637, f1: 2794, dur: .16, vol: .038, at: .245, attack: .025 });
    },
    portal() {
      noise({ f0: 360, f1: 1280, q: 1.4, dur: .42, vol: .2, attack: .06 });
      tone({ type: 'triangle', f0: 196, f1: 294, dur: .36, vol: .17, attack: .03, vib: 8, vibRate: 11, filter: 980 });
      [[587, .04, .22, .11], [784, .11, .24, .12], [1175, .19, .28, .1]].forEach(([fr, at, dur, vol]) => {
        tone({ f0: fr, f1: fr * 1.03, dur, vol, at, attack: .015 });
      });
    },
    blockPlace() {
      const k = R(.94, 1.08);
      tone({ type: 'triangle', f0: 310 * k, f1: 155 * k, dur: .075, vol: .24, attack: .003, filter: 1400 });
      noise({ type: 'lowpass', f0: 1350, f1: 380, q: .9, dur: .048, vol: .16, attack: .002 });
      tone({ f0: 620 * k, f1: 520 * k, dur: .05, vol: .09, at: .012, attack: .003 });
    },
    blockCrack() { noise({ f0: 1620, f1: 510, dur: .065, attack: .002 }); },
    blockBreak() {
      noise({ f0: 3100, f1: 560, dur: .15, attack: .002 });
      noise({ f0: 1250, f1: 350, dur: .12, at: .06 });
    },
    itemPop() { tone({ f0: 680, f1: 1400, dur: .08 }); },
    doorToggle() { tone({ type: 'triangle', f0: 265, f1: 145, vib: 16, vibRate: 23, dur: .19 }); },
    leverClick() { tone({ type: 'square', f0: 505, f1: 210, vol: .08, dur: .042 }); },
    pistonMove() { noise({ f0: 780, f1: 150, dur: .23 }); tone({ f0: 135, f1: 74, dur: .17 }); },
    slimeBounce() { tone({ f0: 142, f1: 925, vib: 32, vibRate: 13, dur: .24 }); },
    sandFall() { noise({ f0: 3200, f1: 750, dur: .26 }); tone({ f0: 132, f1: 73, at: .17 }); },
    craftSuccess() { [523,659,784].forEach((f0,i) => tone({ f0, at: i*.058, dur: .25, vol: .13 })); },
    chestOpen() { noise({ f0: 450, f1: 920, dur: .12 }); tone({ f0: 1175, at: .1, dur: .27 }); },
    tntFuse() { noise({ type: 'highpass', f0: 2900, f1: 5400, dur: .46, vol: .075 }); },
    tntPop() {
      noise({ f0: 1300, f1: 120, dur: .29 });
      tone({ f0: 188, f1: 55, dur: .24 });
      tone({ f0: 988, f1: 1760, at: .12, dur: .22, vol: .08 });
    },
    noteBlock({ semitone, instrument } = {}) {
      const f = 185 * 2 ** (Math.min(24, Math.max(0, Number(semitone) || 0)) / 12);
      if (instrument === 'bd') tone({ f0: f / 2, f1: 44, dur: .16, vol: .32 });
      else if (instrument === 'snare') noise({ f0: f * 6, f1: f, dur: .14 });
      else if (instrument === 'bass') tone({ type: 'triangle', f0: f / 2, dur: .32, vol: .26 });
      else {
        tone({ f0: f, dur: .34 });
        tone({ f0: f * (instrument === 'chime' ? 3.01 : 2), vol: .09, dur: instrument === 'chime' ? .48 : .15 });
      }
    },
    blockPickup() {
      const k = R(.96, 1.06);
      tone({ type: 'triangle', f0: 380 * k, f1: 690 * k, dur: .075, vol: .18, attack: .004 });
      tone({ f0: 760 * k, f1: 980 * k, dur: .055, vol: .09, at: .02, attack: .004 });
    },
    twilightToss() {
      const k = R(.97, 1.04);
      tone({ f0: 740 * k, f1: 1480 * k, dur: .14, vol: .15, attack: .005 });
      tone({ type: 'triangle', f0: 1175 * k, f1: 1760 * k, dur: .16, vol: .1, at: .05, attack: .006 });
    },
    twilightZap() {
      noise({ type: 'highpass', f0: 2600, f1: 900, q: 1.1, dur: .24, vol: .2, attack: .002 });
      tone({ type: 'sawtooth', f0: 620, f1: 140, dur: .18, vol: .12, attack: .003, filter: 1600 });
      [[587, .05, .28, .12], [880, .1, .32, .11], [1319, .16, .36, .1]].forEach(([fr, at, dur, vol]) => {
        tone({ f0: fr, f1: fr * 1.02, dur, vol, at, attack: .008 });
      });
    },
  };
  const weather = createWeatherAudio({
    output: () => api.output('weather'),
    track: (source, gain, done) => track(source, [gain], 'weather', done),
    stop: () => stop('weather'),
    tone: note => synth('weather', tone, note),
  });
  const api = {
    ambient: weather.ambient,
    wish: weather.wish,
    unlock() { unlocked = true; ready(); },
    isOn: () => on,
    set(v) {
      on = v;
      if (!on) stop();
      try { localStorage.setItem(storageKey, v ? 'on' : 'off'); } catch (e) { /* not persisted */ }
    },
    /** Coo's place across its display, -1 (left) to 1 (right), held to ±PAN_MAX; changes under PAN_STEP are skipped. */
    setPan(v) {
      where = Math.max(-PAN_MAX, Math.min(PAN_MAX, v));
      applyPan();
    },
    /** The window was shown or hidden (by hand or while something is full screen); hidden, nothing plays. */
    setShown(v) { shown = v; if (!shown) stop(); },
    stopStage(kind) { if (kind === 'explore' || kind === 'props') stop(kind); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stop();
      own.clear();
      stageClips.clear();
      voice.talk = [];
      lastCue.clear();
      ctx?.close();
      weather.dispose();
      ctx = master = panner = noiseBuf = null;
    },
    /** Preload bundled stage CC0 audio clips for `explore` and `props` cues. */
    useStageEffects(base, files) {
      if (destroyed) return;
      stageClips.clear();
      if (!base) return;
      const entries = files && typeof files === 'object'
        ? Object.entries(files)
        : STAGE_CLIP_NAMES.map((name) => [name, `${name}.ogg`]);
      for (const [name, spec] of entries) {
        if (!Object.hasOwn(effects, name)) continue;
        const file = typeof spec === 'string' ? spec : spec?.file;
        const clipVol = typeof spec === 'object' && Number.isFinite(spec?.volume) ? spec.volume : .95;
        if (!file) continue;
        const bytes = fetch(new URL(file, new URL(base, location.href)))
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))));
        bytes.catch(() => { /* Fall back cleanly to built-in synthesized effect. */ });
        stageClips.set(name, { name, kind: KIND_OF[name], volume: clipVol, bytes, logError: false });
      }
      if (ctx) for (const o of stageClips.values()) decode(o);
    },
    /** Wait for pending stage clip decodes (used by interactive audition buttons). */
    async prepareStageEffects() {
      if (!ready()) return;
      await Promise.allSettled([...stageClips.values()].map((o) => decode(o)));
    },
    /** A sampled event supplies its stable object. Consume even silent edges so
     * re-enabling audio mid-animation never replays past events. */
    cue(name, event) {
      if (destroyed || !Object.hasOwn(effects, name)) return;
      if (event) {
        let names = heard.get(event);
        if (!names) heard.set(event, names = new Set());
        if (names.has(name)) return;
        names.add(name);
      }
      const kind = KIND_OF[name], now = performance.now();
      if (muted.has(kind) || now - (lastCue.get(name) ?? -Infinity) < 140 || !ready()) return;
      lastCue.set(name, now);
      const clip = stageClips.get(name);
      if (clip && playStageClip(clip, kind)) return;
      synth(kind, effects[name], ...(name === 'noteBlock' ? [event ?? {}] : []));
    },
    /** The audio context and the gain a sound of `kind` plays into, or null while it would not be heard. */
    output(kind) {
      if (muted.has(kind)) return null;
      const c = ready();
      return c ? { ctx: c, master } : null;
    },
    /**
     * `kinds`: kind → on (SOUND_KINDS); `snoreSeconds`: snoring stops this long into a sleep, 0 = never;
     * `panByPosition`: sounds follow setPan, off = they ease back to the centre; `volume`: percent of the master gain, 0–100.
     */
    configure({ kinds, snoreSeconds: s, panByPosition: b, volume: v } = {}) {
      if (kinds) {
        muted = new Set(Object.keys(SOUND_KINDS).filter((k) => kinds[k] === false));
        for (const kind of muted) stop(kind);
      }
      if (typeof s === 'number' && s >= 0) snoreSeconds = s;
      if (typeof b === 'boolean') { byPosition = b; applyPan(); }
      if (Number.isFinite(v)) {
        level = Math.max(0, Math.min(100, v)) / 100;
        if (master) master.gain.value = volume * level;
        if (!level) stop();
      }
    },
    /**
     * The body's sounds (`sounds` of the pack on screen, from `base`): each is fetched now and decoded once
     * there is an audio context. `null` drops them. `v` is the pack's `voice` ({ pitch }); its `talk` sounds babble.
     */
    usePack(base, sounds, v) {
      if (destroyed) return;
      stop();
      own = new Map(Object.entries(sounds ?? {}).map(([name, d]) => {
        const bytes = fetch(new URL(d.file, new URL(base, location.href))).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))));
        bytes.catch((err) => console.error(`音效 ${name}(${d.file})没能载入:`, err));
        return [name, { name, kind: d.kind, volume: d.volume ?? 1, repeat: d.repeat, bytes, playing: new Set() }];
      }));
      if (ctx) for (const o of own.values()) decode(o);
      const pitch = typeof v?.pitch === 'number' && v.pitch >= .5 && v.pitch <= 2 ? v.pitch : 1;
      voice = { talk: [...own.values()].filter((o) => o.kind === 'talk'), pitch };
    },
    /**
     * A sound the body asks for: the pack's own by that name (filed under the kind its manifest gives), else the
     * synthesized tone, filed under `kind` when that is a body's kind (a face that borrows the 'pop' tone is a
     * face sound) and under the tone's own kind otherwise. Snoring (args[0]: seconds asleep) stops after `snoreSeconds`.
     */
    play(name, kind, ...args) {
      const o = own.get(name);
      const k = o ? o.kind : BODY_SOUND_KINDS.includes(kind) ? kind : KIND_OF[name];
      if (muted.has(k)) return;
      if (k === 'snore' && snoreSeconds > 0 && args[0] > snoreSeconds) return;
      if (o) playOwn(o);
      else if (Object.hasOwn(tones, name)) synth(k, tones[name], ...args);
    },
  };
  // the page's own calls by name (sfx.pop()) play the tone, muted with its kind; a pack's sound never stands in for them
  for (const name of Object.keys(tones)) api[name] = (...args) => synth(KIND_OF[name], tones[name], ...args);
  return api;
}
