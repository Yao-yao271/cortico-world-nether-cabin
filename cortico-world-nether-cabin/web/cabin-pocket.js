// The trusted host can opt in. No discovery, media, or room identity crosses this boundary.
export function createPocketBridge(adapter = null) {
  let current = null;

  function available() {
    try { return adapter?.enabled === true && typeof adapter.open === 'function'; }
    catch { return false; }
  }

  async function release(slot) {
    if (slot.revoked || !slot.lease) return;
    try { await slot.lease.release(slot.controller.signal.reason); }
    catch { /* A disconnected phone must not block the return to the desktop. */ }
  }

  function close(slot, reason) {
    if (!slot || slot !== current) return;
    current = null;
    clearTimeout(slot.timer);
    slot.resolve(false);
    slot.controller.abort(reason);
    void release(slot);
  }

  async function connect(slot, activity) {
    const { signal } = slot.controller;
    // A handoff to the owner cancels even a pending request, without stopping their player.
    const revoke = () => {
      slot.revoked = true;
      close(slot, 'interrupt');
    };
    try {
      const lease = await adapter.open({ activity, signal, revoke });
      if (lease?.signal !== signal || typeof lease.release !== 'function') return close(slot, 'interrupt');
      slot.lease = lease;
      // An adapter can resolve after a switch. Only release the matching, obsolete session.
      if (signal.aborted) return release(slot);
      if (!available()) return close(slot, 'interrupt');
      clearTimeout(slot.timer);
      slot.resolve(true);
    } catch {
      close(slot, 'interrupt');
    }
  }

  return {
    get available() { return available(); },
    get active() { return !!current?.lease && available(); },
    begin(kind) {
      const activity = kind === 'tv' ? 'cinema' : kind === 'record' ? 'music' : null;
      if (!activity || current || !available()) return Promise.resolve(false);
      return new Promise(resolve => {
        const slot = current = { controller: new AbortController(), resolve };
        slot.timer = setTimeout(() => close(slot, 'interrupt'), 5000);
        void connect(slot, activity);
      });
    },
    end(reason) {
      close(current, ['leave', 'finish', 'switch'].includes(reason) ? reason : 'interrupt');
    },
  };
}
