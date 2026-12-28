// Standalone loopback HTTP server for the Wooden Cabin sandbox world.
// Uses Node.js built-ins only; enforces loopback host/origin checks and per-session token auth.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readCabin, editCabin, CABIN_BYTES } from './cabin-state.js';
import { visitorsMeta } from './cabin-visitors.js';
import {
  CUSTOM_ART_SLOTS,
  CUSTOM_ART_LABELS,
  isCustomArtSlot,
  customArtMaxBytes,
  customArtUrl,
  detectImageFormat,
} from '../web/custom-art.js';

const DEFAULT_WEB_DIR = fileURLToPath(new URL('../web', import.meta.url));
const DEFAULT_ASSETS_DIR = fileURLToPath(new URL('../assets', import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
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
    this.party = null;
    this.memoryArt = new Map();
    this.customArt = {};
    this.cabin = readCabin(this.cabinFile);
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

  setActive(value, party = null) {
    this.visit++;
    this.party = party;
    this.active = Boolean(value);
  }

  summary() {
    const blocks = Array.isArray(this.cabin?.layout?.blocks) ? this.cabin.layout.blocks.length : 0;
    const maxBlocks = this.cabin?.prefs?.maxBlocks ?? 240;
    const blueprints = Array.isArray(this.cabin?.blueprints) ? this.cabin.blueprints.length : 0;
    const supplyMode = this.cabin?.prefs?.supplyMode || 'creative';
    return { blocks, maxBlocks, blueprints, supplyMode };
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

  isAuthorized(req) {
    const auth = req.headers.authorization;
    if (typeof auth === 'string') {
      const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
      if (match && tokenEquals(this.authToken, match[1].trim())) return true;
    }
    const headerToken = req.headers['x-cabin-token'];
    if (typeof headerToken === 'string' && tokenEquals(this.authToken, headerToken.trim())) {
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

  serveAppHtml(res) {
    const htmlPath = safeJoin(this.webDir, 'cabin-app.html');
    if (!htmlPath) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Cabin UI not found');
      return;
    }
    const raw = fs.readFileSync(htmlPath, 'utf8');
    const tokenTag = `<meta name="cabin-token" content="${this.authToken}">`;
    const html = raw.includes('<!--CABIN_TOKEN_META-->')
      ? raw.replace('<!--CABIN_TOKEN_META-->', tokenTag)
      : raw.replace('</head>', `  ${tokenTag}\n</head>`);
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy':
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src http://127.0.0.1:*/figure-frame; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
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

    if (p.startsWith('/api/')) {
      if (!this.isAuthorized(req)) {
        return json(res, 401, { ok: false, reason: '缺少有效的会话令牌。' });
      }
      if (p === '/api/cabin/visit' && req.method === 'GET') {
        return json(res, 200, { ok: true, visit: this.visit });
      }
      if (req.method !== 'GET' && req.headers['x-cabin-visit'] !== undefined && req.headers['x-cabin-visit'] !== String(this.visit)) {
        return json(res, 409, { ok: false, reason: '这次串门已结束。' });
      }
      if (p === '/api/cabin-state' && req.method === 'GET') {
        return json(res, 200, { ok: true, state: this.cabin });
      }
      if (p === '/api/cabin-state' && req.method === 'POST') {
        let command;
        try {
          command = await readJsonBody(req, CABIN_BYTES);
        } catch (err) {
          if (err instanceof RequestTooLarge) {
            return json(res, 413, { ok: false, reason: '存档数据超过 384 KB 上限。' });
          }
          return json(res, 400, { ok: false, reason: '读取木屋数据失败。' });
        }
        let edit;
        try {
          edit = editCabin(this.cabin, command);
        } catch (err) {
          return json(res, 400, { ok: false, reason: err?.message || '木屋数据格式无效。' });
        }
        try {
          if (this.cabinFile) this.writeFileAtomic(this.cabinFile, edit.data);
        } catch {
          return json(res, 500, { ok: false, reason: '木屋保存失败，原存档已保留。' });
        }
        this.cabin = edit.next;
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
          ...await visitorsMeta(this.dataDir, this.party, this.petsMeta(), this.defaultDuo()),
          customArt: { ...this.customArt },
        });
      }
      if (p === '/api/cabin/enter' && req.method === 'POST') {
        this.active = true;
        this.opts.onEnter?.();
        return json(res, 200, { ok: true, active: this.isActive(), openUrl: this.openUrl() });
      }
      if (p === '/api/cabin/leave' && req.method === 'POST') {
        this.setActive(false);
        this.opts.onLeave?.();
        return json(res, 200, { ok: true, active: false });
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

    if ((p === '/' || p === '/cabin') && req.method === 'GET') {
      this.serveAppHtml(res);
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
    try {
      const bound = await this.listenOnce(requested);
      this.server = bound.server;
      this.actualPort = bound.actualPort;
      return this.actualPort;
    } catch (err) {
      if (err?.code === 'EADDRINUSE' && requested !== 0 && fallbackPort) {
        const bound = await this.listenOnce(0);
        this.server = bound.server;
        this.actualPort = bound.actualPort;
        return this.actualPort;
      }
      throw err;
    }
  }

  async stop() {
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
