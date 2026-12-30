import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import definition from '../cortico-world-nether-cabin/dist/world.js';
import { editCabin, readCabin } from '../cortico-world-nether-cabin/dist/cabin-state.js';

function fixture(context, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nether-world-'));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const world = definition.create({
    dataDir, cfg: { enabled:true, port:0 }, botName:'小猫',
    openBrowser: () => { throw new Error('Unexpected browser launch'); },
    ...options,
  });
  context.after(async () => {
    await world.stop();
    fs.rmSync(root, {recursive:true, force:true});
  });
  return world;
}

function request(world, endpoint, options = {}) {
  return fetch(new URL('/api/' + endpoint, world.status().openUrl), {
    headers: {authorization:'Bearer ' + world.server.authToken}, ...options,
  });
}

test('standalone manifest, defaults, panel and status match the Twilight declaration', async context => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../cortico-world-nether-cabin/package.json', import.meta.url)));
  assert.equal(pkg.cortico.api, 6);
  assert.equal(definition.id, pkg.cortico.worldId);
  assert.equal(definition.defaults().enabled, false);
  const world = fixture(context);
  await Promise.all([world.start(), world.start()]);
  const ui = world.webUi();
  assert.deepEqual(world.tools().map(({name,tags}) => ({name,tags})), definition.describe.tools.map(({name,tags})=>({name,tags})));
  assert.deepEqual(world.tools().map(t=>t.name),['reply','status','enter','play','gather','craft','build','pause'].map(s=>'nether_cabin_'+s));
  assert.equal(ui.promptDocs[0].role,'envPrompt');
  assert.equal(definition.describe.prompts[0].content,fs.readFileSync(ui.promptDocs[0].path,'utf8').replaceAll('\r\n','\n'));
  assert.match((await world.envPromptVars())['cabin.state'],/尚未进屋/);
  const entry = pkg.cortico.twilightPortal.directEntry;
  assert.equal(ui.panels[0].id, entry.panel);
  const invoke = method => ui.invoke(entry.panel, method, []);
  assert.equal((await invoke(entry.statusMethod)).active, false);
  const entered = await invoke(entry.enterMethod);
  assert.equal(entered.active, true);
  assert.equal(entered.openUrl, 'http://127.0.0.1:' + entered.port + '/cabin');
  assert.equal(world.webUi().lamps[0].state, 'online');
  assert.equal((await invoke(entry.leaveMethod)).active, false);
  assert.equal((await ui.invoke('cabin', 'open', [{launch:false}])).opened, false);
  await assert.rejects(invoke('unknown'));
  await assert.rejects(ui.invoke('other', 'enter', []));
  await world.stop();
  assert.equal(world.status().running, false);
  assert.equal(world.status().openUrl, null);
});

test('stopping during startup leaves no stale running flag or listener', async context => {
  const world = fixture(context);
  await Promise.all([world.start(), world.stop()]);
  assert.equal(world.status().running, false);
  assert.equal(world.status().active, false);
  assert.equal(world.status().port, null);
  await world.start();
  assert.equal(world.status().running, true);
});

test('disabled world stays dormant and a port conflict chooses a working loopback URL', async context => {
  const disabled = fixture(context, {cfg:definition.defaults()});
  await disabled.start();
  assert.equal(disabled.status().port, null);
  const first = fixture(context);
  await first.start();
  const second = fixture(context, {cfg:{port:first.status().port, guestName:'海星', defaultDuo:false}});
  await second.start();
  assert.notEqual(second.status().port, first.status().port);
  const meta = await (await request(second, 'cabin-meta')).json();
  assert.equal(meta.openUrl, second.status().openUrl);
  assert.equal(meta.defaultDuo, false);
  assert.equal(meta.pets.host.name, '小猫');
  assert.equal(meta.pets.guest.name, '海星');
  assert.equal((await fetch(meta.openUrl)).status, 200);
  for (const action of ['enter', 'leave']) {
    assert.equal((await request(second, 'cabin/' + action, {method:'POST', headers:{}})).status, 401);
    assert.equal((await request(second, 'cabin/' + action, {method:'POST'})).status, 200);
    assert.equal(second.status().active, action === 'enter');
    assert.equal(first.status().active, false);
  }
});

test('old saves in both former locations remain untouched and new work survives restarts', async context => {
  const world = fixture(context);
  const {dataDir} = world.opts;
  const oldFiles = [dataDir, path.dirname(dataDir)].map(folder => path.join(folder, 'duo-stage-bubbles.json.cabin.json'));
  const old = editCabin(readCabin(null), {op:'saveLayout', cols:12, blocks:[
    {type:'oak', row:0, col:3, layer:'fg'},
  ]}).data;
  for (const file of oldFiles) fs.writeFileSync(file, old);
  const save = path.join(dataDir, 'nether-cabin.json');
  await world.start();
  assert.equal(world.server.cabin.layout, null);
  assert.equal(fs.existsSync(save), false);
  const reply = await request(world, 'cabin-state', {method:'POST', body:JSON.stringify({
    op:'saveLayout', cols:12, blocks:[{type:'glass', row:0, col:4, layer:'fg'}],
  })});
  assert.equal(reply.status, 200);
  await world.stop();
  await world.start();
  assert.equal(world.server.cabin.layout.blocks[0].type, 'glass');
  assert.equal(world.status().blocks, 1);
  for (const file of oldFiles) assert.ok(fs.readFileSync(file).equals(Buffer.from(old)));
});

test('the 12 independent artwork slots accept raster art, reload and reset', async context => {
  const world = fixture(context);
  await world.start();
  const art = await (await request(world, 'custom-art')).json();
  assert.equal(art.slots.length, 12);
  assert.ok(!art.slots.includes('sprout'));
  const png = fs.readFileSync(new URL('../cortico-world-nether-cabin/assets/icon.png', import.meta.url));
  const endpoint = 'custom-art/portal';
  assert.equal((await request(world, endpoint, {method:'POST',body:'<svg/>'})).status, 400);
  assert.equal((await request(world, endpoint, {method:'POST',body:png})).status, 200);
  await world.stop();
  await world.start();
  const file = await request(world, endpoint);
  assert.equal(file.headers.get('content-type'), 'image/png');
  assert.ok(Buffer.from(await file.arrayBuffer()).equals(png));
  assert.equal((await request(world, endpoint, {method:'DELETE'})).status, 200);
  assert.equal((await request(world, endpoint)).status, 404);
});
