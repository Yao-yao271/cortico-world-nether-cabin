import fs from 'node:fs';
import path from 'node:path';
import { loopbackHttp } from './loopback-url.js';

function originFor(port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('无效的本机端口');
  return `http://127.0.0.1:${port}`;
}

async function readLocal(url, limit = 512 * 1024) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(900) });
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error('本机形象不可用');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw Error('形象数据过大');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function panel(dataDir, method) {
  if (!dataDir) return null;
  const config = JSON.parse(fs.readFileSync(path.resolve(dataDir, '..', 'config.json'), 'utf8'));
  const origin = originFor(config.web?.port ?? config.worlds?.console?.port ?? 17788);
  const response = await readLocal(`${origin}/api/webui/providers/world:${method}`);
  return response?.result ?? response?.data ?? response;
}

export async function stageVisitors(dataDir) {
  try {
    const party = await panel(dataDir, 'duo-stage/panels/stage/cabinVisitors');
    if (party?.version !== 1 || !party.host) return null;
    return { source: 'duo-stage', origin: originFor(party.port), host: party.host, guest: party.guest };
  } catch { return null; }
}

async function nativeVisitor(dataDir) {
  try {
    const state = await panel(dataDir, 'desktop-pet/panels/pet/state');
    const skin = state?.skin;
    if (!skin?.figure) return null;
    const origin = originFor(Number(loopbackHttp(state.url)?.port));
    const packs = await readLocal(`${origin}/api/figures`, 2 * 1024 * 1024);
    const pack = packs.find(item => item.id === skin.figure);
    return { source: 'desktop-pet', origin, host: { figure: skin.figure, scheme: skin.scheme, skin, pack } };
  } catch { return null; }
}

function asset(base, file) {
  if (typeof file !== 'string' || file.length > 512 || file.split('/').some(part =>
    !part || part === '.' || part === '..' || /[\\%?#:\p{Cc}]/u.test(part))) throw Error('形象路径无效');
  const url = new URL(file, base);
  if (!url.href.startsWith(base)) throw Error('形象路径越界');
  return url.href;
}

function option(value) {
  return typeof value === 'string' && /^[\p{L}\p{N}_.-]{1,256}$/u.test(value) ? value : '';
}

async function portrait(origin, visitor) {
  const { figure, pack } = visitor;
  if (!/^[\w][\w.-]{0,127}$/.test(figure) || pack?.id !== figure ||
      ![`/web/${figure}/`, `/packs/${figure}/`, '/web/mini/'].includes(pack.base)) return null;
  const base = origin + pack.base;
  const entry = asset(base, pack.entry);
  const model = pack.model ? await readLocal(asset(base, pack.model), 2 * 1024 * 1024) : null;
  const scheme = option(visitor.scheme);
  const skin = { figure, scheme };
  for (const key of ['palette', 'head', 'side', 'glasses', 'neck']) {
    if (option(visitor.skin?.[key])) skin[key] = visitor.skin[key];
  }
  if (visitor.skin?.colors && typeof visitor.skin.colors === 'object') {
    skin.colors = Object.fromEntries(Object.entries(visitor.skin.colors).filter(([key, value]) =>
      /^[\w-]{1,40}$/.test(key) && typeof value === 'string' && /^#[\da-f]{3,8}$/i.test(value)).slice(0, 48));
  }
  return { frame: `${origin}/figure-frame?pack=${figure}`, base, entry, export: option(pack.export) || 'createFigure', model, scheme, skin };
}

export async function visitorsMeta(dataDir, party, pets, defaultDuo) {
  const visitors = party ?? await nativeVisitor(dataDir);
  if (!visitors) return { source: 'cabin', pets, defaultDuo };
  await Promise.all(['host', 'guest'].map(async role => {
    const visitor = visitors[role];
    if (!visitor) return;
    if (typeof visitor.name === 'string' && visitor.name.trim()) pets[role].name = visitor.name.trim().slice(0, 32);
    const art = await portrait(visitors.origin, visitor).catch(() => null);
    if (art) pets[role] = { name: pets[role].name, figure: visitor.figure, art };
  }));
  return { source: visitors.source, pets, defaultDuo: Boolean(visitors.guest) };
}
