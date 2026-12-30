import { randomUUID } from 'node:crypto';
import { consoleOrigin, originFor, panelAt, SELF } from './cabin-link.js';
import { cleanCommand, cleanResult } from './cabin-chat.js';

const fail=code=>({ok:false,code});
const validId=id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const same=(a,b)=>a?.id===b.id && a.host===b.host && a.guest===b.guest;
const call=(origin,method,arg,ms)=>panelAt(origin,SELF+method,[arg],ms);
// Both console identity probes and the one-use callback can hit cold starts
// while the two renderers open. Bound the whole read, not just the first hop.
const READ_MS=1100;

// Keep per-turn environment reads short, even when the other console hangs.
// Aborting also settles callers whose local implementation ignores its signal.
async function bounded(job,ms,work,signal) {
  const controller=job.controller=new AbortController();
  const cancel=()=>controller.abort('cancelled');
  const timer=setTimeout(()=>controller.abort('timeout'),ms);
  const aborted=new Promise(resolve=>controller.signal.addEventListener('abort',
    ()=>resolve(fail(controller.signal.reason)),{once:true}));
  signal?.addEventListener('abort',cancel,{once:true});
  try {
    return await Promise.race([aborted,work(controller.signal)]);
  } catch (err) {
    return fail(err?.name==='TimeoutError'?'timeout':'peer');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}

export class CabinChatPeer {
  instance=randomUUID();
  outgoing=new Map();
  incoming=new Map();

  constructor(world) { this.world=world; }

  get isGuest() { return this.world.council.role==='guest'; }

  // Resolve both endpoints exclusively from this installation. A desktop loan
  // never grants chat access or overrides a missing reciprocal configuration.
  pair() {
    const {opts:{cfg,dataDir},running,council,desktop}=this.world;
    const role=council.role;
    if (!running || !['host','guest'].includes(role)) return null;
    const own=consoleOrigin(dataDir,cfg.consolePort), peer=originFor(cfg.guestConsolePort);
    if (!own || own===peer) return null;
    const {loan,offer}=desktop?.pair || {};
    if (loan && (role!=='guest' || loan.owner!==peer)) return null;
    if (offer && (role!=='host' || offer.peer!==peer || offer.returning)) return null;
    const local=Number(new URL(own).port);
    const from=role==='guest'?local:cfg.guestConsolePort, to=role==='guest'?cfg.guestConsolePort:local;
    return {own,peer,from,to,role};
  }

  current(job) {
    const now=this.pair();
    return now && job.pair.role===now.role && job.pair.from===now.from && job.pair.to===now.to &&
      !job.controller.signal.aborted && job.instance===this.instance;
  }

  async request(command,signal) {
    const input=cleanCommand(command);
    if (!input) return fail('invalid');
    if (signal?.aborted) return fail('cancelled');
    let pair;
    try { pair=this.pair(); } catch { return fail('peer'); }
    if (pair?.role!=='guest') return fail('peer');
    const read=input.action==='status';
    if ([...this.outgoing.values()].some(job=>job.read===read)) return fail('busy');
    const id=randomUUID(), job={pair,instance:this.instance,input,read};
    this.outgoing.set(id,job);
    try {
      return await bounded(job,read?READ_MS:21000,async signal=>{
        const ready=origin=>call(origin,'chatReady',{from:pair.from,to:pair.to},1100);
        const [self,host]=await Promise.all([ready(pair.own),ready(pair.peer)]);
        if (!this.current(job) || self?.ok!==true || self.instance!==this.instance || self.role!=='guest' ||
            host?.ok!==true || host.role!=='host' || !validId(host.instance) || host.instance===this.instance) return fail('peer');
        const ticket=job.ticket={id,guest:this.instance,host:host.instance};
        signal.addEventListener('abort',()=>{
          void call(pair.peer,'chatCancel',ticket,600).catch(()=>{});
        },{once:true});
        const reply=await call(pair.peer,'chatRun',ticket,read?READ_MS:21500);
        if (!this.current(job) || !job.receipt || reply?.ok!==true || reply.receipt!==job.receipt) return fail('peer');
        return cleanResult(reply.result) || fail('peer');
      },signal);
    } finally { this.outgoing.delete(id); }
  }

  async panel(method,arg) {
    try {
      const pair=this.pair();
      if (!pair) return fail('peer');
      if (method==='chatReady') {
        if (arg?.from!==pair.from || arg?.to!==pair.to) return fail('peer');
        return {ok:true,role:pair.role,instance:this.instance};
      }
      if (!validId(arg?.id) || !validId(arg.host) || !validId(arg.guest) ||
          arg.host===arg.guest || arg[pair.role]!==this.instance) return fail('peer');
      const ticket={id:arg.id,guest:arg.guest,host:arg.host};
      if (method==='chatClaim' && pair.role==='guest') {
        const job=this.outgoing.get(ticket.id);
        if (!job || !validId(arg.challenge) || !same(job.ticket,ticket) ||
            job.receipt || !this.current(job)) return fail('peer');
        // A command is released exactly once, on a callback to the guest. The
        // receipt binds the result to that callback, not merely to a public id.
        job.receipt=randomUUID();
        return {ok:true,challenge:arg.challenge,receipt:job.receipt,command:job.input};
      }
      if (pair.role!=='host') return fail('peer');
      const pending=this.incoming.get(ticket.id);
      if (method==='chatCancel') {
        if (!pending || !same(pending.ticket,ticket)) return fail('peer');
        pending.controller.abort('cancelled');
        return {ok:true};
      }
      if (method!=='chatRun') return fail('peer');
      if (pending || this.incoming.size>=2) return fail('busy');
      const job={pair,ticket,instance:this.instance};
      this.incoming.set(ticket.id,job);
      try {
        return await bounded(job,20200,async signal=>{
          // A replay of an old claim cannot authorize a new execution.
          const challenge=randomUUID();
          const claim=await call(pair.peer,'chatClaim',{...ticket,challenge},1000);
          if (!this.current(job) || claim?.ok!==true || claim.challenge!==challenge || !validId(claim.receipt))
            return fail('peer');
          const command=cleanCommand(claim.command);
          if (!command) return fail('invalid');
          // Always execute locally. Re-entering the guest router would loop.
          const result=await this.world.runCabinChat(command,signal);
          if (!this.current(job)) return fail('peer');
          return {ok:true,receipt:claim.receipt,result:cleanResult(result) || fail('peer')};
        });
      } finally { this.incoming.delete(ticket.id); }
    } catch { return fail('peer'); }
  }

  stop() {
    this.instance=randomUUID();
    for (const pending of [this.incoming,this.outgoing]) {
      for (const job of pending.values()) job.controller.abort('cancelled');
      pending.clear();
    }
  }
}
