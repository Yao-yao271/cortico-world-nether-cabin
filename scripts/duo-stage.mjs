import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const name = 'cortico-world-duo-stage';

// Only explicit linkage and the preview may discover a neighbouring checkout.
export function resolveDuoStageDir({ allowSibling = false } = {}) {
  const base = process.env.DUO_STAGE_DIR || (allowSibling && resolve(import.meta.dirname, '../..', name));
  if (!base) return '';
  for (const dir of [resolve(base, name), resolve(base)]) {
    if (existsSync(join(dir, 'dist', 'stage-server.js'))) return dir;
  }
  return '';
}
