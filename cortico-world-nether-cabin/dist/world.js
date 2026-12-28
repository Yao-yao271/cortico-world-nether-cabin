// Coopanion World API v6 entry point for cortico-world-nether-cabin.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CabinServer } from './cabin-server.js';
import { stageVisitors } from './cabin-visitors.js';
import { loopbackHttp } from './loopback-url.js';

export const NETHER_CABIN_ID = 'nether-cabin';

export const NETHER_CABIN_DEFAULTS = Object.freeze({
  enabled: false,
  port: 18426,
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
          description: '打开小屋时是否同时出现两位小伙伴，也可在页面右上角随时切换单/双宠。',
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

  constructor(opts = {}) {
    this.opts = {
      cfg: opts.cfg || {},
      dataDir: opts.dataDir || '',
      botName: opts.botName || '',
      persist: typeof opts.persist === 'function' ? opts.persist : null,
      restart: typeof opts.restart === 'function' ? opts.restart : null,
      openBrowser: typeof opts.openBrowser === 'function' ? opts.openBrowser : openLoopbackInWindowsBrowser,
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
    if (this.server && this.server.actualPort) return this.server;
    if (this.startingServer) return this.startingServer;
    this.startingServer = (async () => {
      const srv = new CabinServer({
        port: this.resolvePort(),
        dataDir: this.opts.dataDir || null,
        getDefaultDuo: () => this.opts.cfg?.defaultDuo !== false,
        getHostName: () => this.resolveHostName(),
        getGuestName: () => this.resolveGuestName(),
        isActive: () => this.active,
        onEnter: () => { this.active = true; },
        onLeave: () => { this.active = false; },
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
      openUrl: this.server?.openUrl() || null,
      port: this.server?.actualPort || null,
      blocks: summary.blocks,
      maxBlocks: summary.maxBlocks,
      blueprints: summary.blueprints,
      supplyMode: summary.supplyMode,
      error: this.error,
    };
  }

  async enter(request) {
    const server = await this.ensureServer();
    const visit = server.visit;
    const party = request?.source === 'duo-stage' && request.version === 1
      ? await stageVisitors(this.opts.dataDir) : null;
    if (server !== this.server || server.visit !== visit) return this.status();
    this.active = true;
    server.setActive(true, party);
    return { ...this.status(), ...(party && { visitors: party.guest ? 2 : 1 }) };
  }

  leave() {
    this.active = false;
    this.server?.setActive(false);
    return this.status();
  }

  async open(opts = {}) {
    await this.enter();
    const openUrl = this.server?.openUrl() || null;
    const shouldLaunch = opts?.launch !== false;
    let opened = false;
    if (shouldLaunch && openUrl && loopbackHttp(openUrl)) {
      opened = Boolean(await this.opts.openBrowser(openUrl));
    }
    return { ...this.status(), opened };
  }

  envPromptVars() {
    return null;
  }

  tools() {
    return [];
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
      links: info.openUrl ? [{ label: '打开木头小屋', href: info.openUrl }] : [],
      panels: [{
        id: 'cabin',
        title: '木头小屋',
        description: '独立像素风木头小屋沙盒：打开小屋、查看搭建进度与切换在屋状态。',
        getMethods: ['status'],
      }],
      config: [netherCabinConfigGroup()],
      invoke: async (panel, method, args) => {
        if (panel !== 'cabin') throw new Error('未知木头小屋面板。');
        if (method === 'status') return this.status();
        if (method === 'enter') return this.enter(args?.[0]);
        if (method === 'leave') return this.leave();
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
      const srv = await this.ensureServer();
      this.hostApi?.log?.info?.(`地狱门 · 木头小屋已启动：${srv.openUrl()}`);
    } catch (err) {
      this.error = err instanceof Error ? err.message : '木头小屋启动失败。';
      this.running = false;
      throw err;
    }
  }

  async stop() {
    if (this.startingServer) {
      try { await this.startingServer; } catch { /* ignore start failure during stop */ }
    }
    const srv = this.server;
    this.server = null;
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
    cfg: ctx.cfg,
    dataDir: ctx.dataDir,
    botName: ctx.botName,
    persist: ctx.persist,
    restart: ctx.restart,
    openBrowser: ctx.openBrowser,
  }),
  describe: loadDescribe(),
};

export default NETHER_CABIN;
