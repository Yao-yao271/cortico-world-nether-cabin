import { cabinClock } from './cabin-clock.js';

export function groundTrip(distance, run, size, limit, articulated) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // A long recall may only have two seconds. Let the rig run when the
  // required pace exceeds a walk, without changing the recall deadline.
  const hurry = run || (articulated && distance * 1000 > limit * clamp(150 * size, 125, 180));
  const speed = !articulated ? (run ? 190 : 118)
    : hurry ? clamp(204 * size, 144, 190) : clamp(106 * size, 72, 110);
  const duration = Math.min(limit, Math.max(120, distance * 1000 / speed));
  // Use the actual distance per second in local figure units. Long trips
  // sometimes have a deadline (meeting at a door, timed handoffs).
  const travel = distance * 1000 / Math.max(1, duration) / size;
  const rate = !articulated ? 1 : hurry ? clamp(travel / 238, .78, 1) : clamp(travel / 90, .93, 1.35);
  const ramp = articulated ? Math.min(.28, (hurry ? 125 : 100) / duration) : 0;
  return {duration, rate, gait:hurry ? 'run' : 'walk', position(t) {
    if (!ramp || t <= 0 || t >= 1) return t;
    // Integrated constant acceleration with a level middle and an exact stop.
    const edge = Math.min(t, 1 - t);
    const d = (edge < ramp ? edge * edge / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
    return t <= .5 ? d : 1 - d;
  }};
}

export function mountCabinFigure(parent, art, onStatus) {
  const layer = document.createElement('div');
  layer.className = 'cabin-figure';
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.referrerPolicy = 'no-referrer';
  const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  // A native rig rasterizes inside its iframe, before the hall camera scales
  // the pet. Reserve enough pixels once, so zooming never replaces a live rig
  // or resizes it mid-stride. The stage bridge retains its own coordinates.
  const d = art.stageFrame || pixelRatio>2 ? 1 : pixelRatio>1.5 ? 1.5 : 2;
  const bounds = { W:448*d, H:224*d, floorY:184*d, S:.4*d };
  const startX = 112*d;
  // Constrain Coo to its centre between simulation and draw without resetting
  // its active walk target. Only the outer pet actually travels.
  const centred = { ...bounds, W:2*startX, S:2*d };
  // The sandbox clips in device pixels. Its viewport must fit the entire
  // enlarged drawing even when the parent window uses fractional scaling.
  frame.width = Math.ceil(bounds.W * pixelRatio);
  frame.height = Math.ceil(bounds.H * pixelRatio);
  frame.style.transform = `translate(-50%, ${-bounds.floorY}px)`;
  let phase = 'loading';
  let lastTime = 0;
  let pending = 0;
  let warmup = 3;
  let paused = false;
  let animation = 0;
  let pose = 'stand';
  let expression = 'stand';
  let gait = null;
  let walking = false;
  let walkId = 0;
  let articulated = false;
  let rate = 1;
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
      commands.push(['step',message.dt,message.draw]);
      if (message.draw) pipe.postMessage(commands.splice(0));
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
    layer.classList.remove('stepping');
  }

  function tick(now) {
    if (paused || phase !== 'drawing') return;
    const interval = cabinClock.background && !warmup ? 240 : articulated && gait ? 15 : 30;
    if (now - lastTime < interval) {
      animation = cabinClock.request(tick);
      return;
    }
    const dt = Math.min(.05, Math.max(0, (now - lastTime) * rate / 1000));
    pending = 1;
    if (warmup < 3 && gait) {
      // Only start a Coo walk once. Restarting every frame resets the
      // acceleration timer and leaves even a long walk at a shuffle.
      if (!walking) {
        walking = true;
        send({ t: 'walk', x: bounds.W, run: gait === 'run', id: ++walkId });
        if (articulated) {
          // Take up the first part of the kit's wind-up before the body moves.
          for (let i = 0; i < 2; i++) {
            pending++;
            send({ t:'tick', dt:.04, draw:false });
          }
        }
      }
      // Stage returns one batched receipt, native returns one per tick.
      if (!art.stageFrame) pending++;
      send({ t: 'tick', dt, draw: false });
      if (articulated) {
        send({ t:'set', state:{ bounds:centred } });
        send({ t:'set', state:{ bounds } });
      } else {
        send({ t: 'place', x: startX, facing: 1 });
        send({ t: 'walk', x: bounds.W, run: gait === 'run', id: walkId });
      }
      send({ t: 'tick', dt: 0, draw: true });
    } else send({ t: 'tick', dt, draw: true });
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
      if (--pending) return;
      const { mode } = message.layout ?? {};
      if (warmup === 3) {
        const box = message.layout?.box;
        if (!box || ![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0 || box.h <= 0) return fail();
        const scale = Math.min(1.5, 92 / box.h, 104 / box.w);
        frame.style.transform = `scale(${scale}) translate(${-box.x - box.w / 2}px, ${-box.y - box.h}px)`;
        const {x,side} = message.layout;
        const reach = Math.min(side?.reachLeft, side?.reachRight);
        articulated = !art.stageFrame && x === startX && Number.isFinite(reach) &&
          reach * centred.S >= startX * bounds.S;
      }
      if (walking && articulated && Math.abs(message.layout?.x - startX) > .5) {
        // A pack may expose Coo-like anchors but implement a different resize.
        articulated = false;
        rate = 1;
        stopStride();
      }
      layer.classList.toggle('stepping', walking && (mode === 'walk' || mode === 'run'));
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
    get articulated() { return articulated; },
    pause(value) {
      if (value === paused) return;
      paused = value;
      cabinClock.cancel(animation);
      if (!paused && !pending && phase === 'drawing') animation = cabinClock.request(tick);
    },
    update(nextPose, nextExpression, nextGait = null, pace = 1) {
      const desired = nextPose === 'stand' ? nextGait : null;
      rate = articulated && desired ? pace : 1;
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
