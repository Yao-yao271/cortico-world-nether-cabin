import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
assert.ok(major > 22 || (major === 22 && minor >= 18), '需要 Node.js >=22.18');

const name = 'cortico-world-nether-cabin';
const version = '0.1.0';
const root = join(import.meta.dirname, '..');
const source = join(root, name);
const output = join(root, 'out', version);
const zipName = `${name}-${version}.zip`;

// package.json 允许整目录，发布包只取逐项审核过的文件，避免混入存档和本地调试文件。
const fixed = ['LICENSE', 'README.md', 'assets/icon.png', 'describe.json'];
const files = [
  ...fixed, 'package.json',
  'dist/cabin-server.js', 'dist/cabin-state.js', 'dist/cabin-visitors.js',
  'dist/loopback-url.js', 'dist/world.js',
  'web/cabin-app.css', 'web/cabin-app.html', 'web/cabin-app.js', 'web/cabin-blocks.js',
  'web/cabin-blueprints.js', 'web/cabin-choreo.js', 'web/cabin-figure.js', 'web/cabin-life.js',
  'web/cabin-world.css', 'web/cabin-world.js', 'web/custom-art.js', 'web/panel.css',
  'web/panel.js', 'web/portal-layout.js', 'web/sound.js', 'web/weather-audio.js',
].sort();

for (const dir of ['.', 'assets', 'dist', 'web']) {
  assert.ok(lstatSync(join(source, dir)).isDirectory(), `需要真实目录：${dir}`);
}
const contents = new Map();
for (const file of files) {
  const path = join(source, file);
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0, `需要非空普通文件：${file}`);
  contents.set(file, readFileSync(path));
}

const pkg = JSON.parse(contents.get('package.json').toString('utf8'));
assert.equal(pkg.name, name);
assert.equal(pkg.version, version);
assert.equal(pkg.type, 'module');
assert.equal(pkg.engines?.node, '>=22.18');
assert.deepEqual(pkg.dependencies, {}, 'dependencies 必须为 {}');
for (const key of ['optionalDependencies', 'peerDependencies']) {
  if (key in pkg) assert.deepEqual(pkg[key], {}, `${key} 必须为空`);
}
assert.deepEqual(pkg.files?.toSorted(), [...fixed, 'dist', 'web'].sort(), '请核对 package.json 的 files');
assert.equal(pkg.main, './dist/world.js');
assert.equal(pkg.exports?.['.'], pkg.main);
const meta = pkg.cortico;
assert.equal(meta?.kind, 'world');
assert.equal(meta.api, 6, '需要 Coopanion World API v6');
assert.equal(meta.worldId, 'nether-cabin');
assert.equal(meta.icon, 'assets/icon.png');
assert.equal(meta.webUiClient, 'web/panel.js');
assert.equal(meta.webUiStyle, 'web/panel.css');
assert.equal(meta.describe, 'describe.json');
const describe = JSON.parse(contents.get(meta.describe).toString('utf8'));
assert.deepEqual(describe, { tools: [], events: [] }, '请核对 describe.json');

const temp = mkdtempSync(join(root, 'pack-check-'));
try {
  const zip = join(temp, zipName);
  const unpacked = join(temp, 'unpacked');
  mkdirSync(unpacked);
  const tar = (args) => execFileSync('tar.exe', args, { cwd: source, windowsHide: true, encoding: 'utf8' });
  tar(['-a', '-cf', zip, ...files]);
  const bytes = readFileSync(zip);
  assert.equal(bytes.readUInt32LE(), 0x04034b50, '未生成 ZIP 文件');
  const entries = tar(['-tf', zip]).trimEnd().split(/\r?\n/).sort();
  assert.deepEqual(entries, files, 'ZIP 内容与白名单不符');
  tar(['-xf', zip, '-C', unpacked]);
  for (const [file, original] of contents) {
    assert.ok(readFileSync(join(unpacked, file)).equals(original), `解压后内容不一致：${file}`);
  }

  // 从解压目录加载入口，缺少本地模块或描述文件时不发布。
  const { default: world } = await import(pathToFileURL(join(unpacked, pkg.main)));
  assert.equal(world.id, meta.worldId);
  assert.equal(typeof world.create, 'function');
  assert.deepEqual(world.describe, describe);

  const sha = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(temp, 'SHA256SUMS.txt'), `${sha}  ${zipName}\n`);
  mkdirSync(output, { recursive: true });
  for (const file of [zipName, 'SHA256SUMS.txt']) {
    renameSync(join(temp, file), join(output, file));
  }
  console.log(`已核对 ${files.length} 个文件及 World API v${meta.api} 入口，零运行时依赖。`);
  console.log(join(output, zipName), `${bytes.length} 字节`);
  console.log(join(output, 'SHA256SUMS.txt'), sha);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
