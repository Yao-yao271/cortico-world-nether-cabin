import { cabinClock } from './cabin-clock.js';

// The pack walks to the right in its own frame. The cabin owns the actual
// trajectory and mirrors the body for leftward travel.
const bounds = { W: 448, H: 224, floorY: 184, S: .4 };
const startX = 112;

export function mountCabinFigure(parent, art, onStatus) {
  const layer = document.createElement('div');
  layer.className = 'cabin-figure';
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.referrerPolicy = 'no-referrer';
  const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  frame.width = Math.ceil(bounds.W * pixelRatio);
  frame.height = Math.ceil(bounds.H * pixelRatio);
  frame.style.transform = `translate(-50%, ${-bounds.floorY}px)`;
  let phase = 'loading';
  let lastTime = 0;
  let pending = false;
  let warmup = 3;
  let paused = false;
  let animation = 0;
  let pose = 'stand';
  let expression = 'stand';
  let gait = null;
  let walking = false;
  let walkId = 0;
  let scale = 1, anchorX = startX, lastX = startX;
  let words;
  // Stage-only figures speak a batched MessagePort protocol. Native Coo
  // figures keep using their existing window-message renderer.
  let pipe;
  const commands = [];
  function send(message) {
    if (!art.stageFrame) return frame.contentWindow?.postMessage(message, '*');
    if (message.t === 'set') commands.push(['set',message.state]);
    if (message.t === 'do') commands.push(['do',message.word]);
    if (message.t === 'walk') commands.push(['walk',message.x,message.run,message.id]);
    if (message.t === 'stop-walk') commands.push(['stopWalk',message.id]);
    if (message.t === 'place') commands.push(['place',message.x,message.facing]);
    if (message.t === 'tick') {
      commands.push(['step',message.dt,true]);
      pipe.postMessage(commands.splice(0));
    }
  }
  // A hidden renderer may not deliver its first three frames until refocus.
  let timeout;
  const unwatch = cabinClock.watch(background => {
    clearTimeout(timeout);
    if (!background) timeout = setTimeout(fail, 6000);
  });

  function dispose() {
    phase = 'closed';
    unwatch();
    clearTimeout(timeout);
    cabinClock.cancel(animation);
    window.removeEventListener('message', receive);
    frame.onload = null;
    pipe?.close();
    layer.remove();
  }

  function fail() {
    dispose();
    onStatus('fallback');
  }

  function stopStride() {
    if (!walking) return;
    walking = false;
    send({ t: 'stop-walk', id: walkId });
    send({ t: 'place', x: startX, facing: 1 });
  }

  function tick(now) {
    if (paused || phase !== 'drawing') return;
    if (now - lastTime < (cabinClock.background && !warmup ? 240 : 30)) {
      animation = cabinClock.request(tick);
      return;
    }
    // Measure the resting figure before starting a stride, including when
    // the visitor changed skins while the cabin was already moving it.
    if (warmup < 3 && gait && !walking) {
      walking = true;
      send({ t: 'walk', x: bounds.W, run: gait === 'run', id: ++walkId });
    }
    pending = true;
    send({ t: 'tick', dt: Math.min(.05, (now - lastTime) / 1000), draw: true });
    lastTime = now;
  }

  function act(word) {
    if (phase === 'drawing' && (!words?.length || words.includes(word))) send({ t: 'do', word });
  }

  function receive(event) {
    if (event.source !== frame.contentWindow || event.origin !== 'null') return;
    processMessage(event.data);
  }

  function processMessage(message) {
    if (phase === 'closed') return;
    if (message?.t === 'error') return fail();
    if (message?.t === 'loaded' && phase === 'loading') {
      phase = 'starting';
      send({
        t: 'init', entry: art.entry, export: art.export, base: art.base, model: art.model,
        scheme: art.scheme, start: { x: startX, facing: 1, skin: art.skin }, theme: 'dark', bounds,
      });
    } else if (message?.t === 'ready' && phase === 'starting') {
      phase = 'drawing';
      words = Array.isArray(message.words) ? message.words : null;
      send({ t: 'set', state: { roam: 'off' } });
      act(pose);
      if (pose !== 'sleep' && expression !== 'stand') act(expression);
      tick(performance.now());
    } else if (message?.t === 'frame' && pending) {
      pending = false;
      const { x, mode } = message.layout ?? {};
      if (warmup === 3) {
        const box = message.layout?.box;
        if (!box || ![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0 || box.h <= 0) return fail();
        scale = Math.min(1.5, 92 / box.h, 104 / box.w);
        if (Number.isFinite(x)) anchorX = lastX = x;
        frame.style.transform = `scale(${scale}) translate(${-box.x - box.w / 2}px, ${-box.y - box.h}px)`;
      }
      // Cancel only the pack's horizontal travel. Preserve its vertical
      // motion, stride phase and leg geometry. Recenter before the edge
      // on long routes, never reissue walk on every animation frame.
      layer.classList.toggle('stepping', walking && (mode === 'walk' || mode === 'run'));
      if (Number.isFinite(x) && x >= 0 && x <= bounds.W && x !== lastX) {
        frame.style.translate = `${(anchorX - x) * scale}px`;
        if (lastX < bounds.W - startX && x >= bounds.W - startX) stopStride();
        lastX = x;
      }
      if (warmup > 0 && --warmup === 0) {
        unwatch();
        clearTimeout(timeout);
        layer.classList.add('ready');
        onStatus('linked');
      }
      if (!paused) animation = cabinClock.request(tick);
    }
  }

  if (art.stageFrame) {
    frame.onload = () => {
      if (phase !== 'loading') return fail();
      phase = 'starting';
      const channel = new MessageChannel();
      pipe = channel.port1;
      pipe.onmessage = ({ data }) => {
        if (data?.failed || !data?.pose) return fail();
        processMessage(phase === 'starting' ? {t:'ready', words:data.words} : {t:'frame',layout:data.pose});
      };
      frame.contentWindow.postMessage({
        type:'duo-stage:mount', bounds, theme:'dark', motion:'normal', model:art.model,
        start:{ x:startX, facing:1, scheme:art.scheme, skin:art.skin },
      }, '*', [channel.port2]);
    };
  } else window.addEventListener('message', receive);
  frame.src = art.frame;
  layer.append(frame);
  parent.append(layer);
  return {
    dispose,
    pause(value) {
      if (value === paused) return;
      paused = value;
      cabinClock.cancel(animation);
      if (!paused && !pending && phase === 'drawing') animation = cabinClock.request(tick);
    },
    update(nextPose, nextExpression, nextGait = null) {
      const desired = nextPose === 'stand' ? nextGait : null;
      if (gait !== desired) {
        stopStride();
        gait = desired;
      }
      if (pose !== nextPose) act(nextPose);
      if (nextPose !== 'sleep' && nextExpression !== expression && nextExpression !== 'stand') act(nextExpression);
      pose = nextPose;
      expression = nextExpression;
    },
  };
}
