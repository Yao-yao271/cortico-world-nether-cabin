// Coopanion World API v6 entry point for cortico-world-nether-cabin.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CabinServer } from './cabin-server.js';
import { CabinCouncil } from './cabin-council.js';
import { CabinChatPeer } from './cabin-chat-peer.js';
import { CabinChat, chatTools, chatVars } from './cabin-chat.js';
import { stageVisitors } from './cabin-visitors.js';
import { consoleOrigin, inspectLink, requestVisit, returnVisitors } from './cabin-link.js';
import { CabinDesktop } from './cabin-desktop.js';
import { FullscreenRoom } from './fullscreen-room.js';
import { launchCabinWindow } from './cabin-window.js';
import { loopbackHttp } from './loopback-url.js';

export const NETHER_CABIN_ID = 'nether-cabin';

export const NETHER_CABIN_DEFAULTS = Object.freeze({
  enabled: false,
  port: 18426,
  consolePort: 0,
  guestConsolePort: 0,
  councilRole: 'off',
  fullscreenOnVisit: false,
  displayName: '',
  guestName: '小鲸鱼',
  defaultDuo: true,
});

export function loadDescribe() {
  const file = fileURLToPath(new URL('../describe.json', import.meta.url));
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function netherCabinConfigGroup() {
  const prefix = `worlds.${NETHER_CABIN_ID}`;
  return {
    id: `world:${NETHER_CABIN_ID}`,
    owner: `world:${NETHER_CABIN_ID}`,
    schema: {
      type: 'object',
      title: '木头小屋设置',
      description: '配置本地木头小屋服务端口、角色昵称与默认陪伴模式。',
      properties: {
        [`${prefix}.port`]: {
          type: 'integer',
          title: '本地服务端口',
          minimum: 1024,
          maximum: 65535,
          'x-hot': false,
          description: '木头小屋本地页面端口，默认 18426；端口被占用时会自动改用可用端口。',
        },
        [`${prefix}.consolePort`]: {
          type: 'integer', title: '本实例控制台端口', minimum: 0, maximum: 65535, 'x-hot': false,
          description: '填 0 自动读取当前实例。若控制台因占用换了端口，请填本实例的实际端口。',
        },
        [`${prefix}.guestConsolePort`]: {
          type: 'integer', title: '伙伴控制台端口', minimum: 0, maximum: 65535, 'x-hot': false,
          description: '填伙伴的 Coopanion 控制台端口。两端都开启新版木屋后，独立桌面双宠模式会暂时隐藏双方原窗，关门自动归还。模型商量须两端互填。',
        },
        [`${prefix}.councilRole`]: {
          type: 'string', title: '双宠共享木屋与活动商量', enum: ['off','chat-host','chat-guest','host','guest'], 'x-hot': false,
          description: 'off 各管本机。两端互填控制台端口后，选 chat-host 和 chat-guest 即可在两边聊天查看同一木屋和派工。选 host 和 guest，双宠自主玩耍时每次来访会邀请各自主会话商量活动。手动建家也可单独商量。每次最多三轮，会留记录并可能计费。',
        },
        [`${prefix}.fullscreenOnVisit`]: {
          type:'boolean', title:'舞台穿门直达全屏木屋', 'x-hot':true,
          description:'主位使用。支持原窗跟进的舞台送宠进屋后，直接启动独立窗口。Alt+Tab 切走后仍可自主玩耍，已开启的双宠商量可能计费。关闭时沿用原窗跟进，也可从面板选择全屏木屋。',
        },
        [`${prefix}.displayName`]: {
          type: 'string',
          title: '主宠昵称',
          'x-hot': true,
          description: '留空时自动沿用当前桌宠名称。',
        },
        [`${prefix}.guestName`]: {
          type: 'string',
          title: '小伙伴昵称',
          'x-hot': true,
          description: '双宠陪伴模式下的小伙伴显示名称，默认「小鲸鱼」。',
        },
        [`${prefix}.defaultDuo`]: {
          type: 'boolean',
          title: '默认开启双宠陪伴',
          'x-hot': true,
          description: '打开小屋时是否同时出现两位小伙伴，仅检测到一只原生桌宠时先单独进屋，可随时邀请内置伙伴。',
        },
      },
    },
  };
}

function openLoopbackInWindowsBrowser(rawUrl) {
  const safe = loopbackHttp(rawUrl);
  if (!safe || process.platform !== 'win32' || !process.env.SystemRoot) return Promise.resolve(false);
  return new Promise((resolve) => {
    const child = spawn(path.join(process.env.SystemRoot, 'explorer.exe'), [safe.href], {
      windowsHide: true,
      shell: false,
      stdio: 'ignore',
    });
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}

export class NetherCabinWorld {
  id = NETHER_CABIN_ID;
  server = null;
  startingServer = null;
  hostApi = null;
  running = false;
  active = false;
  error = '';
  link = { mode: 'standalone' };
  receipt = null;
  checking = null;
  opening = null;
  nativeVisit = null;
  appWindow = null;
  launching = null;
  groupChoice = null;
  missedChecks = 0;

  constructor(opts = {}) {
    this.council = new CabinCouncil(this);
    this.chatPeer = new CabinChatPeer(this);
    this.chat = new CabinChat(this);
    this.fullscreen = new FullscreenRoom(this,opts.launchFullscreen);
    this.desktop = new CabinDesktop(message => {
      this.error = message;
      this.hostApi?.log?.warn?.(message);
    }, opts.launchDesktop, room => {
      if ((room ?? this.nativeVisit) === this.server?.visit) this.leave();
      this.nativeVisit = null;
    }, this);
    this.opts = {
      cfg: opts.cfg || {},
      demoCouncil: opts.demoCouncil===true,
      dataDir: opts.dataDir || '',
      // The desktop game supplies storage only. It has no parent Coo config,
      // partner port, chat service or desktop ownership to discover.
      localSaveDir: opts.localSaveDir && !opts.dataDir ? path.resolve(opts.localSaveDir) : null,
      botName: opts.botName || '',
      persist: typeof opts.persist === 'function' ? opts.persist : null,
      restart: typeof opts.restart === 'function' ? opts.restart : null,
      openBrowser: typeof opts.openBrowser === 'function' ? opts.openBrowser : openLoopbackInWindowsBrowser,
      launchWindow: opts.launchWindow ?? launchCabinWindow,
      // Keep an injected browser as the default unless the panel explicitly requests an app.
      preferWindow: typeof opts.launchWindow === 'function' || typeof opts.openBrowser !== 'function',
    };
  }

  resolvePort() {
    const raw = this.opts.cfg?.port;
    if (Number.isInteger(raw) && raw >= 0 && raw <= 65535) return raw;
    return NETHER_CABIN_DEFAULTS.port;
  }

  resolveHostName() {
    const cfgName = typeof this.opts.cfg?.displayName === 'string' ? this.opts.cfg.displayName.trim() : '';
    if (cfgName) return cfgName;
    const botName = typeof this.opts.botName === 'string' ? this.opts.botName.trim() : '';
    if (botName) return botName;
    if (this.opts.dataDir) {
      try {
        const cfgFile = path.resolve(this.opts.dataDir, '..', 'config.json');
        if (fs.existsSync(cfgFile)) {
          const parsed = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
          const candidate = parsed?.bot?.name || parsed?.profile?.name || parsed?.name;
          if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
        }
      } catch {
        // Ignore missing/unreadable host config.
      }
    }
    return '猫猫';
  }

  resolveGuestName() {
    const raw = typeof this.opts.cfg?.guestName === 'string' ? this.opts.cfg.guestName.trim() : '';
    return raw || NETHER_CABIN_DEFAULTS.guestName;
  }

  async ensureServer() {
    if (this.council.role==='guest') throw Error('伙伴与主位共用一间木屋，请从聊天发起行动或在主位打开木屋。');
    if (this.server && this.server.actualPort) return this.server;
    if (this.startingServer) return this.startingServer;
    this.startingServer = (async () => {
      const srv = new CabinServer({
        council:this.council,
        port: this.resolvePort(),
        dataDir: this.opts.dataDir || null,
        ...(this.opts.localSaveDir && {
          localGame:true, cabinFile:path.join(this.opts.localSaveDir,'windbell.json'),
          artDir:path.join(this.opts.localSaveDir,'art'),
        }),
        getDefaultDuo: () => this.opts.cfg?.defaultDuo !== false,
        getHostName: () => this.resolveHostName(),
        getGuestName: () => this.resolveGuestName(),
        isActive: () => this.active,
        stageReceipt: () => this.receipt?.nonce,
        getConsolePort: () => this.opts.cfg.consolePort,
        getPartyOptions: () => ({
          partner: this.opts.cfg.guestConsolePort, duo: this.groupChoice,
          ...(this.desktop.owns && { guestOrigin:this.desktop.guest }),
        }),
        onEnter: () => this.enter(),
        onAttach: async visit => {
          await this.attachWindow(visit);
          this.chat.attached(srv,visit);
        },
        onLeave: () => this.leave(this.fullscreen.session?.request),
        fullscreen: () => this.fullscreen.session,
        desktopStatus: () => this.desktopStatus(),
        desktopAction: (action, id, guest) => this.desktopAction(action, id, guest),
        log: (msg) => this.hostApi?.log?.warn?.(msg),
      });
      await srv.start();
      this.server = srv;
      this.running = true;
      this.error = '';
      return srv;
    })();
    try {
      return await this.startingServer;
    } finally {
      this.startingServer = null;
    }
  }

  status() {
    const summary = this.server?.summary() || { blocks: 0, maxBlocks: 240, blueprints: 0, supplyMode: 'creative' };
    return {
      ok: true,
      active: this.active,
      running: this.running,
      ...(this.server?.actualPort && { stageRoom: 1 }),
      ...((this.link.embedded || this.receipt?.embedded) && { embedded:true }),
      openUrl: this.server?.openUrl() || null,
      port: this.server?.actualPort || null,
      blocks: summary.blocks,
      maxBlocks: summary.maxBlocks,
      blueprints: summary.blueprints,
      supplyMode: summary.supplyMode,
      ...this.desktopStatus(),
      ...this.desktop.pair.status(),
      visitors: this.active ? (this.server?.party?.guest || this.desktop.pair.offer?.accepted ? 2 : 1) : 0,
      councilRole: this.council.role,
      sharedChatOnly: this.council.chatOnly,
      arcadeInvite: !!this.server?.arcadeInvite,
      canInviteArcade: !!this.server?.canInviteArcade(),
      // No dialogue or invitation identifiers are exposed to the panel.
      lastBallot: this.council.turn.lastSource ?? null,
      fullscreenAvailable: this.council.role !== 'guest' && this.fullscreen.available,
      fullscreenOpen: !!this.fullscreen.session,
      fullscreenOnVisit: this.opts.cfg.fullscreenOnVisit === true,
      roomAttached: !!this.server?.attached,
      error: this.error,
    };
  }

  desktopStatus() {
    const mode = this.receipt ? 'linked' : this.link.mode;
    return {
      mode, stowOwner: mode === 'standalone' ? 'nether' : mode === 'waiting' ? null : 'twilight',
      desktopOpen: this.desktop.open, desktopAvailable: this.desktop.available,
      desktopRoom: this.desktop.roomVisit !== null,
      stowed: this.desktop.stowed, pendingRestore: this.desktop.pending,
      stageStowed: !!this.link.stowed, active: this.active, duo: this.groupChoice,
    };
  }

  async refreshLink() {
    const server = this.server;
    if (!server) return { mode: 'waiting' };
    if (this.checking) return this.checking;
    const check = (async () => {
      let link;
      try {
        link = await inspectLink(consoleOrigin(this.opts.dataDir, this.opts.cfg.consolePort), server.actualPort, this.desktop.pair.instance);
      } catch {
        // A missing response is not proof that a second desktop can safely take ownership.
        link = { mode: 'waiting' };
      }
      if (this.server !== server) return { mode: 'waiting' };
      this.link = link;
      this.missedChecks = link.mode === 'waiting' ? this.missedChecks + 1 : 0;
      if (link.mode !== 'standalone' && (link.mode !== 'waiting' || this.missedChecks >= 3) &&
          (this.desktop.owns || this.desktop.stowed)) {
        void this.desktop.stop().catch(err => { this.error = err.message; });
      }
      return link;
    })();
    this.checking = check;
    try { return await check; }
    finally { if (check === this.checking) this.checking = null; }
  }

  async checkDesktop() {
    const desk = this.desktop;
    if (this.monitoring) return;
    this.monitoring = true;
    try {
      if (desk.owns || desk.stowed || desk.pending) await this.refreshLink();
      await desk.pair.watch();
      if (desk.pending && this.link.mode !== 'waiting') {
        await desk.run(() => desk.pending && desk.restore());
        if (!desk.pending) this.error = '';
      }
    } catch (err) { this.error = err.message; }
    finally { this.monitoring = false; }
  }

  async attachWindow(visit) {
    // A fast renderer can attach during the app launcher's startup check.
    if (this.launching && !this.appWindow) await this.launching;
    if (this.receipt || this.desktop.open || this.link.mode !== 'standalone' || !this.link.native ||
        (this.fullscreen.session?.visit !== visit && this.appWindow?.visit !== visit)) return;
    const server = this.server;
    try {
      await this.desktop.attachRoom(server, visit);
    } catch (err) {
      if (server === this.server && server.visit === visit) {
        this.error = err.message;
        this.leave();
      }
      throw err;
    }
  }

  async desktopAction(action, id, guest) {
    const groupChange = action === 'duo' || action === 'solo';
    if ((id || this.desktop.open) && this.desktop.windowId !== id && !(groupChange && !id && this.active)) {
      throw Error('请在当前桌面地狱门操作。');
    }
    if (action === 'ready' && id && this.desktop.windowId === id) {
      this.desktop.guest = guest;
      this.desktop.ready = true;
      // Keep the overlay empty until both original windows have acknowledged hide.
      if (guest !== undefined) await this.desktop.queue;
    } else if (groupChange && !this.receipt && this.link.mode === 'standalone') {
      if (this.desktop.owns) await this.desktop.group(action === 'duo');
      this.groupChoice = action === 'duo';
    } else if (action === 'recall') {
      this.desktop.stowed = false;
    } else if (action === 'stow') {
      const link = await this.refreshLink();
      if (link.mode !== 'standalone' || this.receipt || this.active || (id && id !== this.desktop.windowId)) {
        throw Error('当前不能收容，请检查舞台和木屋状态。');
      }
      this.desktop.stowed = true;
    } else if (action === 'inside' && id && this.desktop.ready) {
      const link = await this.refreshLink();
      if (link.mode!=='standalone' || this.active || this.receipt || this.desktop.stowed ||
          !this.desktop.ready || this.desktop.windowId!==id) throw Error('桌面状态已改变，请重试。');
      this.active = true;
      this.server.setActive(true);
      this.nativeVisit = this.server.visit;
      return { ...this.desktopStatus(), visit:this.nativeVisit };
    } else if (action === 'enter' && this.desktop.open && id === this.desktop.windowId) {
      if (this.desktop.stowed) throw Error('请先唤回桌宠。');
      const opened = await this.open({ requireWindow: true });
      if (!opened.opened) throw Error('未能打开木屋，请从控制台进入。');
    } else throw Error('未知桌面操作。');
    return this.desktopStatus();
  }

  async enter(request,chat=false) {
    const server = await this.ensureServer();
    const visit = server.visit;
    // The visit request re-enters this panel while requestVisit is still waiting.
    if (request?.source === 'duo-stage' && request.version === 1) {
      if (typeof request.visitNonce !== 'string' || !request.visitNonce || request.visitNonce.length > 128) {
        return { ok: false, reason: '缺少舞台来访凭据。' };
      }
      if (this.receipt?.nonce === request.visitNonce) return this.status();
      if (this.active) return { ok: false, reason: '请先结束本轮木屋互动。' };
      let origin;
      try { origin = consoleOrigin(this.opts.dataDir, this.opts.cfg.consolePort); } catch { /* offline */ }
      let party;
      const started=performance.now();
      try { party = await stageVisitors(origin, request); }
      catch (err) { return { ok: false, reason: err.message }; }
      if (origin && !party && this.link.mode === 'linked') return { ok: false, reason: '舞台来访已失效。' };
      const matched = party?.visitNonce === request.visitNonce;
      // Duo Stage 0.6.x sends the drop to its figure frame and calls enter in
      // the same turn. A loopback reply can beat the next pose, so the stage
      // still sees "drag" and recalls both visitors. Its v1 handoff has no
      // pose acknowledgement. Count the visitor lookup toward this short grace
      // period and keep the normal receipt checks after it.
      if (matched && request.stageRoom === 1 && !this.opening) {
        const remaining = 90 - (performance.now() - started);
        if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      }
      if (server !== this.server || server.visit !== visit) return { ok: false, reason: '木屋访问已变更。' };
      if (this.receipt) return { ok: false, reason: '本轮串门尚未结束。' };
      // The companion controller can finish booting after this World. A
      // matched party is stronger evidence than the cached start-up mode.
      this.receipt = { origin, nonce: request.visitNonce, hostVisit: matched && !request.party,
        embedded: !!this.link.embedded || (matched && request.stageRoom === 1) };
      this.active = true;
      server.setActive(true, party);
      if (this.desktop.open || this.desktop.stowed) void this.desktop.stop().catch(err => { this.error = err.message; });
      // Return the stage handoff immediately. Its local RPC has a short timeout.
      // A panel-initiated visit already has an explicit window choice.
      if (!this.opening && matched && !request.party && request.stageRoom === 1 &&
          this.opts.cfg.fullscreenOnVisit === true && this.fullscreen.available) {
        const receipt = this.receipt;
        setImmediate(() => {
          if (this.receipt !== receipt || server !== this.server || server.attached) return;
          void this.fullscreen.open().catch(err => { this.error = err.message; });
        });
      }
      return this.status();
    }
    if (this.desktop.pair.loan) throw Error('桌宠正在伙伴的地狱门，请从伙伴那边进入木屋。');
    if (this.active) return this.status();
    if (this.opening) return this.opening;
    const opening = (async () => {
      const link = await this.refreshLink();
      if (server !== this.server || server.visit !== visit) return this.status();
      if (chat && (!['standalone','linked'].includes(link.mode) || link.stowed || this.desktop.stowed ||
          this.desktop.pair.loan || this.chat.stopped)) throw Error('聊天进屋时桌面状态已变化。');
      if (link.mode === 'linked') {
        const embedded = await requestVisit(link);
        if (!this.receipt || server !== this.server) throw Error('本实例没有接到舞台来访，请检查主位木屋。');
        if (embedded) this.receipt.embedded = true;
      } else {
        this.active = true;
        this.desktop.stowed = false;
        server.setActive(true);
      }
      return this.status();
    })();
    this.opening = opening;
    try { return await opening; }
    finally { if (this.opening === opening) this.opening = null; }
  }

  leave(request) {
    const receipt = this.receipt;
    if (request?.visitNonce && request.visitNonce !== receipt?.nonce) return this.status();
    this.chat.cancel();
    this.fullscreen.finish();
    this.desktop.detachRoom();
    if (this.appWindow) {
      const { child } = this.appWindow;
      this.appWindow = null;
      // The isolated app owns this visit only. Allow the final HTTP reply to drain.
      setTimeout(() => { if (child.exitCode==null && !child.killed) child.kill?.(); }, 300).unref();
    }
    this.receipt = null;
    this.nativeVisit = null;
    this.active = false;
    this.server?.setActive(false);
    if (!request?.visitNonce && receipt?.nonce && receipt.origin && (receipt.hostVisit || this.link.mode === 'linked')) {
      void returnVisitors(receipt.origin, receipt.nonce).catch(() => {}); // Watcher also observes the lamp.
    }
    return this.status();
  }

  async open(opts = {}) {
    const wide = opts?.fullscreen === true && opts.launch !== false;
    if (wide && !this.fullscreen.available) throw Error('此电脑未找到全屏窗口，请改用普通进屋。');
    if (wide && this.desktop.stowed) throw Error('请先从地狱门唤回桌宠。');
    if (wide && !this.active) {
      await this.ensureServer();
      const link = await this.refreshLink();
      if (link.mode === 'guest') throw Error('请从舞台主位打开全屏木屋。');
      if (link.mode === 'waiting') throw Error('正在确认舞台状态，请稍后再试。');
    }
    const state = await this.enter(undefined,opts?.chat===true);
    if (wide) return this.fullscreen.open();
    if (this.fullscreen.session) return { ...state, opened:false, view:'fullscreen' };
    const openUrl = state.openUrl;
    if (state.embedded || opts?.launch === false || !loopbackHttp(openUrl)) return { ...state, opened:false };
    if (this.launching) return this.launching;
    const server = this.server, visit = server.visit;
    if (opts?.window !== false && (this.nativeVisit===visit || this.appWindow?.visit===visit ||
        (this.receipt && server.attached))) {
      return { ...state, opened:true, view:'existing' };
    }
    const current = () => server===this.server && visit===server.visit && this.active;
    const launch = (async () => {
      let opened = false, view;
      try {
        if ((opts?.window ?? this.opts.preferWindow) === true) {
          let child;
          try { child = await this.opts.launchWindow(openUrl); } catch { /* Fall back to the browser. */ }
          if (child && current()) {
            this.appWindow = {child,visit};
            child.once?.('exit', () => {
              if (child!==this.appWindow?.child) return;
              this.appWindow = null;
              // Let the renderer's final keepalive save win a close race.
              setTimeout(() => { if (current() && !this.appWindow) this.leave(); }, 500).unref();
            });
            opened = true;
            view = 'window';
          } else if (child) child.kill?.();
        }
        if (!opened && current()) {
          opened = Boolean(await this.opts.openBrowser(openUrl));
          if (opened) view = 'browser';
        }
        return { ...this.status(), opened, view };
      } finally {
        if (!opened && opts?.requireWindow && current()) this.leave();
      }
    })();
    this.launching = launch;
    try { return await launch; }
    finally { if (this.launching===launch) this.launching = null; }
  }

  runCabinChat(command,signal) {
    return this.chat.run(command,signal);
  }

  envPromptVars() {
    return chatVars(this);
  }

  tools() {
    return chatTools(this,NETHER_CABIN.describe.tools);
  }

  outputTap() {
    // The host takes a snapshot of taps before delivering a batch. A new
    // invitation can arrive between rounds of that same batch.
    if (this.running && this.council.role!=='off' && !this.council.chatOnly) {
      return this.council.turn.outputTap();
    }
  }

  onEventsSettled(events, status) {
    this.council.turn.settled(events,status);
  }

  webUi() {
    const info = this.status();
    const lampState = this.error ? 'error' : this.active ? 'online' : 'offline';
    const lampHint = this.error
      || (this.active ? '桌宠正在木头小屋玩耍中。' : '木头小屋已就绪，随时可以进入搭房子。');
    return {
      label: '地狱门 · 木头小屋',
      lamps: [{ label: '木头小屋', state: lampState, hint: lampHint }],
      badges: [
        { label: '状态', value: this.active ? '在屋里' : '待机', tone: this.active ? 'on' : 'off' },
        { label: '方块', value: `${info.blocks} / ${info.maxBlocks}`, tone: 'plain' },
        { label: '蓝图', value: `${info.blueprints} 套`, tone: 'plain' },
      ],
      links: info.openUrl && !info.embedded && !info.fullscreenOpen ? [{ label: '打开木头小屋', href: info.openUrl }] : [],
      panels: [{
        id: 'cabin',
        title: '木头小屋',
        description: '独立像素风木头小屋沙盒：打开小屋、查看搭建进度与切换在屋状态。',
        getMethods: ['status'],
      }],
      config: [netherCabinConfigGroup()],
      promptDocs: [{
        key:'worlds.nether-cabin.envPrompt', title:'地狱门 · 木头小屋', role:'envPrompt',
        description:'聊天中的木屋近况、物资、工具与行动约定。',
        path:fileURLToPath(new URL('../ENV_PROMPT.md',import.meta.url)),
        vars:[
          {name:'cabin.role',description:'本机、主位或共享木屋伙伴'},
          {name:'cabin.state',description:'房间与存档近况，不含会话或身份信息'},
        ],
      }],
      invoke: async (panel, method, args) => {
        if (panel !== 'cabin') throw new Error('未知木头小屋面板。');
        if (['chatReady','chatRun','chatClaim','chatCancel'].includes(method)) {
          return this.chatPeer.panel(method,args?.[0]);
        }
        if (method === 'lendDesktop' || method === 'returnDesktop') {
          return this.desktop.pair.panel(method, args?.[0]);
        }
        if (['councilID','councilReady','councilClaim','councilInvite','councilCancel'].includes(method)) {
          return this.council.panel(method,args?.[0]);
        }
        if (this.council.role==='guest') {
          return ['status','refresh'].includes(method) ? this.status():{ok:false,reason:'请从主位打开木屋。'};
        }
        if (method === 'status') return this.status();
        if (method === 'arcadeInvite') {
          if (!this.server || !Array.isArray(args) || args.length!==1 || typeof args[0]!=='boolean' ||
              this.council.role!=='host' || this.council.chatOnly) {
            return {ok:false,reason:'请在开启双宠商量的主位预约。'};
          }
          if (args[0] && !this.server.canInviteArcade()) {
            return {ok:false,reason:'请先开启自主玩耍和客厅自主相约，离开木屋后再预约。'};
          }
          this.server.arcadeInvite=args[0];
          return this.status();
        }
        if (method === 'enter') return this.enter(args?.[0]);
        if (method === 'leave') return this.fullscreen.recall(args?.[0]);
        if (method === 'refresh') {
          await this.refreshLink();
          return this.status();
        }
        if (method === 'openDesktop') {
          const server = await this.ensureServer();
          if ((await this.refreshLink()).mode !== 'standalone') throw Error('请从双宠舞台使用地狱门。');
          await this.desktop.start(server.openUrl(), () => this.refreshLink(),
            this.groupChoice ?? (this.opts.cfg.defaultDuo !== false));
          this.error = '';
          return this.status();
        }
        if (method === 'closeDesktop') {
          if (this.desktop.pair.loan) throw Error('请从发起端关闭地狱门。');
          await this.desktop.stop();
          this.error = '';
          return this.status();
        }
        if (method === 'recall') {
          this.desktop.stowed = false;
          return this.status();
        }
        if (method === 'open') return this.open(args?.[0]);
        throw new Error('未知木头小屋面板操作。');
      },
    };
  }

  async start(host) {
    this.hostApi = host || null;
    if (this.opts.cfg?.enabled === false) {
      this.running = false;
      this.active = false;
      return;
    }
    try {
      this.chat.start();
      clearInterval(this.monitor);
      this.monitor = setInterval(() => void this.checkDesktop(), 4500);
      this.monitor.unref?.();
      if (this.council.role==='guest') {
        this.running=true;
        return;
      }
      const srv = await this.ensureServer();
      // The console may still be starting when this World is mounted.
      void this.refreshLink();
      this.hostApi?.log?.info?.(`地狱门 · 木头小屋已启动：${srv.openUrl()}`);
    } catch (err) {
      clearInterval(this.monitor);
      this.error = err instanceof Error ? err.message : '木头小屋启动失败。';
      this.running = false;
      throw err;
    }
  }

  async stop() {
    this.chat.stop();
    this.chatPeer.stop();
    this.council.cancel();
    if (this.startingServer) {
      try { await this.startingServer; } catch { /* ignore start failure during stop */ }
    }
    clearInterval(this.monitor);
    if (this.active) await this.fullscreen.recall();
    this.launching = null;
    const srv = this.server;
    // The local status route must still identify the original World during restore.
    this.desktop.pair.loan = null;
    await this.desktop.stop().catch(err => this.hostApi?.log?.warn?.(err.message));
    this.server = null;
    this.checking = this.opening = null;
    this.groupChoice = null;
    this.missedChecks = 0;
    this.link = { mode: 'standalone' };
    if (srv) await srv.stop();
    this.active = false;
    this.running = false;
    this.error = '';
    this.hostApi = null;
  }
}

export const NETHER_CABIN = {
  id: NETHER_CABIN_ID,
  label: '地狱门 · 木头小屋',
  defaults: () => structuredClone(NETHER_CABIN_DEFAULTS),
  create: (ctx = {}) => new NetherCabinWorld({
    demoCouncil: ctx.demoCouncil,
    cfg: ctx.cfg,
    dataDir: ctx.dataDir,
    botName: ctx.botName,
    persist: ctx.persist,
    restart: ctx.restart,
    openBrowser: ctx.openBrowser,
    launchWindow: ctx.launchWindow,
    launchFullscreen: ctx.launchFullscreen,
    launchDesktop: ctx.launchDesktop,
  }),
  describe: loadDescribe(),
};

export default NETHER_CABIN;
