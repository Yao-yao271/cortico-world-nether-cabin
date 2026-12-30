import { loopbackHttp } from './loopback-url.js';
import { consoleOrigin, originFor, panelAt, readLocal, STAGE, PET, SELF } from './cabin-link.js';

export async function stageVisitors(origin, request) {
  if (!origin) return null;
  let party = await panelAt(origin, STAGE + 'cabinVisitors').catch(() => null);
  if (!party && request.party) {
    const pairing = await panelAt(origin, STAGE + 'cabinLink').catch(() => null);
    if (pairing?.role !== 'guest' || !pairing.pairedPort || pairing.pairedPort !== request.party.port) {
      throw Error('副位木屋与当前舞台不匹配。');
    }
    party = request.party;
  }
  if (!party) return null; // Old panel or a standalone room without a pairing.
  if (party.version !== 1 || !party.host ||
      (party.visitNonce && party.visitNonce !== request.visitNonce)) throw Error('本次舞台来访已过期。');
  // Only use the roles travelling on this trip. A lone guest takes the first bed and controls.
  const roles = party.roles ?? request.roles ?? ['host', 'guest'];
  const selected = ['host', 'guest'].filter(role => Array.isArray(roles) && roles.includes(role) && party[role]);
  if (!selected.length) throw Error('没有可进屋的桌宠。');
  return {
    source: 'duo-stage', origin: originFor(party.port),
    // Older visitors may enter /cabin, but only the matched party can embed it.
    ...(party.visitNonce && party.visitNonce === request.visitNonce && { visitNonce:party.visitNonce }),
    host: party[selected[0]], guest: selected.length > 1 ? party.guest : undefined,
  };
}

async function nativeVisitor(originUrl) {
  if (!originUrl) return null;
  try {
    const state = await panelAt(originUrl, PET + 'state');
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
    if (figure === 'coo') {
      const valid = v => typeof v === 'string' &&
        /^(?:#[\da-fA-F]{6}|body|eye|mint|leaf|lemon|fox|claude|rose|purple|navigator|holo)$/.test(v);
      for (const part of ['head', 'side', 'glasses', 'neck']) {
        const value = visitor.skin.colors[part];
        if (valid(value?.main) && valid(value.acc)) skin.colors[part] = { main:value.main, acc:value.acc };
      }
    }
  }
  const stageFrame = pack.stageFrame === true;
  const frame = origin + '/figure-frame?pack=' + figure + (stageFrame ? '&bridge=room' : '');
  return { frame, stageFrame, base, entry, export: option(pack.export) || 'createFigure', model, scheme, skin };
}

export async function visitorsMeta(dataDir, party, pets, defaultDuo, override, options = {}) {
  let visitors = party;
  let guestOrigin;
  if (!party) {
    let origin, partner;
    try { origin = consoleOrigin(dataDir, override); } catch { /* local graphics */ }
    try { partner = originFor(options.partner); } catch { /* no secondary console */ }
    if (origin && options.port) {
      const self = await panelAt(origin, SELF + 'status').catch(() => null);
      if (self?.running && self.port !== options.port) origin = null;
    }
    const [first, second] = await Promise.all([
      nativeVisitor(origin), partner && partner !== origin ? nativeVisitor(partner) : null,
    ]);
    visitors = first;
    // Do not introduce a newly online pet mid-visit without borrowing its window.
    if (second && second.origin !== first?.origin &&
        (options.guestOrigin === undefined || options.guestOrigin === second.origin)) {
      visitors = { source: 'desktop-pet', ...first, guest: second.host };
      guestOrigin = second.origin;
    }
  }
  if (!visitors) return { source: 'cabin', pets, defaultDuo: options.duo ?? defaultDuo };
  await Promise.all(['host', 'guest'].map(async role => {
    const visitor = visitors[role];
    if (!visitor) return;
    if (typeof visitor.name === 'string' && visitor.name.trim()) pets[role].name = visitor.name.trim().slice(0, 32);
    const art = await portrait(role === 'guest' && guestOrigin ? guestOrigin : visitors.origin, visitor).catch(() => null);
    if (art) pets[role] = { name: pets[role].name, figure: visitor.figure, art };
  }));
  const duo = party ? Boolean(visitors.guest) : options.duo ?? (Boolean(visitors.guest) && defaultDuo);
  return { source: visitors.source, pets, defaultDuo: duo };
}
