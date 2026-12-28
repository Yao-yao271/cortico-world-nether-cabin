// Coopanion WebUI panel client for cortico-world-nether-cabin.
// Exports both named `mount(ctx)` and default `{ panels: { cabin: { mount } } }`.

const portalArt = `<svg viewBox="0 0 88 112" shape-rendering="crispEdges" aria-hidden="true">
  <rect x="16" y="16" width="56" height="80" fill="#7e22ce"/>
  <rect x="22" y="24" width="14" height="16" fill="#c084fc" opacity=".68"/>
  <rect x="44" y="38" width="16" height="16" fill="#e879f9" opacity=".56"/>
  <rect x="28" y="58" width="18" height="18" fill="#a855f7" opacity=".7"/>
  <rect x="48" y="68" width="14" height="16" fill="#f5d0fe" opacity=".52"/>
  <path fill-rule="evenodd" d="M8 0H80V8H88V104H80V112H8V104H0V8H8ZM16 16V96H72V16Z" fill="#140d22"/>
  <rect x="8" y="4" width="72" height="12" fill="#23173a"/>
  <rect x="8" y="96" width="72" height="12" fill="#23173a"/>
  <rect x="4" y="16" width="12" height="80" fill="#23173a"/>
  <rect x="72" y="16" width="12" height="80" fill="#23173a"/>
  <rect x="14" y="6" width="14" height="4" fill="#4c3278"/>
  <rect x="52" y="6" width="16" height="4" fill="#3a265e"/>
  <rect x="6" y="34" width="4" height="16" fill="#4c3278"/>
  <rect x="76" y="54" width="4" height="16" fill="#5b3b8c"/>
</svg>`;

export function mount(ctx) {
  const { root, ui, signal } = ctx;
  const h = (tag, cls, text) => (ui?.h ? ui.h(tag, cls, text) : (() => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  })());
  const makeBtn = (label, cls = '') => {
    const btn = ui?.button ? ui.button(label) : document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    if (cls) btn.classList.add(cls);
    return btn;
  };

  const container = h('section', 'nc-world');
  const banner = h('div', 'nc-banner');
  const intro = h('div', 'nc-intro');
  const statusRow = h('div', 'nc-status-row');
  const badge = h('span', 'nc-badge', '待机');
  const statusText = h('span', 'nc-status', '正在读取木头小屋状态…');
  statusRow.append(badge, statusText);

  const title = h('h3', 'nc-title', '地狱门 · 木头小屋');
  const subtitle = h('p', 'nc-subtitle', '像素风双层搭建、1×2 橡木门与 2×1 软床、红石合成、4 套内置蓝图与 8 幕小剧场，可独立打开或由暮色传送门直达。');

  const actions = h('div', 'nc-actions');
  const openBtn = makeBtn('🚪 打开木头小屋', 'nc-primary');
  const leaveBtn = makeBtn('退出木屋状态');
  leaveBtn.hidden = true;
  const refreshBtn = makeBtn('刷新状态');
  actions.append(openBtn, leaveBtn, refreshBtn);

  intro.append(statusRow, title, subtitle, actions);

  const art = h('div', 'nc-art');
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = portalArt;
  banner.append(intro, art);

  const metrics = h('div', 'nc-metrics');
  const cardBlocks = h('div', 'nc-metric');
  const valBlocks = h('strong', null, '—');
  cardBlocks.append(h('small', null, '已放方块'), valBlocks);

  const cardPlans = h('div', 'nc-metric');
  const valPlans = h('strong', null, '—');
  cardPlans.append(h('small', null, '自定义蓝图'), valPlans);

  const cardUrl = h('div', 'nc-metric nc-metric-wide');
  const valUrl = h('a', 'nc-url', '服务未启动');
  valUrl.target = '_blank';
  valUrl.rel = 'noopener noreferrer';
  cardUrl.append(h('small', null, '本地运行地址'), valUrl);

  metrics.append(cardBlocks, cardPlans, cardUrl);

  const feedback = h('p', 'nc-feedback');
  feedback.setAttribute('role', 'status');

  container.append(banner, metrics, feedback);
  root.append(container);

  let busy = false;
  let lastState = null;

  function setBusy(next) {
    busy = next;
    openBtn.disabled = next;
    leaveBtn.disabled = next;
    refreshBtn.disabled = next;
  }

  function render(state) {
    lastState = state;
    const active = Boolean(state?.active);
    container.dataset.active = String(active);
    badge.textContent = active ? '在屋里' : '待机';
    statusText.textContent = state?.error
      ? `异常：${state.error}`
      : active
        ? '桌宠正在木头小屋玩耍中'
        : state?.running
          ? '本地服务已就绪'
          : '点击「打开木头小屋」自动启动';

    const blocks = Number.isFinite(state?.blocks) ? state.blocks : 0;
    const maxBlocks = Number.isFinite(state?.maxBlocks) ? state.maxBlocks : 240;
    const blueprints = Number.isFinite(state?.blueprints) ? state.blueprints : 0;
    valBlocks.textContent = `${blocks} / ${maxBlocks}`;
    valPlans.textContent = `${blueprints} / 8 套`;

    if (state?.openUrl) {
      valUrl.textContent = state.openUrl;
      valUrl.href = state.openUrl;
      valUrl.removeAttribute('aria-disabled');
    } else {
      valUrl.textContent = '尚未启动';
      valUrl.removeAttribute('href');
      valUrl.setAttribute('aria-disabled', 'true');
    }
    leaveBtn.hidden = !active;
  }

  async function refresh() {
    if (signal?.aborted) return;
    try {
      const state = await ctx.invoke('status', []);
      if (!signal?.aborted) render(state);
    } catch (err) {
      if (!signal?.aborted) {
        feedback.textContent = err?.message || '读取木头小屋状态失败。';
      }
    }
  }

  openBtn.addEventListener('click', async () => {
    if (busy || signal?.aborted) return;
    setBusy(true);
    feedback.textContent = '正在打开木头小屋…';
    try {
      const win = root.ownerDocument?.defaultView;
      const inApp = Boolean(win?.coopanionWindow);
      const state = await ctx.invoke('open', [{ launch: !inApp }]);
      if (signal?.aborted) return;
      render(state);
      if (state?.openUrl && (inApp || !state.opened) && win?.open) {
        win.open(state.openUrl, '_blank', 'noopener,noreferrer');
      }
      feedback.textContent = state?.openUrl
        ? `已进入木头小屋（${state.openUrl}）`
        : '木头小屋已就绪。';
      void ctx.refresh?.().catch(() => {});
    } catch (err) {
      if (!signal?.aborted) feedback.textContent = err?.message || '打开木头小屋失败。';
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, { signal });

  leaveBtn.addEventListener('click', async () => {
    if (busy || signal?.aborted) return;
    setBusy(true);
    feedback.textContent = '正在退出木屋状态…';
    try {
      const state = await ctx.invoke('leave', []);
      if (signal?.aborted) return;
      render(state);
      feedback.textContent = '已退出木屋状态，状态灯已切回待机。';
      void ctx.refresh?.().catch(() => {});
    } catch (err) {
      if (!signal?.aborted) feedback.textContent = err?.message || '退出木屋状态失败。';
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, { signal });

  refreshBtn.addEventListener('click', async () => {
    if (busy || signal?.aborted) return;
    setBusy(true);
    feedback.textContent = '';
    try {
      await refresh();
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, { signal });

  void refresh();
  let pollHandle = null;
  let pollTimer = null;
  if (typeof ctx.interval === 'function') {
    pollHandle = ctx.interval(() => {
      if (!busy && !signal?.aborted) void refresh();
    }, 6000);
  } else {
    pollTimer = setInterval(() => {
      if (!busy && !signal?.aborted) void refresh();
    }, 6000);
    signal?.addEventListener('abort', () => {
      if (pollTimer != null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }, { once: true });
  }

  function dispose() {
    pollHandle?.dispose?.();
    pollHandle = null;
    if (pollTimer != null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  return { refresh, getState: () => lastState, dispose };
}

export default {
  panels: {
    cabin: { mount },
  },
};
