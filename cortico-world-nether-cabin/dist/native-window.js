import { panelAt, PET, SELF } from './cabin-link.js';
import { loopbackHttp } from './loopback-url.js';

function mismatch() {
  throw Error('无法确认原桌宠所属实例，请核对控制台后重试恢复。');
}

// Verify both Worlds again between close and open. Console ports can be reused.
async function read(owner) {
  const result = await Promise.all([
    panelAt(owner.origin, SELF + 'status'), panelAt(owner.origin, PET + 'state'),
  ]).catch(() => null);
  if (!result) return null;
  const [self, pet] = result;
  if (!self?.running || self.openUrl !== owner.cabin ||
      (owner.instance != null && self.desktopInstance !== owner.instance) ||
      (owner.url && pet?.url !== owner.url)) mismatch();
  owner.instance ??= self.desktopInstance;
  if (typeof pet?.onDesktop !== 'boolean' || typeof pet.inWindow !== 'boolean') return null;
  return pet;
}

const connected = pet => pet?.inWindow && pet.connected !== false &&
  (!pet.window || pet.window.phase === 'running');

// These panel methods acknowledge a request before the renderer acknowledges
// visibility. A lost HTTP reply must not lead to a second close or launch.
async function send(owner, action) {
  await panelAt(owner.origin, PET + action, [], action === 'closeWindow' ? 4500 : 1600).catch(() => {});
}

async function poll(owner, ms, check) {
  const end = Date.now() + ms;
  do {
    if (await check(await read(owner))) return true;
    await new Promise(resolve => setTimeout(resolve, 160));
  } while (Date.now() < end);
  return false;
}

export class NativeWindow {
  original = null;
  #queue = Promise.resolve();

  #run(fn) {
    const task = this.#queue.then(fn);
    this.#queue = task.catch(() => {});
    return task;
  }

  hide(origin, cabin, instance) {
    return this.#run(async () => {
      if (this.original) throw Error('请先恢复上次接管的原生桌宠。');
      const local = loopbackHttp(origin);
      if (!local || local.origin !== origin || Number(local.port) < 1024 ||
          (cabin === null ? !instance : !loopbackHttp(cabin)) ||
          (instance != null && (typeof instance !== 'string' || !instance))) mismatch();
      const owner = { origin, cabin, instance };
      const pet = await read(owner);
      if (!pet) throw Error('无法核对原生桌宠的窗口状态。');
      if (!pet.onDesktop) return;
      if (!connected(pet) || !loopbackHttp(pet.url)) mismatch();
      this.original = Object.assign(owner, {url:pet.url, pid:pet.window?.pid});
      await send(owner, 'hideWindow');
      if (!await poll(owner, 3000, state => {
        if (!connected(state)) return false;
        if (owner.pid != null && owner.pid !== state.window?.pid) mismatch();
        return !state.onDesktop;
      })) throw Error('原生桌宠无法隐藏，已取消接管。');
    });
  }

  restore() {
    return this.#run(async () => {
      const owner = this.original;
      if (!owner) return;
      let closed = false, opened = false, seen = false, pid;
      const restored = await poll(owner, 15000, async pet => {
        if (connected(pet) && pet.onDesktop) {
          // On connect the host resets its hidden flag before the first visibility report.
          if (seen && pid === pet.window?.pid) return true;
          seen = true;
          pid = pet.window?.pid;
          return false;
        }
        seen = false;
        if (!pet) return false;
        if (connected(pet) && !closed && !owner.reopened) {
          if (owner.pid != null && owner.pid !== pet.window?.pid) mismatch();
          // WindowHost.start ignores openWindow while its previous child exists.
          closed = true;
          await send(owner, 'closeWindow');
        } else if (!pet.inWindow && (!pet.window || pet.window.phase === 'stopped') && !opened) {
          owner.reopened = opened = true;
          await send(owner, 'openWindow');
        }
        return false;
      });
      if (!restored) throw Error('原生桌宠暂未恢复，请在木屋面板重试。');
      this.original = null;
    });
  }
}
