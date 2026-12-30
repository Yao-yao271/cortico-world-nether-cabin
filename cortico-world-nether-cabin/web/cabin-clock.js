// Only the dedicated game window keeps simulating while unfocused. Browsers
// can park an already queued animation frame when a window is covered.
export function createCabinClock(view = globalThis) {
  const { document } = view;
  const fullscreen = !!document?.documentElement && document.documentElement.dataset.view === 'fullscreen';
  const frames = new Map(), listeners = new Set();
  let focused = !fullscreen || document.hasFocus();
  let background = fullscreen && (!focused || document.hidden);
  let next = 0, pending;

  function unschedule() {
    pending?.cancel();
    pending = null;
  }
  function schedule() {
    if (pending || !frames.size) return;
    const batch = pending = {};
    const run = time => {
      if (batch !== pending) return;
      pending = null;
      // New requests belong to the next frame. One actor may cancel another.
      for (const [id, callback] of [...frames]) {
        if (!frames.delete(id)) continue;
        try { callback(time); } catch (error) { view.reportError(error); }
      }
    };
    if (background) {
      const timer = view.setTimeout(() => run(view.performance.now()), 80);
      batch.cancel = () => view.clearTimeout(timer);
    } else {
      const frame = view.requestAnimationFrame(run);
      batch.cancel = () => view.cancelAnimationFrame(frame);
    }
  }
  function refresh() {
    const idle = !focused || document.hidden;
    if (background === idle) return;
    background = idle;
    unschedule();
    schedule();
    for (const fn of listeners) fn(background);
  }
  if (fullscreen) {
    view.addEventListener('focus', () => { focused = true; refresh(); });
    view.addEventListener('blur', () => { focused = false; refresh(); });
    document.addEventListener('visibilitychange', refresh);
  }

  return {
    fullscreen,
    get background() { return background; },
    get paused() { return !fullscreen && !!view.document?.hidden; },
    watch(fn) {
      fn(background);
      if (fullscreen) listeners.add(fn);
      return () => listeners.delete(fn);
    },
    request(callback) {
      if (!fullscreen) return view.requestAnimationFrame(callback);
      const id = ++next;
      frames.set(id, callback);
      schedule();
      return id;
    },
    cancel(id) {
      if (!fullscreen) return view.cancelAnimationFrame(id);
      if (frames.delete(id) && !frames.size) unschedule();
    },
    // Account for the slower tick without replaying a long machine sleep.
    delta(elapsed, limit = 42) {
      return Math.max(0, Math.min(background ? 160 : limit, elapsed));
    },
  };
}

export const cabinClock = createCabinClock();
