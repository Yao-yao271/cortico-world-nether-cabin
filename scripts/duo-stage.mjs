import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const name = 'cortico-world-duo-stage';

// Only explicit linkage and the preview may discover a neighbouring checkout.
export function resolveDuoStageDir({ allowSibling = false, requireRoom = false } = {}) {
  const base = process.env.DUO_STAGE_DIR || (allowSibling && resolve(import.meta.dirname, '../..', name));
  if (!base) return '';
  for (const dir of [resolve(base, name), resolve(base)]) {
    if (!existsSync(join(dir, 'dist', 'stage-server.js'))) continue;
    if (!requireRoom || existsSync(join(dir, 'web', 'cabin-view.js'))) return dir;
  }
  return '';
}
