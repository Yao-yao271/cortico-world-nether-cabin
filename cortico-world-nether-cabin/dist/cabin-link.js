// Coopanion World panels on this installation only. Never scan neighbouring deployments.
import fs from 'node:fs';
import path from 'node:path';

export function originFor(port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('无效的本机端口');
  return 'http://127.0.0.1:' + port;
}

export function consoleOrigin(dataDir, override) {
  if (override) return originFor(override);
  if (!dataDir) return null;
  const filename = path.resolve(dataDir, '..', 'config.json');
  if (!fs.existsSync(filename)) return null;
  const config = JSON.parse(fs.readFileSync(filename, 'utf8'));
  return originFor(config.web?.port ?? config.worlds?.console?.port ?? 17788);
}

export async function readLocal(url, limit = 512 * 1024, args, timeout = 1000) {
  const response = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(timeout),
    ...(args !== undefined && { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ args }) }),
  });
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error('本机服务不可用');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw Error('本机响应过大');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function panelAt(origin, route, args, timeout) {
  if (!origin) return null;
  const response = await readLocal(origin + '/api/webui/providers/world:' + route, undefined, args, timeout);
  if (response?.ok === false) return response;
  if (response && Object.hasOwn(response, 'result')) return response.result;
  if (response && Object.hasOwn(response, 'data')) return response.data;
  return response;
}

export const STAGE = 'duo-stage/panels/stage/';
export const SELF = 'nether-cabin/panels/cabin/';
export const PET = 'desktop-pet/panels/pet/';

export async function inspectLink(origin, port, instance) {
  if (!origin) return { mode: 'standalone' };
  const [catalog, self] = await Promise.all([
    readLocal(origin + '/api/worlds'),
    panelAt(origin, SELF + 'status'),
  ]);
  const guest = !port && instance && self?.councilRole === 'guest' && !self.openUrl;
  if (!Array.isArray(catalog?.worlds) || !self?.running || (instance && self.desktopInstance !== instance) ||
      (!guest && (self.port !== port || self.openUrl !== originFor(port) + '/cabin'))) {
    throw Error('控制台未指向这间木屋，请核对本实例的端口。');
  }
  const stage = catalog.worlds.find(w => w.id === 'duo-stage');
  if (!stage || stage.enabled === false || ['inactive', 'disabled'].includes(stage.status)) {
    return { mode: 'standalone', origin, native: catalog.worlds.some(w => w.id === 'desktop-pet' && w.status === 'active') };
  }
  if (stage.status !== 'active') return { mode: 'waiting', origin };
  const link = await panelAt(origin, STAGE + 'cabinLink').catch(() => null);
  if (link?.version !== 1) return { mode: 'twilight', origin };
  if (link.role === 'guest') return { mode: 'guest', origin };
  if (!link.available) return { mode: 'waiting' };
  return { mode: 'linked', origin, stowed: link.stowed === true, ...(link.desktop && {desktop:true}),
    ...(link.stageRoom === 1 && {embedded:true}) };
}

export async function requestVisit(link) {
  if (link.stowed) throw Error('请先从暮色传送门唤回桌宠。');
  const result = await panelAt(link.origin, STAGE + 'visitCabin', [], 6500);
  if (!result?.ok) throw Error(result?.reason || '舞台未能派出桌宠，请从暮色传送门重试。');
  return result.stageRoom === 1;
}

export function returnVisitors(origin, visitNonce) {
  return panelAt(origin, STAGE + 'returnCabin', [{ visitNonce }], 3400);
}
