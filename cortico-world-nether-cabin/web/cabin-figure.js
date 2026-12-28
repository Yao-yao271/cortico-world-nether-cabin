const bounds = { W: 224, H: 224, floorY: 184, S: .4 };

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
  let words;
  const send = message => frame.contentWindow?.postMessage(message, '*');
  const timeout = setTimeout(fail, 6000);

  function dispose() {
    phase = 'closed';
    clearTimeout(timeout);
    cancelAnimationFrame(animation);
    window.removeEventListener('message', receive);
    layer.remove();
  }

  function fail() {
    dispose();
    onStatus('fallback');
  }

  function tick(now) {
    if (paused || phase !== 'drawing') return;
    if (now - lastTime < 30) {
      animation = requestAnimationFrame(tick);
      return;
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
    const message = event.data;
    if (message?.t === 'error') return fail();
    if (message?.t === 'loaded' && phase === 'loading') {
      phase = 'starting';
      send({
        t: 'init', entry: art.entry, export: art.export, base: art.base, model: art.model,
        scheme: art.scheme, start: { x: bounds.W / 2, facing: 1, skin: art.skin }, theme: 'dark', bounds,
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
      if (warmup === 3) {
        const box = message.layout?.box;
        if (!box || ![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0 || box.h <= 0) return fail();
        const scale = Math.min(1.5, 92 / box.h, 104 / box.w);
        frame.style.transform = `scale(${scale}) translate(${-box.x - box.w / 2}px, ${-box.y - box.h}px)`;
      }
      if (warmup > 0 && --warmup === 0) {
        clearTimeout(timeout);
        layer.classList.add('ready');
        onStatus('linked');
      }
      if (!paused) animation = requestAnimationFrame(tick);
    }
  }

  window.addEventListener('message', receive);
  frame.src = art.frame;
  layer.append(frame);
  parent.append(layer);
  return {
    dispose,
    pause(value) {
      if (value === paused) return;
      paused = value;
      cancelAnimationFrame(animation);
      if (!paused && !pending && phase === 'drawing') animation = requestAnimationFrame(tick);
    },
    update(nextPose, nextExpression) {
      if (pose !== nextPose) act(nextPose);
      if (nextPose !== 'sleep' && nextExpression !== expression && nextExpression !== 'stand') act(nextExpression);
      pose = nextPose;
      expression = nextExpression;
    },
  };
}
