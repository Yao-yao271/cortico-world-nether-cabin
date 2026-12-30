import { randomUUID } from 'node:crypto';

const WORLD = 'nether-cabin';
const EVENT = 'nether_cabin.turn';
const fields = ['place', 'style', 'priority', 'line'];

function hasStrings(value, names) {
  return value !== null && typeof value === 'object' &&
    [null, Object.prototype].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === names.length &&
    names.every(name => typeof Object.getOwnPropertyDescriptor(value, name)?.value === 'string');
}

export function cleanChoice(raw) {
  if (!hasStrings(raw, fields)) return null;
  const { place, style, priority } = raw;
  if (!['pine', 'creek', 'maple'].includes(place) || !['hearth', 'garden', 'watch'].includes(style) ||
      !['wood', 'stone', 'split'].includes(priority)) return null;
  // Check the untrimmed input first so an invisible suffix cannot smuggle markup or controls.
  if (raw.line.length > 72 || !/^[\p{Script=Han}0-9０-９ ，。！？、：；“”‘’「」《》（）…—～,!?~]+$/u.test(raw.line)) return null;
  const line = raw.line.trim();
  if (!/\p{Script=Han}/u.test(line) || [...line].length > 36) return null;
  return { place, style, priority, line };
}

function withdraw(turn) {
  if (!turn.cancelled || turn.delivered || !turn.cursor) return;
  try {
    void Promise.resolve(turn.host.withdrawPending?.(turn.cursor)).catch(() => {});
  } catch { /* A stopped host may no longer own this queue. */ }
}

export class CabinTurn {
  pending = null;

  async ask(host, brief, signal, timeout = 45000) {
    if (signal?.aborted) throw Error('木屋回合已取消。');
    if (this.pending) throw Error('已有一个木屋回合在等待回答。');
    if (typeof host?.pushEvent !== 'function' || typeof brief !== 'string' || !brief.trim()) {
      throw Error('当前无法发起木屋回合。');
    }
    if (!Number.isFinite(timeout) || timeout <= 0) throw Error('木屋回合已超时。');
    const requestId = randomUUID();
    const event = {
      source: WORLD, type: EVENT, origin: 'external', ts: new Date().toISOString(),
      senderKey: WORLD, meta: { requestId },
      text: '[木屋内部活动] ' + brief.trim() + '\n本轮 requestId=' + requestId +
        '。请按自己的性格，只调用一次 nether_cabin_reply 回答本轮，原样填写 requestId。' +
        '台词只说眼前的木屋活动，不透露私密信息，不要外发、另行发言或重复回复。',
    };
    return new Promise((resolve, reject) => {
      const turn = this.pending = { requestId, host, deadline: performance.now()+timeout };
      const abort = () => turn.finish('木屋回合已取消。', true);
      const timer = setTimeout(() => turn.finish('木屋回合已超时。', true), timeout);
      turn.finish = (reason, cancelled=false) => {
        if (this.pending !== turn) return;
        this.pending = null;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        turn.cancelled = cancelled;
        withdraw(turn);
        if (reason) reject(Error(reason));
        else resolve(turn.choice);
      };
      signal?.addEventListener('abort', abort, { once:true });
      // A synchronous host can dispatch the tool before pushEvent's receipt arrives.
      // A late receipt still belongs to this turn, including after cancellation.
      const send = async () => {
        try {
          const saved = await host.pushEvent(event, { trigger:'flush' });
          if (saved?.contextDelivery !== 'deliver' || !Number.isSafeInteger(saved.cursor) || saved.cursor <= 0) {
            turn.finish('木屋事件未获投递。');
            return;
          }
          turn.cursor = saved.cursor;
          if (this.pending !== turn) return withdraw(turn);
          if (performance.now() >= turn.deadline) return turn.finish('木屋回合已超时。', true);
          if (turn.choice) turn.finish();
        } catch {
          // Do not retry. The event might already have been persisted.
          turn.finish('木屋事件投递失败。');
        }
      };
      void send();
    });
  }

  reply(args, ctx) {
    const turn = this.pending;
    if (!turn || turn.choice || ctx?.signal?.aborted || performance.now() >= turn.deadline ||
        !hasStrings(args, ['requestId', ...fields]) || args.requestId !== turn.requestId) {
      return { text:'本次回答无法接收，请勿重复或外发。', failed:true };
    }
    const { place, style, priority, line } = args;
    const choice = cleanChoice({ place, style, priority, line });
    if (!choice) return { text:'请按木屋选项选择，并只写一句不超过 36 字的中文台词。', failed:true };
    turn.choice = choice;
    if (turn.cursor) turn.finish();
    return { text:'木屋已接收本轮选择，无需另行发言。' };
  }

  settled(events, status) {
    const turn = this.pending;
    if (!turn || !Array.isArray(events)) return;
    const match = events.some(e => e?.source === WORLD && e.type === EVENT &&
      (e.meta?.requestId ? e.meta.requestId === turn.requestId : turn.cursor && e.cursor === turn.cursor));
    if (!match) return;
    if (status === 'discarded') turn.finish('木屋事件已被丢弃。');
    if (status === 'delivered') turn.delivered = true;
  }

  cancel() {
    this.pending?.finish('木屋回合已取消。', true);
  }
}
