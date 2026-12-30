import { randomUUID } from 'node:crypto';
import { consoleOrigin, inspectLink, originFor, panelAt, PET, SELF } from './cabin-link.js';

const status = origin => panelAt(origin, SELF + 'status');
const validId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);
const busy = () => Error('伙伴已在另一扇地狱门或舞台，请先让它回来。');

// Each extension controls only its own native window. A configured port alone
// is never authority to send hide/close/open commands to another Coo.
export class DesktopPair {
  instance = randomUUID();
  offer = null;
  loan = null;
  misses = 0;

  constructor(world) { this.world = world; }

  get origin() {
    const { dataDir, cfg } = this.world.opts;
    return consoleOrigin(dataDir, cfg.consolePort);
  }

  status() {
    const ticket = this.offer;
    return {
      desktopInstance: this.instance,
      desktopBorrowed: this.loan?.id ?? null,
      desktopOffer: ticket && !ticket.returning ? { id:ticket.id, target:ticket.target } : null,
    };
  }

  async invite(guest) {
    const partner = this.world.opts.cfg.guestConsolePort;
    if (!partner || this.offer || guest === null) return;
    const origin = this.origin, peer = originFor(partner);
    if (!origin || peer === origin) return;
    const info = await status(peer).catch(() => null);
    if (!validId(info?.desktopInstance)) {
      throw Error('请确认伙伴也已启用支持双宠接管的木屋，或先用单宠开门。');
    }
    if (info.active || info.desktopOpen || info.desktopBorrowed || info.pendingRestore) throw busy();
    const ticket = this.offer = { id:randomUUID(), target:info.desktopInstance, peer };
    try {
      const result = await panelAt(peer, SELF + 'lendDesktop', [{
        id:ticket.id, target:ticket.target, from:Number(new URL(origin).port), guest,
      }], 6500);
      if (result?.accepted !== ticket.id) throw Error(result?.reason || '伙伴未能进入地狱门。');
      ticket.accepted = true;
      this.misses = 0;
    } catch (err) {
      await this.release();
      throw err;
    }
  }

  async release() {
    const ticket = this.offer;
    if (!ticket) return;
    ticket.returning = true;
    const info = await status(ticket.peer);
    if (info?.desktopInstance === ticket.target && info.desktopBorrowed === ticket.id) {
      const reply = await panelAt(ticket.peer, SELF + 'returnDesktop',
        [{ id:ticket.id, target:ticket.target }], 20000);
      if (reply?.returned !== ticket.id) throw Error('伙伴正在恢复原窗，请稍后重试。');
    }
    this.offer = null;
  }

  async offered(loan) {
    const owner = await status(loan.owner);
    return (owner?.desktopOpen || owner?.desktopRoom) && owner.mode === 'standalone' &&
      owner.desktopOffer?.id === loan.id && owner.desktopOffer.target === this.instance;
  }

  async panel(method, request) {
    const world = this.world, desk = world.desktop;
    try {
      if (request?.target !== this.instance || !validId(request.id)) throw busy();
      if (method === 'returnDesktop') {
        const loan = this.loan;
        if (loan?.id === request.id) {
          if (await this.offered(loan)) throw busy();
          await this.giveBack(loan);
        }
        return { returned:request.id };
      }
      // Refuse before enqueueing: two simultaneously opening gates must
      // never wait for one another's local window queue.
      const partner = world.opts.cfg.guestConsolePort;
      if (!world.running || desk.open || desk.original || world.active || this.loan ||
          (partner && partner !== request.from)) throw busy();
      const owner = originFor(request.from), origin = this.origin;
      if (!origin || owner === origin) throw busy();
      const loan = { id:request.id, owner };
      this.loan = loan;
      return await desk.run(async () => {
        try {
          const [link, offered, pet] = await Promise.all([
            inspectLink(origin, world.server?.actualPort, this.instance), this.offered(loan),
            panelAt(origin, PET + 'state'),
          ]);
          if (!offered || !link.native || link.mode !== 'standalone' || desk.open || world.active ||
              this.loan !== loan || !world.running || (request.guest && new URL(pet.url).origin !== request.guest)) throw busy();
          await desk.native.hide(origin, world.server?.openUrl() ?? null, this.instance);
          if (!(await this.offered(loan))) throw busy();
          this.misses = 0;
          return { accepted:loan.id };
        } catch (error) {
          if (this.loan === loan) {
            this.loan = null;
            await desk.restoreLocal();
          }
          throw error;
        }
      });
    } catch (error) { return { ok:false, reason:error.message }; }
  }

  giveBack(loan) {
    return this.world.desktop.run(async () => {
      if (this.loan !== loan) return;
      this.loan = null;
      await this.world.desktop.restoreLocal();
    });
  }

  // A killed owner cannot send a return command. Both ends watch the same
  // short-lived claim, including while inside the room or stowed.
  async watch() {
    const { loan, offer } = this;
    if (!loan && (!offer?.accepted || offer.returning)) return;
    let alive;
    try {
      if (loan) {
        const link = await inspectLink(this.origin, this.world.server?.actualPort, this.instance);
        if (this.loan !== loan) return;
        this.world.link = link;
        alive = link.mode === 'standalone' && link.native && await this.offered(loan);
      } else {
        const peer = await status(offer.peer);
        alive = peer?.desktopInstance === offer.target && peer.desktopBorrowed === offer.id;
      }
      this.misses = 0;
    } catch {
      if (++this.misses < 3) return;
    }
    if (alive || loan !== this.loan || offer !== this.offer || offer?.returning) return;
    if (loan) await this.giveBack(loan);
    else await this.world.desktop.stop();
  }
}
