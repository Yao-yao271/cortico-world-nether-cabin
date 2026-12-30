import { randomBytes } from 'node:crypto';
import { fullscreenAvailable, launchFullscreenWindow } from './cabin-fullscreen.js';

// A visit may have one foreground/background player. A second panel click
// is a request to reveal the same player, never a second game or model turn.
export class FullscreenRoom {
  session = null;

  constructor(world, launch) {
    this.world = world;
    this.launch = launch ?? launchFullscreenWindow;
    this.available = typeof launch === 'function' || fullscreenAvailable();
  }

  current(s) {
    return !!s && this.session === s && this.world.active &&
      s.server === this.world.server && s.visit === s.server.visit;
  }

  async open() {
    const old = this.session;
    const world = this.world, server = world.server;
    if (old) {
      if (old.closing) throw Error('正在保存并返回桌面。');
      if (old.starting) return old.starting;
      let focused = false;
      try { focused = await old.child?.focusCabin?.(); } catch { /* Alt+Tab remains available. */ }
      return { ...world.status(), opened:this.current(old), view:'fullscreen', reused:true, focused:!!focused };
    }
    if (!this.available) throw Error('此电脑未找到可用的全屏窗口，请使用原来的进屋方式。');
    if (!world.active || !server || server.attached || world.nativeVisit === server.visit ||
        world.appWindow || world.launching) throw Error('已有房间在运行，请先从原窗口回程。');
    const s = this.session = {
      server, visit:server.visit, authToken:randomBytes(24).toString('hex'),
      closing:false, child:null, attached:false,
    };
    const run = async () => {
      let child;
      try {
        child = await this.launch(new URL('/cabin-fullscreen',server.openUrl()).href);
      } catch { /* Fail closed; never launch a browser alongside a stage visit. */ }
      if (!this.current(s)) {
        if (child && child.exitCode == null && !child.killed) child.kill?.();
        return { ...world.status(), opened:false };
      }
      if (!child || child.exitCode != null || child.killed) {
        world.leave();
        throw Error('全屏木屋启动失败，桌宠已返回。请检查 Edge 或使用原窗跟进。');
      }
      s.child = child;
      world.error = '';
      const died = () => {
        if (!this.current(s)) return;
        // Let the pagehide keepalive finish first. A later visit is unrelated.
        setTimeout(() => { if (this.current(s)) world.leave(s.request); }, 550).unref();
      };
      child.once('exit',died);
      child.once('error',died);
      if (!s.attached) s.timer = setTimeout(() => {
        if (this.current(s) && !s.attached) {
          world.error = '全屏窗口未能连接，已结束本次进屋。';
          world.leave(s.request);
        }
      }, 18000);
      s.timer?.unref();
      return { ...world.status(), opened:true, view:'fullscreen' };
    };
    s.starting = run();
    try { return await s.starting; }
    finally { s.starting = null; }
  }

  async recall(request) {
    const s = this.session, world = this.world;
    if (request?.visitNonce && request.visitNonce !== world.receipt?.nonce) return world.status();
    if (!this.current(s) || !s.attached) return world.leave(request);
    // The room polls even while minimized. Keep below the stage's 2 s RPC
    // deadline, and don't echo a stage-initiated recall back to it.
    if (!s.closing) {
      s.closing = true;
      s.request = request;
      s.server.planning?.abort();
      s.wait = new Promise(resolve => {
        s.done = resolve;
        s.deadline = setTimeout(resolve,1450);
      });
    }
    await s.wait;
    if (this.current(s)) world.leave(s.request);
    return world.status();
  }

  finish() {
    const s = this.session;
    if (!s) return;
    this.session = null;
    clearTimeout(s.deadline);
    clearTimeout(s.timer);
    s.done?.();
    const child = s.child;
    if (child) setTimeout(() => {
      if (child.exitCode == null && !child.killed) child.kill?.();
    }, 300).unref();
  }
}
