import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPocketBridge } from '../cortico-world-nether-cabin/web/cabin-pocket.js';

function deferredPhone() {
  const requests = [], releases = [];
  const adapter = {
    enabled: true,
    open(request) {
      return new Promise(resolve => {
        const { signal } = request;
        const accept = () => resolve({ signal, release: reason => releases.push({ signal, reason }) });
        requests.push({ ...request, accept });
      });
    },
  };
  return { adapter, requests, releases, bridge: createPocketBridge(adapter) };
}

test('pocket is off by default, requires explicit approval, and has no arcade control', async () => {
  let calls = 0;
  const open = () => { calls++; };
  for (const adapter of [undefined, {}, { enabled:true }, { open }, { enabled:1, open },
    { enabled:false, open }, { get enabled() { throw Error('offline'); }, open }]) {
    const bridge = createPocketBridge(adapter);
    assert.equal(bridge.available, false);
    assert.equal(await bridge.begin('tv'), false);
    assert.equal(bridge.active, false);
    bridge.end('leave');
  }
  const bridge = createPocketBridge({ enabled:true, open });
  for (const kind of ['gomoku', 'four', 'cinema', 'music', '__proto__', null, ['tv']]) {
    assert.equal(await bridge.begin(kind), false);
  }
  assert.equal(calls, 0);
});

test('pocket receives only the selected activity and its own lifecycle handles', async () => {
  const requests = [], releases = [];
  const bridge = createPocketBridge({
    enabled:true,
    open(request) {
      requests.push(request);
      return { signal:request.signal, release:reason => releases.push(reason) };
    },
  });
  assert.equal(bridge.available, true);
  for (const [kind, activity, reason] of [['tv', 'cinema', 'finish'], ['record', 'music', 'unexpected']]) {
    assert.equal(await bridge.begin(kind), true);
    const request = requests.at(-1);
    assert.deepEqual(Object.keys(request).sort(), ['activity', 'revoke', 'signal']);
    assert.equal(request.activity, activity);
    assert.equal(request.signal.aborted, false);
    assert.equal(bridge.active, true);
    assert.equal(await bridge.begin('record'), false);
    bridge.end(reason);
    bridge.end('leave');
    assert.equal(request.signal.aborted, true);
    assert.equal(bridge.active, false);
  }
  assert.equal(requests.length, 2);
  assert.deepEqual(releases, ['finish', 'interrupt']);
});

test('switch cancels an unanswered request immediately and late acceptance only closes the old seat', async () => {
  const { bridge, requests, releases } = deferredPhone();
  const first = bridge.begin('tv');
  assert.equal(await bridge.begin('tv'), false);
  assert.equal(bridge.active, false);
  bridge.end('switch');
  assert.equal(await first, false);
  const second = bridge.begin('record');
  const [old, next] = requests;
  assert.notEqual(old.signal, next.signal);
  next.accept();
  assert.equal(await second, true);
  old.accept();
  await Promise.resolve();
  old.revoke();
  assert.deepEqual(releases, [{ signal:old.signal, reason:'switch' }]);
  assert.equal(bridge.active, true);
  assert.equal(next.signal.aborted, false);
  bridge.end('leave');
  assert.deepEqual(releases[1], { signal:next.signal, reason:'leave' });
});

test('owner takeover of a pending or active player never calls its release handle', async () => {
  const { bridge, requests, releases } = deferredPhone();
  for (const pending of [true, false]) {
    const opened = bridge.begin('tv');
    const request = requests.at(-1);
    if (!pending) {
      request.accept();
      assert.equal(await opened, true);
    }
    request.revoke();
    if (pending) {
      assert.equal(await opened, false);
      request.accept();
      await Promise.resolve();
    }
    assert.equal(request.signal.aborted, true);
    assert.equal(bridge.active, false);
    bridge.end('leave');
  }
  assert.deepEqual(releases, []);
});

test('disabled while connecting, invalid or unrelated leases and broken callbacks leave the room usable', async () => {
  const { adapter, bridge, requests, releases } = deferredPhone();
  const pending = bridge.begin('record');
  adapter.enabled = false;
  requests[0].accept();
  assert.equal(await pending, false);
  assert.deepEqual(releases, [{ signal:requests[0].signal, reason:'interrupt' }]);
  adapter.enabled = true;
  let foreign = 0;
  for (const open of [() => null, () => true, () => { throw Error('offline'); },
    async () => { throw Error('offline'); }, ({signal}) => ({ signal }),
    () => ({ signal:requests[0].signal, release() { foreign++; } })]) {
    adapter.open = open;
    assert.equal(await bridge.begin('record'), false);
    assert.equal(bridge.active, false);
  }
  assert.equal(foreign, 0);
  for (const release of [() => { throw Error('closed'); }, async () => { throw Error('closed'); }]) {
    adapter.open = ({signal}) => ({ signal, release });
    assert.equal(await bridge.begin('record'), true);
    bridge.end('finish');
    assert.equal(bridge.active, false);
  }
});

test('a phone that never answers times out, even if it accepts after the deadline', async t => {
  let timeout;
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => {
    timeout = { callback, ms };
    return timeout;
  });
  t.mock.method(globalThis, 'clearTimeout', handle => { handle.cleared = true; });
  const { bridge, requests, releases } = deferredPhone();
  const first = bridge.begin('record');
  assert.equal(timeout.ms, 5000);
  timeout.callback();
  assert.equal(await first, false);
  assert.equal(timeout.cleared, true);
  requests[0].accept();
  await Promise.resolve();
  assert.deepEqual(releases, [{ signal:requests[0].signal, reason:'interrupt' }]);
  const next = bridge.begin('tv');
  requests[1].accept();
  assert.equal(await next, true);
  assert.equal(timeout.cleared, true);
  bridge.end('leave');
});
