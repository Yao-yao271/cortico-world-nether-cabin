import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mode = process.argv[2] ?? '--core';
if (process.argv.length > 3 || !['--core', '--all', '--linked', '--ui'].includes(mode)) {
  throw new Error('Usage: node scripts/test.mjs [--core|--all|--linked|--ui]');
}

function resolveDuoStageDir() {
  const candidates = [
    process.env.DUO_STAGE_DIR,
    resolve(root, '..', 'cortico-world-duo-stage'),
  ].filter(Boolean);
  for (const base of candidates) {
    const nested = join(base, 'cortico-world-duo-stage');
    if (existsSync(join(nested, 'dist', 'stage-server.js'))) return nested;
    if (existsSync(join(base, 'dist', 'stage-server.js'))) return base;
  }
  return '';
}

function run(args, extraEnv = {}) {
  const child = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    stdio: 'inherit',
  });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}

if (mode === '--ui') {
  if (!process.env.DUO_UI_LIB) {
    throw new Error('Set DUO_UI_LIB to the playwright module directory before running --ui.');
  }
  run(['tests/cabin-ui-check.mjs']);
} else if (mode === '--linked') {
  const stageDir = resolveDuoStageDir();
  if (!stageDir) {
    throw new Error('Set DUO_STAGE_DIR to the cortico-world-duo-stage directory before running --linked.');
  }
  run(['--test', '--test-reporter=spec', join('tests', 'portal-cabin.test.mjs')], {
    DUO_STAGE_DIR: stageDir,
  });
} else {
  const allFiles = readdirSync(join(root, 'tests'))
    .filter((name) => name.endsWith('.test.mjs'))
    .sort();
  const files = mode === '--all' ? allFiles : allFiles.filter((name) => name !== 'portal-cabin.test.mjs');
  if (!files.length) throw new Error('No test files found under tests/');
  const stageDir = resolveDuoStageDir();
  console.log(mode, files.length, 'test file(s)');
  run(
    ['--test', '--test-reporter=spec', ...files.map((name) => join('tests', name))],
    stageDir ? { DUO_STAGE_DIR: stageDir } : {},
  );
}
