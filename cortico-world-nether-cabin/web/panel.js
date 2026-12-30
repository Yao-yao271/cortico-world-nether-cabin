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
  const subtitle = h('p', 'nc-subtitle', '正在确认本机舞台状态…');

  const actions = h('div', 'nc-actions');
  const wideBtn = makeBtn('全屏木屋', 'nc-primary');
  wideBtn.hidden = true;
  const openBtn = makeBtn('打开木头小屋');
  const browserBtn = makeBtn('浏览器打开');
  const desktopBtn = makeBtn('开启桌面地狱门');
  const recallBtn = makeBtn('唤回桌宠');
  const arcadeBtn = makeBtn('下次约游戏厅');
  arcadeBtn.hidden = true;
  desktopBtn.hidden = recallBtn.hidden = true;
  const leaveBtn = makeBtn('叫回桌宠');
  leaveBtn.hidden = true;
  const refreshBtn = makeBtn('刷新状态');
  actions.append(wideBtn, openBtn, arcadeBtn, browserBtn, leaveBtn, desktopBtn, recallBtn, refreshBtn);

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

  function wideBlocked(state) {
    return !state?.fullscreenOpen && (!state?.fullscreenAvailable || state.stageStowed || state.stowed ||
      state.desktopBorrowed || state.roomAttached || ['waiting','guest'].includes(state.mode) || state.councilRole==='guest');
  }

  function setBusy(next) {
    busy = next;
    wideBtn.disabled = busy || wideBlocked(lastState);
    openBtn.disabled = browserBtn.disabled = next || Boolean(lastState?.desktopBorrowed || lastState?.stageStowed) || lastState?.councilRole==='guest';
    desktopBtn.disabled = recallBtn.disabled = next;
    arcadeBtn.disabled = next || !(lastState?.canInviteArcade || lastState?.arcadeInvite);
    leaveBtn.disabled = next;
    refreshBtn.disabled = next;
  }

  function render(state) {
    lastState = state;
    const active = Boolean(state?.active);
    container.dataset.active = String(active);
    const partner=state?.councilRole==='guest';
    const invited=state.arcadeInvite===true;
    arcadeBtn.hidden=state.councilRole!=='host' || state.sharedChatOnly || state.desktopBorrowed || active;
    arcadeBtn.disabled=busy || !(invited || state.canInviteArcade);
    arcadeBtn.textContent=invited?'取消游戏厅邀约':'下次约游戏厅';
    arcadeBtn.setAttribute('aria-pressed',String(invited));
    arcadeBtn.title=invited?'取消后，下次双人进屋照常自由商量。':state.canInviteArcade?
      '只约下一次双人进屋。她们会用自己的聊天模型商量机台，可能计费。':'请先开启自主玩耍和客厅自主相约。';
    const wide=!!state.fullscreenOpen;
    wideBtn.hidden=partner || (!wide && (!state.fullscreenAvailable || state.mode==='guest'));
    wideBtn.disabled=busy || wideBlocked(state);
    wideBtn.textContent=wide ? '切回全屏木屋' : '全屏木屋';
    wideBtn.title=state.roomAttached && !wide ? '请先从当前房间回程，再开全屏木屋。' :
      '独立窗口，Alt+Tab 切走后继续自主玩耍，失焦自动静音。';
    openBtn.hidden=browserBtn.hidden=partner;
    if (state.desktopBorrowed) {
      wideBtn.hidden = desktopBtn.hidden = recallBtn.hidden = leaveBtn.hidden = true;
      openBtn.hidden = browserBtn.hidden = true;
      badge.textContent = '伙伴的地狱门';
      subtitle.textContent = '它正和伙伴一起玩。在发起端切到单宠或关闭桌面地狱门，就会自动归还。';
      statusText.textContent = '双宠同行中';
      valUrl.textContent = '请从伙伴那边进入';
      valUrl.removeAttribute('href');
      return;
    }
    if (partner) {
      desktopBtn.hidden=recallBtn.hidden=leaveBtn.hidden=true;
      badge.textContent='共享木屋 · 伙伴';
      subtitle.textContent='在这里聊天也能查进度、进屋和派工。请将两边的伙伴端口互相指向对方的控制台。';
      statusText.textContent=state.sharedChatOnly?'只共享木屋，不额外发起模型商量。':'进门和建家邀请会进入当前角色的主会话，留下记录并可能计费。';
      valUrl.textContent='请从主位进入';
      valUrl.removeAttribute('href');
      return;
    }
    const mode = state?.mode || 'waiting';
    badge.textContent = ({ linked: '双宠舞台联动', twilight: '暮色传送门', standalone: '独立木屋',
      waiting: '等待控制台', guest: '舞台副位' })[mode];
    subtitle.textContent = ({
      linked: state.embedded
        ? '先让桌宠穿门，再点桌面上的地狱门跟进。收容和唤回由暮色传送门负责。'
        : '在桌面点地狱门，或从这里带在线的桌宠一起进屋。收容和唤回由暮色传送门负责。',
      twilight: '检测到旧版双宠舞台。请从暮色传送门选择木屋。这里直接打开只作独立游玩。',
      standalone: state.desktopAvailable
        ? '右键点门可切换单双宠。双宠同行时暂时隐藏两只原窗，切回单宠归还伙伴，关门后各自恢复。'
        : '可以从独立窗口或浏览器进屋，选伙伴、搭房子或一起休息。',
      guest: '当前为舞台副位。请从主位舞台发起串门，这里可以单独游玩。',
      waiting: '尚未核对当前实例，暂停桌面接管。可以独立进屋，或检查设置里的控制台端口。',
    })[mode];
    if (wide) {
      subtitle.textContent='按 Alt+Tab 或点任务栏切回同一间木屋。切走后自动静音，自主玩耍和建家会继续。点「叫回桌宠」结束这次进屋。';
    } else if (!wideBtn.hidden) {
      if (state.mode==='linked' && state.embedded && state.fullscreenOnVisit) {
        subtitle.textContent='舞台穿门会直接打开全屏木屋。右键地狱门召回，收容由暮色传送门负责。';
      }
      subtitle.textContent+=' 全屏木屋支持 Alt+Tab 切换，切走也能继续玩。';
    }
    if (state.councilRole==='host') subtitle.textContent+=state.sharedChatOnly
      ? ' 两端可在聊天中派工，不额外发起模型商量。':' 双宠商量已开启。双宠自主玩耍时每次来访会邀请各自主会话商量，可能计费。';
    if (invited) subtitle.textContent+=' 已约好下次双人进屋去星灯游戏厅，机台由她们商量决定。';
    desktopBtn.hidden = !(state.desktopOpen || state.pendingRestore || (mode === 'standalone' && state.desktopAvailable));
    desktopBtn.textContent = state.desktopOpen ? '关闭桌面地狱门' : state.pendingRestore ? '恢复原生桌宠' : '开启桌面地狱门';
    recallBtn.hidden = !state.stowed || mode !== 'standalone';
    openBtn.disabled = browserBtn.disabled = busy || state.stageStowed;
    browserBtn.hidden = !!state.embedded || wide;
    openBtn.hidden = wide;
    if (wide || state.desktopRoom) desktopBtn.hidden = true;
    openBtn.textContent = active ? (state.embedded ? '查看进屋提示' : '回到木屋')
      : mode === 'linked' ? '带桌宠进屋' : '打开木头小屋';
    statusText.textContent = state?.error
      ? `异常：${state.error}`
      : state.stageStowed ? '请先从暮色传送门唤回桌宠'
      : state.stowed ? '桌宠已在地狱门休息'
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

    if (state.embedded || wide) {
      valUrl.textContent = wide ? '全屏木屋 · Alt+Tab' : '桌面地狱门';
      valUrl.removeAttribute('href');
      valUrl.setAttribute('aria-disabled', 'true');
    } else if (state?.openUrl) {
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
      const state = await ctx.invoke('refresh', []);
      if (!signal?.aborted) render(state);
    } catch (err) {
      if (!signal?.aborted) {
        feedback.textContent = err?.message || '读取木头小屋状态失败。';
      }
    }
  }

  async function openRoom(useWindow, fullscreen = false) {
    if (busy || signal?.aborted) return;
    setBusy(true);
    feedback.textContent = '正在打开木头小屋…';
    try {
      const win = root.ownerDocument?.defaultView;
      const fromStage = !!lastState?.embedded;
      const state = await ctx.invoke('open', [fullscreen ? {fullscreen:true} :
        fromStage ? { launch:false } : { window:useWindow }]);
      if (signal?.aborted) return;
      render(state);
      if (fullscreen || state.fullscreenOpen) {
        feedback.textContent = !state.fullscreenOpen ? '已结束本次进屋。'
          : state.reused && !state.focused ? '木屋仍在运行。请用 Alt+Tab 或点任务栏切换。'
          : state.reused ? '已切回原来的木屋。'
          : '全屏木屋已打开。点「切回工作」可以让桌宠留在屋里。';
        void ctx.refresh?.().catch(() => {});
        return;
      }
      if (state.embedded || fromStage) {
        feedback.textContent = state.embedded
          ? '桌宠已经进屋。点桌面上的地狱门就能跟进。'
          : '舞台连接已变化，请刷新后再试。';
        void ctx.refresh?.().catch(() => {});
        return;
      }
      if (state?.openUrl && !state.opened && win?.open) {
        win.open(state.openUrl, '_blank', 'noopener,noreferrer');
      }
      feedback.textContent = state.view === 'existing' ? '木屋已经打开，请切回原窗口。'
        : state.view === 'window' ? '已打开独立木屋窗口。'
        : state.opened ? '已在浏览器打开木屋。' : '如果未打开木屋，请点击下方本地运行地址。';
      void ctx.refresh?.().catch(() => {});
    } catch (err) {
      if (!signal?.aborted) feedback.textContent = err?.message || '打开木头小屋失败。';
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  openBtn.addEventListener('click', () => openRoom(true), { signal });
  wideBtn.addEventListener('click', () => openRoom(true, true), { signal });
  browserBtn.addEventListener('click', () => openRoom(false), { signal });

  arcadeBtn.addEventListener('click', async () => {
    if (busy || signal?.aborted) return;
    setBusy(true);
    try {
      const state=await ctx.invoke('arcadeInvite',[!lastState?.arcadeInvite]);
      if (signal?.aborted) return;
      if (!state?.ok) throw Error(state?.reason || '游戏厅邀约未能保存。');
      render(state);
      feedback.textContent=state.arcadeInvite
        ? '下次两只一起进屋就会相约游戏厅。只约这一次，重启后清除。'
        : '已取消，下次照常自由商量。';
    } catch (err) {
      if (!signal?.aborted) feedback.textContent=err.message;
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

  async function changeDesktop(method) {
    if (busy || signal?.aborted) return;
    setBusy(true);
    feedback.textContent = method === 'openDesktop' ? '正在等待桌面地狱门就绪…' : '';
    try {
      const state = await ctx.invoke(method, []);
      if (signal?.aborted) return;
      render(state);
      feedback.textContent = state.pendingRestore ? '正在等待原窗恢复。' :
        state.desktopOpen ? '桌面地狱门已开启。' : '桌面已恢复。';
    } catch (err) {
      if (!signal?.aborted) feedback.textContent = err.message;
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  desktopBtn.addEventListener('click', () => changeDesktop(
    lastState?.desktopOpen || lastState?.pendingRestore ? 'closeDesktop' : 'openDesktop'), { signal });
  recallBtn.addEventListener('click', () => changeDesktop('recall'), { signal });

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
