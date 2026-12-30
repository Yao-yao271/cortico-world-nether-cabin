import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

function sandbox(t, script) {
  const root = mkdtempSync(join(tmpdir(), '木屋 联调 '));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const repo = join(root, 'cabin');
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  copyFileSync(new URL('../scripts/' + script, import.meta.url), join(repo, 'scripts', script));
  return repo;
}

test('only explicit linkage discovers sibling stage checkouts, including paths with spaces', async t => {
  const repo = sandbox(t, 'duo-stage.mjs');
  const checkout = join(repo, '..', 'cortico-world-duo-stage');
  const stage = join(checkout, 'cortico-world-duo-stage');
  mkdirSync(join(stage, 'dist'), { recursive: true });
  writeFileSync(join(stage, 'dist', 'stage-server.js'), '// fixture');
  const { resolveDuoStageDir } = await import(pathToFileURL(join(repo, 'scripts', 'duo-stage.mjs')));
  const previous = process.env.DUO_STAGE_DIR;
  t.after(() => {
    if (previous == null) delete process.env.DUO_STAGE_DIR;
    else process.env.DUO_STAGE_DIR = previous;
  });
  delete process.env.DUO_STAGE_DIR;
  assert.equal(resolveDuoStageDir(), '');
  assert.equal(resolveDuoStageDir({ allowSibling: true }), stage);
  process.env.DUO_STAGE_DIR = repo;
  assert.equal(resolveDuoStageDir({ allowSibling: true }), '');
  process.env.DUO_STAGE_DIR = checkout;
  assert.equal(resolveDuoStageDir(), stage);
  assert.equal(resolveDuoStageDir({ requireRoom: true }), '');
  mkdirSync(join(stage, 'web'));
  writeFileSync(join(stage, 'web', 'cabin-view.js'), '// fixture');
  process.env.DUO_STAGE_DIR = stage;
  assert.equal(resolveDuoStageDir({ requireRoom: true }), stage);
});

test('Windows ZIP verifies assets, SHA256 and prompts, and leaves the last good build intact',
  { skip: process.platform !== 'win32' && 'requires Windows tar.exe' }, t => {
    const repo = sandbox(t, 'release.mjs');
    const name = 'cortico-world-nether-cabin';
    const src = new URL('../' + name + '/', import.meta.url);
    const pkg = JSON.parse(readFileSync(new URL('package.json', src)));
    const target = join(repo, name);
    for (const file of ['package.json', ...pkg.files]) {
      cpSync(new URL(file, src), join(target, file), { recursive: true });
    }
    writeFileSync(join(target, 'web', 'debug.local.json'), '{}');
    const opts = { cwd: repo, windowsHide: true, encoding: 'utf8', stdio: 'pipe' };
    const preview=pkg.version.includes('-preview.');
    const pack = () => execFileSync(process.execPath, ['scripts/release.mjs', ...(preview?['--preview']:[])], opts);
    if (preview) assert.throws(()=>execFileSync(process.execPath,['scripts/release.mjs'],opts),/稳定版版本号/);
    const out = join(repo, 'out', pkg.version);
    const file = name + '-' + pkg.version + '.zip';
    const zip = join(out, file);
    pack();
    const entries = execFileSync('tar.exe', ['-tf', zip], opts).trimEnd().split(/\r?\n/);
    assert.equal(pkg.cortico.screenshots.length, 8);
    assert.equal(entries.length, 108);
    assert.deepEqual(entries.filter(file=>file.startsWith('assets/')).sort(), [pkg.cortico.icon, ...pkg.cortico.screenshots].sort());
    for (const name of ['packs.js','plains.js','lodge.js','trail.js','trail-view.js','trail.css',
        'team.js','teamwork.js','shaft.js','rescue.js','picnic.js','sprinklers.js','outings.js','agenda.js',
        'farm.js','farm.css','horizon.js','horizon.css','mine.js','mine.css','residence.js','satchel.js','journey.css',
        'arcade-games.js','arcade-motion.js','arcade-scenes.js','arcade-pixels.js',
        'hall.js','hall-art.js','hall.css']) {
      assert.ok(entries.includes('web/cabin-'+name));
    }
    assert.ok(!entries.includes('web/debug.local.json'));
    for (const item of ['package.json', 'ENV_PROMPT.md', 'web/pine-needle.mp3', 'web/cabin-pocket.js', ...pkg.cortico.screenshots]) {
      assert.ok(entries.includes(item), item);
    }
    const sum = () => createHash('sha256').update(readFileSync(zip)).digest('hex');
    const check = () => readFileSync(join(out, 'SHA256SUMS.txt'), 'utf8').trimEnd();
    const digest = sum();
    assert.equal(check(), digest + '  ' + file);
    writeFileSync(join(target, 'ENV_PROMPT.md'), 'stale');
    assert.throws(pack, /ENV_PROMPT.md/);
    writeFileSync(join(target, 'web', 'pine-needle.mp3'), '');
    assert.throws(pack, /pine-needle.mp3/);
    assert.equal(sum(), digest);
    assert.equal(check(), digest + '  ' + file);
  });
