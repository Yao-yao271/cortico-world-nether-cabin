import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDuoStageDir } from './duo-stage.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const mode = process.argv[2] ?? '--core';
if (process.argv.length > 3 || !['--core', '--all', '--linked', '--ui'].includes(mode)) {
  throw new Error('Usage: node scripts/test.mjs [--core|--all|--linked|--ui]');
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
  run(['tests/trail-ui-check.mjs']);
  run(['tests/journey-ui-check.mjs']);
  run(['tests/background-journey-ui-check.mjs']);
  run(['tests/teamwork-ui-check.mjs']);
  run(['tests/outings-ui-check.mjs']);
  run(['tests/desktop-ui-check.mjs']);
  run(['tests/company-ui-check.mjs']);
  run(['tests/moments-ui-check.mjs']);
  run(['tests/actions-ui-check.mjs']);
  run(['tests/homestead-ui-check.mjs']);
  run(['tests/council-ui-check.mjs']);
  run(['tests/parlor-ui-check.mjs']);
  run(['tests/arcade-ui-check.mjs']);
} else if (mode === '--linked') {
  const stageDir = resolveDuoStageDir({ allowSibling: true });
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
  console.log(mode, files.length, 'test file(s)');
  // Several integration suites launch separate Edge and local Coo instances.
  // Avoid saturating the stage watcher during simultaneous cold starts.
  const parallel = process.env.DUO_UI_LIB ? ['--test-concurrency=4'] : [];
  run(['--test', '--test-reporter=spec', ...parallel, ...files.map((name) => join('tests', name))]);
}
