import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import cabin from '../cortico-world-nether-cabin/dist/world.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../cortico-world-nether-cabin/package.json', import.meta.url)));

function resolveDuoStageDir() {
  const repoRoot = fileURLToPath(new URL('../', import.meta.url));
  const candidates = [
    process.env.DUO_STAGE_DIR,
    path.resolve(repoRoot, '..', 'cortico-world-duo-stage'),
  ].filter(Boolean);
  for (const base of candidates) {
    const nested = path.join(base, 'cortico-world-duo-stage');
    if (fs.existsSync(path.join(nested, 'dist', 'stage-server.js'))) return nested;
    if (fs.existsSync(path.join(base, 'dist', 'stage-server.js'))) return base;
  }
  return '';
}

const stageDir = resolveDuoStageDir();
const linkedSkip = stageDir
  ? false
  : 'Set DUO_STAGE_DIR to cortico-world-duo-stage to run cross-world linkage tests';

let DuoStageServer;
let DuoStageWorld;
let discoverFigures;
let addStageFigures;
if (stageDir) {
  ({ DuoStageServer } = await import(pathToFileURL(path.join(stageDir, 'dist', 'stage-server.js')).href));
  ({ DuoStageWorld } = await import(pathToFileURL(path.join(stageDir, 'dist', 'world.js')).href));
  ({ discoverFigures, addStageFigures } = await import(pathToFileURL(path.join(stageDir, 'dist', 'figures.js')).href));
}

function temporaryHome(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-preview-'));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const setConsole = (port) => fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ web: { port } }));
  const world = cabin.create({ dataDir, botName: '奈奈', cfg: { port: 0, enabled: true } });
  context.after(async () => {
    await world.stop();
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('cabin-preview-')) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  return { world, setConsole };
}

async function pair(context, linked = false) {
  const { world, setConsole } = temporaryHome(context);
  const providerWorld = new DuoStageWorld({ cfg: { role: 'host' } });
  await world.start();
  const api = http.createServer(async (request, response) => {
    response.setHeader('content-type', 'application/json');
    const reply = (body) => response.end(JSON.stringify(body));
    const ui = world.webUi();
    const provider = 'world:' + world.id;
    if (request.url === '/api/worlds') {
      return reply({
        worlds: [{ id: world.id, status: 'active', label: ui.label, lamps: ui.lamps }],
      });
    }
    if (request.url === '/api/extensions') {
      return reply({
        extensions: [{ kind: 'world', name: manifest.name, worldId: world.id, metadata: manifest.cortico }],
      });
    }
    if (request.url === '/api/webui/manifest') return reply({ providers: [{ id: provider, links: ui.links }] });
    if (request.url === '/api/webui/providers/world:duo-stage/panels/stage/cabinVisitors') {
      const stageUi = providerWorld.webUi();
      assert.ok(stageUi.panels[0].getMethods.includes('cabinVisitors'));
      return reply({ ok: true, result: await stageUi.invoke('stage', 'cabinVisitors', []) });
    }
    const prefix = '/api/webui/providers/' + provider + '/panels/cabin/';
    if (request.url.startsWith(prefix)) {
      let body = '';
      for await (const chunk of request) body += chunk;
      const result = await ui.invoke('cabin', request.url.slice(prefix.length), body ? JSON.parse(body).args : []);
      return reply({ ok: true, result });
    }
    response.writeHead(404).end();
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  if (linked) setConsole(api.address().port);
  const opened = [];
  const extensionWebDir = path.join(stageDir, 'web');
  const builtinPetWebDir = process.env.COOPANION_DESKTOP_PET_WEB;
  const stage = new DuoStageServer({
    port: 0,
    extensionWebDir,
    builtinPetWebDir,
    bubbles: () => true,
    figures: () => {
      const items = discoverFigures({ builtinWebDir: builtinPetWebDir });
      addStageFigures(items, extensionWebDir, builtinPetWebDir);
      return items;
    },
    initialHost: {
      connected: true,
      displayName: '奈奈',
      figure: 'kitten',
      scheme: 'original',
      skin: { figure: 'kitten', head: 'none', privateData: 'not-for-the-cabin' },
      consoleUrl: 'http://127.0.0.1:' + api.address().port,
    },
    initialGuest: { connected: true, displayName: '满满', figure: 'whale', scheme: 'deepseek-cape' },
    twilightPollAlways: true,
    twilightPollMs: 60000,
    onOpenConsole: (role, target) => opened.push([role, target]),
  });
  context.after(async () => {
    stage.server?.closeAllConnections();
    await stage.stop();
    api.closeAllConnections();
    api.close();
  });
  await stage.start();
  providerWorld.server = stage;
  stage.updatePrefs({ global: { twilight: { awayHide: true, autoSense: true, leaveOnRecall: true } } });
  return { stage, world, opened };
}

for (const pollInside of [true, false]) {
  test(
    'host-only cabin returns to stage when leaving ' + (pollInside ? 'during suppression' : 'before the first poll'),
    { skip: linkedSkip },
    async (context) => {
      const { world, stage, opened } = await pair(context);
      const visit = await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
      assert.equal(visit.ok, true);
      assert.deepEqual(visit.roles, ['host']);
      assert.deepEqual(opened, [['host', world.status().openUrl]]);
      assert.equal(world.status().active, true);
      assert.equal(stage.twilightAway.host?.worldId, world.id);
      if (pollInside) await stage.stepTwilightWatcher();
      assert.equal(stage.twilightAway.host?.worldId, world.id);
      const result = await fetch(new URL('/api/cabin/leave', world.status().openUrl), {
        method: 'POST',
        headers: { authorization: 'Bearer ' + world.server.authToken },
      });
      assert.equal(result.status, 200);
      assert.equal(world.status().active, false);
      await stage.stepTwilightWatcher();
      assert.equal(stage.twilightAway.host?.worldId, undefined);
      assert.equal(opened.length, 1);
    },
  );
}

test('manual recall calls the real cabin panel and leaves the local service ready', { skip: linkedSkip }, async (context) => {
  const { stage, world } = await pair(context);
  await stage.visitTwilightWorld({ worldId: world.id });
  assert.equal(world.status().active, true);
  assert.equal((await stage.recallTwilightRole({ role: 'host' })).ok, true);
  assert.equal(world.status().active, false);
  assert.equal(world.status().running, true);
});

async function meta(world) {
  const response = await fetch(new URL('/api/cabin-meta', world.status().openUrl), {
    headers: { authorization: 'Bearer ' + world.server.authToken },
  });
  assert.equal(response.status, 200);
  return response.json();
}

test('one host cabin takes both current visitors, forgets them on exit, and recalls both', { skip: linkedSkip }, async (context) => {
  const { world, stage, opened } = await pair(context, true);
  const visit = await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
  assert.deepEqual(visit.roles, ['host', 'guest']);
  assert.deepEqual(opened, [['host', world.status().openUrl]]);
  assert.equal(stage.cabinVisitors, null);
  const room = await meta(world);
  assert.equal(room.source, 'duo-stage');
  assert.equal(room.defaultDuo, true);
  assert.equal(room.pets.host.name, '奈奈');
  assert.equal(room.pets.guest.name, '满满');
  assert.ok(room.pets.host.art && room.pets.guest.art);
  assert.doesNotMatch(JSON.stringify(room), /not-for-the-cabin|consoleUrl|pairingCode|authToken/);
  assert.equal(stage.twilightAway.guest?.worldId, world.id);
  world.leave();
  await stage.stepTwilightWatcher();
  assert.deepEqual(stage.twilightAway, { host: null, guest: null });
  assert.equal((await meta(world)).source, 'cabin');
  await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
  const stale = await fetch(new URL('/api/cabin/leave', world.status().openUrl), {
    method: 'POST',
    headers: { authorization: 'Bearer ' + world.server.authToken, 'x-cabin-visit': String(room.visit) },
  });
  assert.equal(stale.status, 409);
  assert.equal(world.status().active, true);
  assert.deepEqual((await stage.recallTwilightRole({ role: 'guest' })).roles, ['host', 'guest']);
  assert.equal(world.status().active, false);
});

test('host-only, disconnected guest and solo mode never bring an invented companion', { skip: linkedSkip }, async (context) => {
  const { world, stage } = await pair(context, true);
  for (const mode of ['host', 'disconnected', 'solo']) {
    stage.slots.guest.connected = mode !== 'disconnected';
    stage.setSolo(mode === 'solo');
    const visit = await stage.visitTwilightWorld({ worldId: world.id, role: mode === 'host' ? 'host' : 'both' });
    assert.deepEqual(visit.roles, ['host']);
    const room = await meta(world);
    assert.equal(room.source, 'duo-stage');
    assert.equal(room.defaultDuo, false);
    assert.equal(room.pets.guest.art, undefined);
    await stage.recallTwilightRole({ role: 'host' });
  }
});

async function preview(context, world) {
  const { chromium } = createRequire(import.meta.url)(process.env.DUO_UI_LIB);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  context.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'zh-CN' });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.name));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(new URL(response.url()).pathname + ' ' + response.status());
  });
  const checks = new URL('../checks/', import.meta.url);
  fs.mkdirSync(checks, { recursive: true });
  const capture = async (name, clip) => {
    fs.writeFileSync(new URL(name + '.png', checks), await page.screenshot({ clip, scale: clip ? 'device' : 'css' }));
  };
  await page.goto(world.status().openUrl);
  await page.locator('.cabin-block').first().waitFor();
  await page.waitForFunction(() => !document.querySelector('.cabin-pet[data-art=loading]'));
  for (const frame of page.frames().slice(1)) {
    assert.ok(await frame.evaluate(() => innerWidth >= 224 && innerHeight >= 224), 'clipped figure on high-DPI display');
  }
  assert.deepEqual(errors, []);
  return { page, capture, errors };
}

test(
  'Edge: native desktop figure on direct entry',
  { skip: !process.env.CABIN_NATIVE_CONSOLE_PORT || !process.env.DUO_UI_LIB },
  async (context) => {
    const { world, setConsole } = temporaryHome(context);
    setConsole(Number(process.env.CABIN_NATIVE_CONSOLE_PORT));
    await world.start();
    const info = await meta(world);
    assert.equal(info.source, 'desktop-pet');
    const { page, capture } = await preview(context, world);
    assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(), 1);
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isHidden());
    assert.equal(await page.locator('#cabin-arrival').textContent(), '来自原生桌宠');
    await capture('native-visit');
  },
);

test(
  'Edge: stage visitors use the real rigs, sleep and return through the same door',
  { skip: linkedSkip || !process.env.DUO_UI_LIB || !process.env.COOPANION_DESKTOP_PET_WEB },
  async (context) => {
    const { world, stage } = await pair(context, true);
    await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
    const seed = await fetch(new URL('/api/cabin-state', world.status().openUrl), {
      method: 'POST',
      headers: { authorization: 'Bearer ' + world.server.authToken },
      body: JSON.stringify({
        op: 'saveLayout',
        prefs: { autoBuild: false },
        layout: {
          cols: 22,
          blocks: [{ type: 'bed', col: 11, row: 0, layer: 'fg', state: { facing: 'left' } }],
        },
      }),
    });
    assert.equal(seed.status, 200);
    const { page, capture, errors } = await preview(context, world);
    assert.equal(await page.locator('.cabin-pet[data-art=linked]').count(), 2);
    assert.equal(await page.locator('#cabin-arrival').textContent(), '来自猫和肥鱼');
    assert.deepEqual(await page.locator('.cabin-pet-tag').allTextContents(), ['奈奈', '满满']);
    const frames = await page
      .locator('.cabin-figure iframe')
      .evaluateAll((nodes) => nodes.map((node) => new URL(node.src).searchParams.get('pack')));
    assert.deepEqual(frames, ['kitten', 'whale']);
    assert.equal((await meta(world)).pets.guest.art.scheme, 'deepseek-cape');
    await capture('stage-visit');
    const box = await page.locator('[data-block-type=bed]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6);
    await page.locator('.cabin-pet[data-role=host][data-pose=sleep]').waitFor();
    await page.waitForTimeout(1000);
    await capture('stage-single', { x: box.x - 110, y: box.y - 120, width: 326, height: 218 });
    await page.mouse.click(box.x + box.width - 8, box.y + box.height - 6);
    await page.locator('.cabin-bed-blanket[data-shared=true]').waitFor();
    await page.mouse.move(200, 250);
    await page.waitForTimeout(1100);
    await capture('stage-quilt', { x: box.x - 110, y: box.y - 120, width: 326, height: 218 });
    assert.equal(await page.locator('.cabin-pet[data-art=linked][data-pose=sleep]').count(), 2);
    await page.locator('#btn-toggle-duo').click();
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isHidden());
    await page.locator('#btn-toggle-duo').click();
    assert.ok(await page.locator('.cabin-pet[data-role=guest]').isVisible());
    await page.locator('.cabin-return-portal').click();
    await page.locator('#cabin-leave-overlay').waitFor();
    await stage.stepTwilightWatcher();
    assert.deepEqual(stage.twilightAway, { host: null, guest: null });
    assert.equal(await page.locator('iframe').count(), 0);
    assert.doesNotMatch(fs.readFileSync(world.server.cabinFile, 'utf8'), /奈奈|满满|figure-frame|scheme/);
    await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
    await page.reload();
    await page.locator('.cabin-pet[data-role=guest][data-art=linked]').waitFor();
    await stage.recallTwilightRole({ role: 'guest' });
    await page.locator('#cabin-leave-overlay').waitFor();
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(world.status().active, false);
    assert.deepEqual(errors, []);
  },
);
