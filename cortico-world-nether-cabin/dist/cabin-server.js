// Standalone loopback HTTP server for the Wooden Cabin sandbox world.
// Uses Node.js built-ins only; enforces loopback host/origin checks and per-session token auth.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readCabin, editCabin, CABIN_BYTES } from './cabin-state.js';
import { visitorsMeta } from './cabin-visitors.js';
import { CabinCommands } from './cabin-commands.js';
import { isOuting, OUTINGS } from '../web/cabin-outings.js';
import { ARCADE, isArcade } from '../web/cabin-parlor-data.js';
import {
  CUSTOM_ART_SLOTS,
  CUSTOM_ART_LABELS,
  isCustomArtSlot,
  customArtMaxBytes,
  customArtUrl,
  detectImageFormat,
} from '../web/custom-art.js';

// Windows may allocate a dynamic port that Chromium or Node fetch refuses.
const BLOCKED_PORTS = new Set([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566,
  6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);

const DEFAULT_WEB_DIR = fileURLToPath(new URL('../web', import.meta.url));
const DEFAULT_ASSETS_DIR = fileURLToPath(new URL('../assets', import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

const ART_EXTS = ['.png', '.jpg', '.webp', '.gif'];

class RequestTooLarge extends Error {}

function isLoopbackHost(hostHeader, port) {
  if (typeof hostHeader !== 'string' || !hostHeader) return false;
  const h = hostHeader.trim().toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === `[::1]:${port}`;
}

function isAllowedOrigin(origin, port) {
  if (!origin) return true;
  if (typeof origin !== 'string') return false;
  const o = origin.trim().toLowerCase();
  return o === `http://127.0.0.1:${port}` || o === `http://localhost:${port}` || o === `http://[::1]:${port}`;
}

function safeJoin(rootDir, relPath) {
  if (!rootDir || typeof relPath !== 'string' || relPath.includes('\0') || relPath.includes('\\')) return null;
  let rootReal;
  try {
    rootReal = fs.realpathSync(rootDir);
  } catch {
    return null;
  }
  const clean = relPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootReal, clean);
  if (candidate !== rootReal && !candidate.startsWith(rootReal + path.sep)) return null;
  try {
    const full = fs.realpathSync(candidate);
    return full === rootReal || full.startsWith(rootReal + path.sep) ? full : null;
  } catch {
    return null;
  }
}

function readRawBody(req, maxBytes) {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) {
    req.resume();
    return Promise.reject(new RequestTooLarge());
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const onData = (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        chunks.length = 0;
        req.off('data', onData);
        req.resume();
        reject(new RequestTooLarge());
        return;
      }
      chunks.push(chunk);
    };
    req.on('data', onData);
    req.once('end', () => resolve(Buffer.concat(chunks)));
    req.once('error', reject);
    req.once('aborted', () => reject(new Error('Request aborted')));
  });
}

async function readJsonBody(req, limit = CABIN_BYTES) {
  const raw = await readRawBody(req, limit);
  try {
    const parsed = JSON.parse(raw.toString('utf8') || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function json(res, status, data) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

function tokenEquals(expected, actual) {
  if (typeof actual !== 'string' || !actual) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export class CabinServer {
  constructor(opts = {}) {
    this.opts = opts;
    this.webDir = opts.extensionWebDir || DEFAULT_WEB_DIR;
    this.assetsDir = opts.assetsDir || DEFAULT_ASSETS_DIR;
    this.dataDir = typeof opts.dataDir === 'string' && opts.dataDir.trim() ? path.resolve(opts.dataDir.trim()) : null;
    this.cabinFile = opts.cabinFile !== undefined
      ? (opts.cabinFile ? path.resolve(opts.cabinFile) : null)
      : (this.dataDir ? path.join(this.dataDir, 'nether-cabin.json') : null);
    this.artDir = opts.artDir !== undefined
      ? (opts.artDir ? path.resolve(opts.artDir) : null)
      : (this.dataDir ? path.join(this.dataDir, 'nether-cabin-art') : null);

    this.authToken = randomBytes(24).toString('hex');
    this.server = null;
    this.actualPort = 0;
    this.active = false;
    this.visit = 0;
    this.arcadeInvite = false;
    this.arcadeVisit = null;
    this.commands = new CabinCommands();
    this.party = null;
    this.memoryArt = new Map();
    this.customArt = {};
    this.cabin = readCabin(this.cabinFile,{strict:opts.localGame===true});
    this.loadCustomArtIndex();
  }

  log(message) {
    this.opts.log?.(message);
  }

  writeFileAtomic(filePath, content) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, content);
      fs.renameSync(tmp, filePath);
    } catch (err) {
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore cleanup error */ }
      throw err;
    }
  }

  loadCustomArtIndex() {
    this.customArt = {};
    if (!this.artDir || !fs.existsSync(this.artDir)) return;
    for (const slot of CUSTOM_ART_SLOTS) {
      for (const ext of ART_EXTS) {
        const file = path.join(this.artDir, slot + ext);
        try {
          if (fs.existsSync(file) && fs.statSync(file).isFile()) {
            const stamp = Math.max(1, Math.trunc(fs.statSync(file).mtimeMs) || Date.now());
            this.customArt[slot] = stamp;
            break;
          }
        } catch {
          // Ignore unreadable art slot file.
        }
      }
    }
  }

  openUrl() {
    return this.actualPort ? `http://127.0.0.1:${this.actualPort}/cabin` : null;
  }

  isActive() {
    return typeof this.opts.isActive === 'function' ? Boolean(this.opts.isActive()) : this.active;
  }

  canInviteArcade() {
    const {council}=this.opts;
    return !!this.server && !this.isActive() && !this.attached &&
      council?.role==='host' && council.mode!=='off' &&
      this.cabin.prefs.autoBuild!==false && this.cabin.prefs.parlor?.auto!==false;
  }

  setActive(value, party = null) {
    this.planning?.abort();
    // Only a real departure and new arrival open another invitation. A new
    // renderer can change this.visit without creating a new trip.
    this.outingAsked=false;
    this.arcadeVisit=null;
    this.departedPage = value ? null : this.commands.page;
    this.commands.reset();
    this.visit++;
    this.attached = false;
    this.party = party;
    this.active = Boolean(value);
  }

  endVisit() {
    if (!this.opts.isActive) this.setActive(false);
    this.opts.onLeave?.();
  }

  command(cmd, signal) {
    if (!this.server || !this.isActive() || this.opts.fullscreen?.()?.closing)
      return Promise.resolve({ok:false,code:'inactive'});
    return this.commands.request(cmd,signal);
  }

  chatStatus() {
    return this.server && this.attached && this.isActive() && !this.opts.fullscreen?.()?.closing
      ? this.commands.status() : null;
  }

  summary() {
    const blocks = Array.isArray(this.cabin?.layout?.blocks) ? this.cabin.layout.blocks.length : 0;
    const maxBlocks = this.cabin?.prefs?.maxBlocks ?? 240;
    const blueprints = Array.isArray(this.cabin?.blueprints) ? this.cabin.blueprints.length : 0;
    const supplyMode = this.cabin?.prefs?.supplyMode || 'creative';
    return { blocks, maxBlocks, blueprints, supplyMode };
  }

  visitorInfo() {
    return visitorsMeta(this.dataDir, this.party, this.petsMeta(), this.defaultDuo(), this.opts.getConsolePort?.(),
      { ...this.opts.getPartyOptions?.(), port: this.actualPort });
  }

  petsMeta() {
    const rawHost = typeof this.opts.getHostName === 'function'
      ? this.opts.getHostName()
      : this.opts.hostName;
    const rawGuest = typeof this.opts.getGuestName === 'function'
      ? this.opts.getGuestName()
      : this.opts.guestName;
    const hostName = typeof rawHost === 'string' && rawHost.trim() ? rawHost.trim().slice(0, 32) : '猫猫';
    const guestName = typeof rawGuest === 'string' && rawGuest.trim() ? rawGuest.trim().slice(0, 32) : '小鲸鱼';
    return {
      host: { name: hostName, figure: 'kitten' },
      guest: { name: guestName, figure: 'whale' },
    };
  }

  defaultDuo() {
    return typeof this.opts.getDefaultDuo === 'function'
      ? this.opts.getDefaultDuo() !== false
      : this.opts.defaultDuo !== false;
  }

  isAuthorized(req, expected = this.authToken) {
    const auth = req.headers.authorization;
    if (typeof auth === 'string') {
      const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
      if (match && tokenEquals(expected, match[1].trim())) return true;
    }
    const headerToken = req.headers['x-cabin-token'];
    if (typeof headerToken === 'string' && tokenEquals(expected, headerToken.trim())) {
      return true;
    }
    return false;
  }

  readCustomArt(slot) {
    if (!isCustomArtSlot(slot)) return null;
    if (!this.artDir) {
      const mem = this.memoryArt.get(slot);
      return mem ? { bytes: mem.bytes, mime: mem.mime } : null;
    }
    for (const ext of ART_EXTS) {
      const file = path.join(this.artDir, slot + ext);
      if (!fs.existsSync(file)) continue;
      try {
        const bytes = fs.readFileSync(file);
        const fmt = detectImageFormat(bytes);
        if (fmt) return { bytes, mime: fmt.mime };
      } catch {
        return null;
      }
    }
    return null;
  }

  saveCustomArt(slot, imgBuf) {
    if (!isCustomArtSlot(slot)) return { status: 400, ok: false, reason: '未知的自定义素材槽位。' };
    if (!Buffer.isBuffer(imgBuf) || !imgBuf.length) {
      return { status: 400, ok: false, reason: '未收到图片内容。' };
    }
    const limit = customArtMaxBytes(slot);
    if (imgBuf.length > limit) {
      return { status: 413, ok: false, reason: `图片过大，请控制在 ${(limit / (1024 * 1024)).toFixed(1)} MB 以内。` };
    }
    const fmt = detectImageFormat(imgBuf);
    if (!fmt) {
      return { status: 400, ok: false, reason: '仅支持 PNG、JPEG、WebP 或 GIF 位图，不支持 SVG/HTML。' };
    }
    const stamp = Date.now();
    if (!this.artDir) {
      this.memoryArt.set(slot, { bytes: Buffer.from(imgBuf), mime: fmt.mime, ext: fmt.ext });
    } else {
      try {
        fs.mkdirSync(this.artDir, { recursive: true });
        for (const ext of ART_EXTS) {
          const old = path.join(this.artDir, slot + ext);
          if (fs.existsSync(old)) fs.rmSync(old, { force: true });
        }
        this.writeFileAtomic(path.join(this.artDir, slot + fmt.ext), imgBuf);
      } catch {
        return { status: 500, ok: false, reason: '自定义素材保存失败。' };
      }
    }
    this.customArt[slot] = stamp;
    return {
      status: 200,
      ok: true,
      slot,
      mime: fmt.mime,
      url: customArtUrl(this.customArt, slot),
      customArt: { ...this.customArt },
    };
  }

  deleteCustomArt(slot) {
    if (!isCustomArtSlot(slot)) return { status: 400, ok: false, reason: '未知的自定义素材槽位。' };
    if (!this.artDir) {
      this.memoryArt.delete(slot);
    } else {
      for (const ext of ART_EXTS) {
        const old = path.join(this.artDir, slot + ext);
        try { if (fs.existsSync(old)) fs.rmSync(old, { force: true }); } catch { /* ignore */ }
      }
    }
    delete this.customArt[slot];
    return { status: 200, ok: true, slot, customArt: { ...this.customArt } };
  }

  stageRoom() {
    const party = this.party;
    if (!this.isActive() || !party?.host || party.source !== 'duo-stage' ||
        typeof party.visitNonce !== 'string' || !party.visitNonce ||
        party.visitNonce !== this.opts.stageReceipt?.()) return null;
    // Only stageVisitors can supply the loopback origin, never the request URL.
    if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(party.origin) ||
        !URL.canParse(party.origin) || new URL(party.origin).port === String(this.actualPort)) return null;
    return {origin:party.origin, visitNonce:party.visitNonce, visit:this.visit};
  }

  serveAppHtml(res, desktop, room = null, fullscreen = null) {
    const htmlPath = safeJoin(this.webDir, 'cabin-app.html');
    if (!htmlPath) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Cabin UI not found');
      return;
    }
    const view = fullscreen ? ' data-view="fullscreen" data-cabin-visit="' + fullscreen.visit + '"' :
      desktop ? ' data-view="desktop"' : room
      ? ' data-stage-room="' + encodeURIComponent(JSON.stringify(room)) + '"' : '';
    const game=this.opts.localGame?' data-local-game="true"':'';
    const raw = fs.readFileSync(htmlPath, 'utf8').replace('<html lang="zh-CN">', '<html lang="zh-CN"' + view + game + '>');
    const tokenTag = `<meta name="cabin-token" content="${fullscreen?.authToken ?? this.authToken}">`;
    const html = raw.includes('<!--CABIN_TOKEN_META-->')
      ? raw.replace('<!--CABIN_TOKEN_META-->', tokenTag)
      : raw.replace('</head>', `  ${tokenTag}\n</head>`);
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy':
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src http://127.0.0.1:*/figure-frame; object-src 'none'; base-uri 'none'; frame-ancestors " + (fullscreen ? "'none'" : room?.origin || "'self'"),
    });
    res.end(html);
  }

  serveStatic(res, rootDir, relPath) {
    const full = safeJoin(rootDir, relPath);
    if (!full) return false;
    try {
      if (!fs.statSync(full).isFile()) return false;
    } catch {
      return false;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    const stream = fs.createReadStream(full);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Internal error');
      } else if (!res.destroyed) {
        res.destroy();
      }
    });
    stream.pipe(res);
    return true;
  }

  async handleRequest(req, res) {
    const port = this.actualPort;
    if (!isLoopbackHost(req.headers.host, port)) {
      return json(res, 403, { ok: false, reason: '仅允许本机回环访问。' });
    }
    if (!isAllowedOrigin(req.headers.origin, port)) {
      return json(res, 403, { ok: false, reason: '不允许的请求来源。' });
    }

    let url;
    try {
      url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    } catch {
      return json(res, 400, { ok: false, reason: '无效的请求地址。' });
    }
    const p = url.pathname;
    const session = this.opts.fullscreen?.();
    const wide = session?.server === this && session.visit === this.visit && this.isActive() ? session : null;

    if (p.startsWith('/api/')) {
      const owner = wide && this.isAuthorized(req,wide.authToken);
      if (!owner && !this.isAuthorized(req)) {
        return json(res, 401, { ok: false, reason: '缺少有效的会话令牌。' });
      }
      if (p === '/api/cabin/visit' && req.method === 'GET') {
        return json(res, 200, { ok: true, visit: this.visit, ...(owner && wide.closing && { closing:true }) });
      }
      const stale = () => req.headers['x-cabin-visit'] !== undefined && req.headers['x-cabin-visit'] !== String(this.visit);
      const ended = () => {
        // A normal stage recall reaches the old room on its next heartbeat.
        // Acknowledge departure only. Never read the old claim or deliver work.
        if (p==='/api/cabin/commands' && req.method==='POST' && !this.isActive() && this.departedPage &&
            req.headers['x-cabin-visit']===String(this.visit-1) &&
            tokenEquals(this.departedPage,req.headers['x-cabin-page'])) {
          return json(res,200,{ok:true,visit:this.visit});
        }
        return json(res,409,{ok:false,reason:'这次串门已结束。'});
      };
      if (req.method !== 'GET' && stale()) return ended();
      // A browser tab or the former stage page must not replace or save over
      // the player that is still working behind another application.
      if (wide && req.method !== 'GET' && p !== '/api/desktop' &&
          (!owner || req.headers['x-cabin-visit'] !== String(wide.visit))) {
        return json(res,409,{ok:false,reason:'全屏木屋已打开，请用 Alt+Tab 切回。'});
      }
      if (p === '/api/cabin/minimize' && req.method === 'POST') {
        if (!owner || !wide.attached || wide.closing) return ended();
        let minimized = false;
        try { minimized = await wide.child?.minimizeCabin?.(); } catch { /* Alt+Tab still works. */ }
        return json(res,200,{ok:true,minimized:!!minimized});
      }
      if (p === '/api/cabin/commands' && req.method === 'POST') {
        const live = () => this.attached && this.isActive() && this.commands.page &&
          req.headers['x-cabin-visit'] === String(this.visit) &&
          tokenEquals(this.commands.page,req.headers['x-cabin-page']);
        if (!live()) return ended();
        let body;
        try { body = await readJsonBody(req,2048); } catch { return json(res,400,{ok:false}); }
        if (!live() || res.destroyed) return ended();
        if (wide?.closing) {
          this.commands.cancel();
          return json(res,200,{ok:true,visit:this.visit,closing:true});
        }
        if (!body || !Number.isSafeInteger(body.seq) || body.seq < 1) return json(res,400,{ok:false});
        return json(res,200,{ok:true,visit:this.visit,...this.commands.poll(body)});
      }
      if (p==='/api/cabin/council' && req.method==='POST') {
        const live=()=>this.attached && this.isActive() && !wide?.closing && req.headers['x-cabin-visit']===String(this.visit);
        if (!live()) return ended();
        if (this.opts.council?.role!=='host' || this.planning) {
          return json(res,409,{ok:false,reason:'商量未开启或正在进行。'});
        }
        let request;
        try { request=await readJsonBody(req,512); } catch { return json(res,400,{ok:false}); }
        if (!live() || this.planning || res.destroyed) return ended();
        const outing=request?.topic==='outing';
        if (outing) {
          if (!Array.isArray(request.options) || !request.options.length || request.options.length>Object.keys(OUTINGS).length ||
              new Set(request.options).size!==request.options.length ||
              !request.options.every(isOuting) || Object.keys(request).length!==2) return json(res,400,{ok:false});
          if (this.outingAsked || this.opts.council.mode==='off' || this.cabin.prefs.autoBuild===false ||
              this.chatStatus()?.duo===false) return ended();
          // A reservation may narrow the topic, never choose a cabinet on
          // the pair's behalf. All seven machines must remain available.
          if (this.arcadeVisit===this.visit && (this.cabin.prefs.parlor?.auto===false ||
              request.options.length!==Object.keys(ARCADE).length || !request.options.every(isArcade))) return ended();
          this.outingAsked=true;
        } else if (request?.topic!==undefined || !Array.isArray(request?.styles) || request.styles.length>3) return json(res,400,{ok:false});
        const controller=this.planning=new AbortController();
        res.once('close',()=>controller.abort());
        res.writeHead(200,{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store'});
        const send=data=>{
          if (live() && !controller.signal.aborted) res.write(JSON.stringify(data)+'\n');
        };
        try {
          const plan=await this.opts.council.confer(this,outing?request:request.styles,reply=>send({reply}),controller.signal);
          send({plan});
        } catch { send({unavailable:true}); }
        finally {
          if (this.planning===controller) this.planning=null;
          res.end();
        }
        return;
      }
      if (p === '/api/cabin-state' && req.method === 'GET') {
        return json(res, 200, { ok: true, state: this.cabin });
      }
      const leaving = p === '/api/cabin/leave' && req.method === 'POST';
      if ((p === '/api/cabin-state' && req.method === 'POST') ||
          (leaving && req.headers['x-cabin-visit'] && Number(req.headers['content-length']) > 0)) {
        let command;
        try {
          command = await readJsonBody(req, CABIN_BYTES);
        } catch (err) {
          if (err instanceof RequestTooLarge) {
            return json(res, 413, { ok: false, reason: '存档数据超过 384 KB 上限。' });
          }
          return json(res, 400, { ok: false, reason: '读取木屋数据失败。' });
        }
        if (stale()) return ended();
        if (leaving && command?.op !== 'saveLayout') return json(res, 400, { ok: false, reason: '退出时仅能保存布局。' });
        let edit;
        try {
          edit = editCabin(this.cabin, command);
        } catch (err) {
          if (leaving) this.endVisit();
          return json(res, 400, { ok: false, reason: err?.message || '木屋数据格式无效。' });
        }
        try {
          if (this.cabinFile) this.writeFileAtomic(this.cabinFile, edit.data);
        } catch {
          if (leaving) this.endVisit();
          return json(res, 500, { ok: false, reason: '木屋保存失败，原存档已保留。' });
        }
        this.cabin = edit.next;
        if (leaving) {
          this.endVisit();
          return json(res, 200, { ok: true, active: false });
        }
        return json(res, 200, {
          ok: true,
          state: this.cabin,
          blueprint: edit.blueprint,
          ...(command.op.endsWith('Blueprint') && { blueprints: this.cabin.blueprints }),
        });
      }
      if (p === '/api/cabin-meta' && req.method === 'GET') {
        return json(res, 200, {
          ok: true,
          active: this.isActive(),
          openUrl: this.openUrl(),
          port: this.actualPort,
          visit: this.visit,
          council:this.opts.council?.mode || 'off',
          ...await this.visitorInfo(),
          ...this.opts.desktopStatus?.(),
          customArt: { ...this.customArt },
        });
      }
      if (p === '/api/cabin/enter' && req.method === 'POST') {
        try {
          if ((wide && (wide.attached || wide.closing)) ||
              (this.attached && this.opts.desktopStatus?.().desktopRoom)) return ended();
          // A standalone first entry starts exactly one visit. An embedded
          // stage visit is already active and must still match after onEnter.
          const expectedVisit = this.visit + (this.isActive() ? 0 : 1);
          if (this.opts.onEnter) await this.opts.onEnter();
          else if (!this.active) this.setActive(true);
          if (stale() && (this.visit !== expectedVisit || !this.isActive())) return ended();
          if (this.opts.fullscreen?.() !== session || (wide && wide.attached)) return ended();
          // A newly attached tab supersedes its predecessor without republishing a stage visit.
          const arrival=!this.attached;
          if (!arrival) { this.planning?.abort(); this.commands.reset(); this.visit++; }
          this.attached = true;
          const page = this.commands.attach();
          if (wide) {
            wide.attached = true;
            clearTimeout(wide.timer);
          }
          await this.opts.onAttach?.(this.visit);
          // Consume only after the first real two-seat attachment. Merely
          // opening the door, a solo trip or a stale tab cannot use it up.
          const arcade=arrival && this.arcadeInvite && (await this.visitorInfo()).defaultDuo &&
            this.opts.council?.mode!=='off' && this.cabin.prefs.autoBuild!==false &&
            this.cabin.prefs.parlor?.auto!==false;
          if (page !== this.commands.page || !this.isActive()) return ended();
          if (arcade) {
            this.arcadeInvite=false;
            this.arcadeVisit=this.visit;
          }
          return json(res, 200, { ok: true, active: this.isActive(), visit: this.visit, page, arrival,
            ...(arcade && {arcadeInvite:true}), openUrl: this.openUrl() });
        } catch (err) {
          return json(res, 409, { ok: false, reason: err.message });
        }
      }
      if (leaving) {
        this.endVisit();
        return json(res, 200, { ok: true, active: false });
      }
      if (p === '/api/desktop' && req.method === 'GET') {
        return json(res, 200, { ok: true, ...this.opts.desktopStatus?.() });
      }
      if (p === '/api/desktop' && req.method === 'POST' && this.opts.desktopAction) {
        try {
          const command = await readJsonBody(req, 1024);
          if (stale() || (['solo','duo'].includes(command?.action) &&
              ((wide && !owner) || (this.opts.desktopStatus?.().desktopRoom &&
               req.headers['x-cabin-visit'] !== String(this.visit))))) return ended();
          const status = await this.opts.desktopAction(command?.action, command?.id, command?.guest);
          return json(res, 200, { ok: true, ...status });
        } catch (err) {
          return json(res, 409, { ok: false, reason: err.message });
        }
      }
      if (p === '/api/custom-art' && req.method === 'GET') {
        return json(res, 200, {
          ok: true,
          slots: [...CUSTOM_ART_SLOTS],
          labels: { ...CUSTOM_ART_LABELS },
          customArt: { ...this.customArt },
        });
      }
      if (p.startsWith('/api/custom-art/')) {
        let slot;
        try {
          slot = decodeURIComponent(p.slice('/api/custom-art/'.length));
        } catch {
          return json(res, 400, { ok: false, reason: '无效的素材槽位编码。' });
        }
        if (req.method === 'GET') {
          if (!isCustomArtSlot(slot)) {
            return json(res, 400, { ok: false, reason: '未知的自定义素材槽位。' });
          }
          const asset = this.readCustomArt(slot);
          if (!asset) {
            return json(res, 404, { ok: false, reason: '该槽位尚未设置自定义素材。' });
          }
          res.writeHead(200, {
            'content-type': asset.mime,
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'",
          });
          res.end(asset.bytes);
          return;
        }
        if (req.method === 'DELETE') {
          const out = this.deleteCustomArt(slot);
          return json(res, out.status, out);
        }
        if (req.method === 'POST') {
          if (!isCustomArtSlot(slot)) {
            return json(res, 400, { ok: false, reason: '未知的自定义素材槽位。' });
          }
          const limit = customArtMaxBytes(slot);
          const ct = String(req.headers['content-type'] || '').toLowerCase();
          let imgBuf = null;
          try {
            if (ct.includes('application/json')) {
              const raw = await readRawBody(req, Math.ceil(limit * 1.45) + 4096);
              const parsed = JSON.parse(raw.toString('utf8') || '{}');
              if (typeof parsed?.base64 === 'string') imgBuf = Buffer.from(parsed.base64, 'base64');
            } else {
              imgBuf = await readRawBody(req, limit);
            }
          } catch (err) {
            if (err instanceof RequestTooLarge) {
              return json(res, 413, { ok: false, reason: `图片过大，请控制在 ${(limit / (1024 * 1024)).toFixed(1)} MB 以内。` });
            }
            return json(res, 400, { ok: false, reason: '读取图片数据失败。' });
          }
          const out = this.saveCustomArt(slot, imgBuf);
          return json(res, out.status, out);
        }
      }
      return json(res, 404, { ok: false, reason: 'Not found' });
    }

    if (p === '/cabin-fullscreen' && req.method === 'GET') {
      if (!wide || wide.attached || wide.closing || req.headers['sec-fetch-dest'] === 'iframe') {
        if (req.headers['sec-fetch-dest'] === 'document') {
          res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
            'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"});
          return res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>木屋 · 窗口已失效</title>'+
            '<style>body{background:#20243c;color:#ffedca;display:grid;place-items:center;height:90vh;font:16px system-ui}h1{color:#ffcb75}kbd{color:white}</style>'+
            '<main><h1>这扇门已关闭</h1><p>按 <kbd>Alt + F4</kbd> 关闭此窗口。'+
            (this.opts.localGame?'要继续玩，请重新启动风铃平原。':'要继续玩，请回到原窗口或从主位面板重新进入。')+
            '</p></main></html>');
        }
        return json(res,403,{ok:false,reason:'请从主位面板打开全屏木屋。'});
      }
      return this.serveAppHtml(res,false,null,wide);
    }
    if (p === '/stage-room' && req.method === 'GET') {
      const room = this.stageRoom();
      if (!room) return json(res, 403, {ok:false, reason:'没有已核对的舞台来访。'});
      return this.serveAppHtml(res, false, room);
    }
    if ((p === '/' || p === '/cabin' || p === '/desktop') && req.method === 'GET') {
      this.serveAppHtml(res, p === '/desktop');
      return;
    }

    if (p.startsWith('/custom-art/') && req.method === 'GET') {
      let slot;
      try {
        slot = decodeURIComponent(p.slice('/custom-art/'.length));
      } catch {
        return json(res, 400, { ok: false, reason: '无效的素材槽位编码。' });
      }
      const asset = this.readCustomArt(slot);
      if (asset) {
        res.writeHead(200, {
          'content-type': asset.mime,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'",
        });
        res.end(asset.bytes);
        return;
      }
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    if (p === '/assets/icon.png' && req.method === 'GET') {
      if (this.serveStatic(res, this.assetsDir, 'icon.png')) return;
    }

    if (p.startsWith('/web/') && req.method === 'GET') {
      let rel;
      try {
        rel = decodeURIComponent(p.slice('/web/'.length));
      } catch {
        return json(res, 400, { ok: false, reason: '无效的路径编码。' });
      }
      if (this.serveStatic(res, this.webDir, rel)) return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }

  listenOnce(port) {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        void this.handleRequest(req, res).catch((err) => {
          this.log(`Unhandled HTTP error: ${err?.message || err}`);
          if (!res.headersSent) json(res, 500, { ok: false, reason: '服务内部错误。' });
          else res.end();
        });
      });
      const onError = (err) => {
        try { server.close(); } catch { /* ignore */ }
        reject(err);
      };
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', onError);
        server.on('error', (err) => this.log(`HTTP server error: ${err?.message || err}`));
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve({ server, actualPort });
      });
    });
  }

  async start() {
    if (this.server && this.actualPort) return this.actualPort;
    const requested = Number.isInteger(this.opts.port) ? this.opts.port : 18426;
    const fallbackPort = this.opts.fallbackPort !== false;
    let port = requested;
    for (let attempt = 0; attempt < 6; attempt++) {
      if (BLOCKED_PORTS.has(port)) {
        if (!fallbackPort) break;
        port = 0;
      }
      let bound;
      try { bound = await this.listenOnce(port); }
      catch (err) {
        if (err?.code !== 'EADDRINUSE' || !port || !fallbackPort) throw err;
        port = 0;
        continue;
      }
      if (BLOCKED_PORTS.has(bound.actualPort)) {
        await new Promise(resolve => bound.server.close(resolve));
        continue;
      }
      this.server = bound.server;
      this.actualPort = bound.actualPort;
      return this.actualPort;
    }
    throw Error('未找到浏览器可用的本地端口。');
  }

  async stop() {
    this.planning?.abort();
    this.commands.reset();
    const srv = this.server;
    this.server = null;
    this.actualPort = 0;
    if (!srv) return;
    await new Promise((resolve) => {
      srv.close(() => resolve());
      srv.closeAllConnections?.();
    });
  }
}
