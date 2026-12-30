import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { NativeWindow } from './native-window.js';
import { DesktopPair } from './desktop-pair.js';

// Coopanion injects its own transparent-window host. No executable comes from a panel.
function hostCommand() {
  try {
    const command = JSON.parse(process.env.CORTICO_DESKTOP_PET_HOST || 'null');
    if (Array.isArray(command) && command[0] && command.every(x => typeof x === 'string') &&
        command.includes('--pet-host')) return command;
  } catch { /* A normal browser preview has no native window host. */ }
  return null;
}

export class CabinDesktop {
  child = null;
  windowId = null;
  ready = false;
  stowed = false;
  roomVisit = null;
  native = new NativeWindow();
  guest = null;
  queue = Promise.resolve();
  revision = 0;

  constructor(warn, launch, closed, world) {
    this.pair = new DesktopPair(world);
    this.warn = warn;
    this.launch = launch;
    this.closed = closed;
  }

  get available() { return Boolean(this.launch || hostCommand()); }
  get open() { return !!this.child; }

  run(task) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }

  get original() { return this.native.original || this.pair.offer; }
  get owns() { return this.open || this.roomVisit !== null; }
  get pending() { return !this.owns && !this.pair.loan && !!this.original; }

  async restoreLocal() {
    if (!this.native.original || this.pair.loan) return;
    const world = this.pair.world;
    const link = world.server ? await world.refreshLink() : world.link;
    if (link.desktop || link.stowed) return; // The stage still owns the originals.
    await this.native.restore();
  }

  async restore() {
    const results = await Promise.allSettled([this.pair.release(), this.restoreLocal()]);
    const failure = results.find(r => r.status === 'rejected');
    if (failure) throw failure.reason;
  }

  async group(duo) {
    const id = this.windowId ?? this.roomVisit;
    return this.run(async () => {
      if (!id || id !== (this.windowId ?? this.roomVisit)) throw Error('地狱门窗口已关闭。');
      try {
        if (duo) await this.pair.invite(this.guest);
        else await this.pair.release();
      } catch (err) {
        // Once a return has started the other Coo can restore independently.
        if (this.pair.offer?.returning) await this.shutdown();
        throw err;
      }
    });
  }

  async take(link, url, duo, current) {
    if (link.mode !== 'standalone' || !current()) throw Error('舞台状态已改变，请刷新后重试。');
    if (duo) await this.pair.invite(this.guest);
    if (!current()) throw Error('地狱门窗口已关闭。');
    if (link.native) await this.native.hide(link.origin, url, this.pair.instance);
    if (!current()) throw Error('地狱门窗口已关闭。');
  }

  // A panel-launched window has a child of its own. Only its first successful
  // attachment may replace the original windows. Plain web previews never do.
  attachRoom(server, visit) {
    const revision = this.revision, world = this.pair.world;
    const current = () => revision === this.revision && world.server === server &&
      world.active && !world.receipt && visit === server.visit && !this.open;
    return this.run(async () => {
      if (!current() || this.pair.loan || this.owns) throw Error('木屋窗口已变化。');
      await this.restore();
      const [meta, link] = await Promise.all([server.visitorInfo(), world.refreshLink()]);
      if (!current()) throw Error('本次进屋已结束。');
      if (meta.source !== 'desktop-pet') return;
      this.roomVisit = visit;
      this.guest = meta.pets.guest.art?.base ? new URL(meta.pets.guest.art.base).origin : null;
      try {
        await this.take(link, server.openUrl(), meta.defaultDuo, current);
      } catch (err) {
        this.roomVisit = null;
        await this.restore();
        throw err;
      }
    });
  }

  detachRoom() {
    if (this.roomVisit === null) return;
    this.roomVisit = null;
    this.run(() => this.restore()).catch(err => this.warn(err.message));
  }

  start(url, check, duo) {
    const revision = this.revision;
    return this.run(async () => {
      if (this.pair.loan) throw Error('桌宠正在伙伴的地狱门，请先让它回来。');
      if (this.open) return;
      if (this.pair.world.active) throw Error('请从当前房间回程，再开桌面地狱门。');
      await this.restore();
      if (revision !== this.revision) throw Error('已取消打开地狱门。');
      const command = hostCommand();
      if (!command && !this.launch) throw Error('当前环境没有 Coopanion 桌面窗口，可用浏览器试玩。');
      const id = randomUUID();
      const target = new URL('/desktop', url);
      target.searchParams.set('window', id);
      const env = { ...process.env };
      delete env.ELECTRON_RUN_AS_NODE;
      const child = this.launch ? this.launch(target.href) : spawn(command[0],
        [...command.slice(1), '--pet-url=' + target.href, '--parent-pid=' + process.pid],
        { windowsHide: true, env, shell: false, stdio: 'ignore' });
      this.child = child;
      this.windowId = id;
      this.guest = undefined;
      this.ready = this.stowed = false;
      const ended = () => {
        if (child !== this.child) return;
        this.child = this.windowId = null;
        this.ready = this.stowed = false;
        this.closed?.();
        this.run(() => this.restore()).catch(err => this.warn(err.message));
      };
      child.once('error', ended);
      child.once('exit', ended);
      try {
        const until = Date.now() + 15000;
        while (!this.ready && this.child === child && revision === this.revision && Date.now() < until) await delay(100);
        if (!this.ready || this.child !== child || revision !== this.revision) throw Error('地狱门窗口未就绪，原生桌宠保持原样。');
        await this.take(await check(), url, duo, () => this.child === child && revision === this.revision);
      } catch (error) {
        await this.shutdown();
        throw error;
      }
    });
  }

  async shutdown() {
    const child = this.child, room = this.roomVisit;
    this.child = this.windowId = this.roomVisit = null;
    this.ready = this.stowed = false;
    if (child || room !== null) this.closed?.(room);
    try {
      if (child && child.exitCode == null) child.kill();
    } finally { await this.restore(); }
  }

  stop() {
    this.revision++;
    return this.run(() => this.shutdown());
  }
}
