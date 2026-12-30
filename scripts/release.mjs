import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
assert.ok(major > 22 || (major === 22 && minor >= 18), '需要 Node.js >=22.18');

const name = 'cortico-world-nether-cabin';
const root = join(import.meta.dirname, '..');
const source = join(root, name);

// package.json 允许整目录，发布包只取逐项审核过的文件，避免混入存档和本地调试文件。
const screenshots = [
  'assets/cabin-030.webp',
  'assets/starlight-hall.png',
  'assets/lantern-bridge.png',
  'assets/moon-bay.png',
  'assets/windbell.png',
  'assets/farm.png',
  'assets/mine-rescue.png',
  'assets/gomoku.png',
];
const fixed = ['LICENSE', 'README.md', 'CHANGELOG.md', 'ENV_PROMPT.md', 'assets/icon.png', ...screenshots, 'describe.json'];
const files = [
  ...fixed, 'package.json',
  'dist/cabin-chat-peer.js', 'dist/cabin-chat.js', 'dist/cabin-commands.js', 'dist/cabin-council.js',
  'dist/cabin-desktop.js', 'dist/cabin-fullscreen.js', 'dist/cabin-link.js', 'dist/cabin-server.js',
  'dist/cabin-state.js', 'dist/cabin-turn.js', 'dist/cabin-visitors.js', 'dist/cabin-window.js',
  'dist/desktop-pair.js', 'dist/fullscreen-room.js', 'dist/loopback-url.js', 'dist/native-window.js', 'dist/world.js',
  'web/cabin-action-view.js', 'web/cabin-actions.js', 'web/cabin-app.css', 'web/cabin-app.html', 'web/cabin-app.js',
  'web/cabin-arcade-art.js', 'web/cabin-arcade-view.js', 'web/cabin-arcade.css', 'web/cabin-arcade.js',
  'web/cabin-hall-art.js', 'web/cabin-hall.js', 'web/cabin-hall.css',
  'web/cabin-arcade-motion.js', 'web/cabin-arcade-games.js', 'web/cabin-arcade-pixels.js', 'web/cabin-arcade-scenes.js',
  'web/cabin-blocks.js', 'web/cabin-blueprints.js', 'web/cabin-board.js', 'web/cabin-choreo.js', 'web/cabin-clock.js',
  'web/cabin-company.js', 'web/cabin-council-view.js', 'web/cabin-council.css', 'web/cabin-council.js',
  'web/cabin-desktop.css', 'web/cabin-desktop.js', 'web/cabin-figure.js', 'web/cabin-homestead-art.js',
  'web/cabin-homestead-plan.js', 'web/cabin-homestead-view.js', 'web/cabin-homestead.js', 'web/cabin-life.js',
  'web/cabin-moment-art.js', 'web/cabin-moment-view.js', 'web/cabin-moments.js', 'web/cabin-parlor-art.css',
  'web/cabin-parlor-art.js', 'web/cabin-parlor-data.js', 'web/cabin-parlor-view.js', 'web/cabin-parlor.css',
  'web/cabin-parlor.js', 'web/cabin-pocket.js', 'web/cabin-throw.js', 'web/cabin-world.css', 'web/cabin-world.js',
  'web/cabin-packs.js', 'web/cabin-plains.js', 'web/cabin-lodge.js', 'web/cabin-trail.js', 'web/cabin-trail-view.js', 'web/cabin-trail.css',
  'web/cabin-horizon.js', 'web/cabin-horizon.css', 'web/cabin-mine.js', 'web/cabin-mine.css',
  'web/cabin-team.js', 'web/cabin-teamwork.js', 'web/cabin-shaft.js', 'web/cabin-rescue.js',
  'web/cabin-picnic.js', 'web/cabin-sprinklers.js',
  'web/cabin-outings.js', 'web/cabin-agenda.js',
  'web/cabin-farm.js', 'web/cabin-farm.css', 'web/cabin-residence.js', 'web/cabin-satchel.js', 'web/cabin-journey.css',
  'web/custom-art.js', 'web/panel.css', 'web/panel.js', 'web/pine-needle.mp3', 'web/portal-layout.js',
  'web/sound.js', 'web/weather-audio.js',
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
const { version } = pkg;
const preview = process.argv[2] === '--preview';
assert.ok(process.argv.length === (preview ? 3 : 2), '用法 node scripts/release.mjs [--preview]');
if (preview) assert.match(version, /^\d+\.\d+\.\d+-preview\.[1-9]\d*$/, '仅限本地预览版本号');
else assert.match(version, /^\d+\.\d+\.\d+$/, '需要稳定版版本号，本地预览请使用 --preview');
assert.equal(contents.get('CHANGELOG.md').toString('utf8').match(/^## (\S+)/m)?.[1], version, '请核对更新记录的首个版本');
const output = join(root, 'out', version);
const zipName = `${name}-${version}.zip`;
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
assert.deepEqual(meta.screenshots, screenshots);
assert.equal(meta.webUiClient, 'web/panel.js');
assert.equal(meta.webUiStyle, 'web/panel.css');
assert.equal(meta.describe, 'describe.json');
const describe = JSON.parse(contents.get(meta.describe).toString('utf8'));
const tools = ['reply', 'status', 'enter', 'play', 'gather', 'craft', 'build', 'pause'];
assert.deepEqual(describe.tools.map(t => t.name).sort(), tools.map(t => 'nether_cabin_' + t).sort(), '请核对聊天工具');
const play = describe.tools.find(t => t.name === 'nether_cabin_play');
assert.deepEqual(play.parameters.properties.game.enum.toSorted(), ['bakery', 'ball', 'berries', 'bridge', 'fishing', 'four', 'gomoku', 'nap', 'paint', 'read', 'record', 'snowball', 'tv', 'volley']);
assert.deepEqual(describe.events.map(e => e.type), ['nether_cabin.turn']);
assert.deepEqual(describe.prompts.map(p => [p.key, p.role]), [['worlds.nether-cabin.envPrompt', 'envPrompt']]);
const normalize = text => text.replaceAll('\r\n', '\n');
const prompt = normalize(contents.get('ENV_PROMPT.md').toString('utf8'));
assert.ok(prompt.trim() && normalize(describe.prompts[0].content) === prompt, '环境提示词与 ENV_PROMPT.md 不一致');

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
