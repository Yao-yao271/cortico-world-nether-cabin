import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CabinServer } from '../cortico-world-nether-cabin/dist/cabin-server.js';
import { editCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';
import { loopbackHttp } from '../cortico-world-nether-cabin/dist/loopback-url.js';

function resolveDuoStageDir() {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  const candidates = [
    process.env.DUO_STAGE_DIR,
    path.resolve(root, '..', 'cortico-world-duo-stage'),
  ].filter(Boolean);
  for (const base of candidates) {
    const nested = path.join(base, 'cortico-world-duo-stage');
    if (fs.existsSync(path.join(nested, 'dist', 'stage-server.js'))) return nested;
    if (fs.existsSync(path.join(base, 'dist', 'stage-server.js'))) return base;
  }
  return '';
}

function openBrowserUrl(rawUrl) {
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

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nether-cabin-try-'));
const cabinFile = path.join(tempDir, 'nether-cabin.json');
let stage = null;
const room = new CabinServer({
  port: 0,
  cabinFile,
  onLeave: () => {
    if (stage) {
      const { host, guest, port } = stage.cabinParty(true);
      room.setActive(false, { source: 'duo-stage', origin: `http://127.0.0.1:${port}`, host, guest });
    }
  },
});

room.cabin = editCabin(room.cabin, {
  op: 'saveLayout',
  prefs: { autoBuild: false },
  layout: {
    cols: 22,
    blocks: [
      { type: 'bookshelf', col: 4, row: 0 },
      { type: 'bookshelf', col: 4, row: 1 },
      { type: 'lantern', col: 4, row: 2, state: { manual: true } },
      { type: 'cushion', col: 5, row: 0 },
      { type: 'bed', col: 11, row: 0, state: { facing: 'left' } },
      { type: 'chest', col: 17, row: 0 },
      { type: 'workbench', col: 18, row: 0 },
      { type: 'crystal', col: 18, row: 1 },
      { type: 'slime', col: 20, row: 0 },
    ].map((block) => ({ ...block, layer: 'fg' })),
  },
}).next;

const stageDir = resolveDuoStageDir();
if (stageDir) {
  try {
    const { DuoStageServer } = await import(pathToFileURL(path.join(stageDir, 'dist', 'stage-server.js')).href);
    const { discoverFigures, locateDesktopPetWebDir } = await import(pathToFileURL(path.join(stageDir, 'dist', 'figures.js')).href);
    const builtinPetWebDir = locateDesktopPetWebDir();
    const figures = () => discoverFigures({ builtinWebDir: builtinPetWebDir });
    const catalog = figures();
    if (catalog.has('kitten') && catalog.has('whale')) {
      stage = new DuoStageServer({
        offline: true,
        port: 0,
        figures,
        builtinPetWebDir,
        bubbles: () => true,
        extensionWebDir: path.join(stageDir, 'web'),
        initialHost: { connected: true, displayName: '奈奈', figure: 'kitten', scheme: 'original' },
        initialGuest: { connected: true, displayName: '满满', figure: 'whale', scheme: 'deepseek-cape' },
      });
      await stage.start();
      const { host, guest, port } = stage.cabinParty(true);
      room.setActive(false, { source: 'duo-stage', origin: `http://127.0.0.1:${port}`, host, guest });
    }
  } catch {
    stage = null;
  }
}

await room.start();
export const url = room.openUrl();
export async function stop() {
  await room.stop();
  if (stage) {
    stage.server?.closeAllConnections();
    await stage.stop();
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
}

if (process.argv.includes('--open')) {
  console.log(stage
    ? '木屋临时试玩 · 已挂载双宠舞台演示形象，不写入日用存档。'
    : '木屋临时试玩 · 独立内置形象模式，不写入日用存档。');
  console.log(url);
  if (!await openBrowserUrl(url)) {
    console.log('请复制上方地址到浏览器打开。');
  }
}
