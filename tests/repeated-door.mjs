import { test } from 'node:test';
import {enterRoom} from './enter-room.mjs';
import assert from 'node:assert/strict';
import { startPreviewPair } from '../scripts/preview-pair.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { resolveDuoStageDir } from '../scripts/duo-stage.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import {newTrail} from '../cortico-world-nether-cabin/web/cabin-packs.js';

const stageDir = resolveDuoStageDir();
const inStage = !!stageDir && fs.existsSync(path.join(stageDir, 'web', 'cabin-view.js'));
const linkedSkip = stageDir
  ? false
  : 'Set DUO_STAGE_DIR to cortico-world-duo-stage to run cross-world linkage tests';

let DuoStageWorld;
if (stageDir) {
  ({ DuoStageWorld } = await import(pathToFileURL(path.join(stageDir, 'dist', 'world.js')).href));
}

function temporaryHome(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-preview-'));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const setConsole = (port) => fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ web: { port } }));
  const world = cabin.create({ dataDir, botName: '青团', cfg: { port: 0, enabled: true } });
  context.after(async () => {
    await world.stop();
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('cabin-preview-')) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  return { world, setConsole };
}

async function pair(context, linked = false, mini = false) {
  const { world, setConsole } = temporaryHome(context);
  await world.start();
  const demo = await startPreviewPair({
    world, stageDir, setConsole, linked, test:true,
    native:mini ? undefined : process.env.COOPANION_DESKTOP_PET_WEB,
  });
  context.after(demo.stop);
  return demo;
}

for (let i=1;i<=80;i++) for (const pollInside of [true, false]) {
  test(
    ('#'+i+' ')+ 'host-only cabin returns to stage when leaving ' + (pollInside ? 'during suppression' : 'before the first poll'),
    { skip: linkedSkip },
    async (context) => {
      const { world, stage, opened } = await pair(context);
      const visit = await stage.visitTwilightWorld({ worldId: world.id, role: 'both' });
      assert.equal(visit.ok, true, visit.reason);
      assert.deepEqual(visit.roles, ['host']);
      assert.deepEqual(opened, inStage ? [] : [['host', world.status().openUrl]]);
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
      assert.equal(opened.length, inStage ? 0 : 1);
    },
  );
}
