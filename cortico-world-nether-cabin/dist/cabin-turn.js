import { randomUUID } from 'node:crypto';
import { isOuting } from '../web/cabin-outings.js';

const WORLD = 'nether-cabin';
const EVENT = 'nether_cabin.turn';
const fields = ['place', 'style', 'priority', 'line'];
const outingFields = ['activity','line'];

function hasStrings(value, names) {
  return value !== null && typeof value === 'object' &&
    [null, Object.prototype].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === names.length &&
    names.every(name => typeof Object.getOwnPropertyDescriptor(value, name)?.value === 'string');
}

export function cleanChoice(raw,outing=false) {
  if (!hasStrings(raw, outing ? outingFields:fields)) return null;
  if (outing) {
    if(!isOuting(raw.activity))return null;
  } else if (!['pine', 'creek', 'maple'].includes(raw.place) || !['hearth', 'garden', 'watch'].includes(raw.style) ||
      !['wood', 'stone', 'split'].includes(raw.priority)) return null;
  // Check the untrimmed input first so an invisible suffix cannot smuggle markup or controls.
  if (raw.line.length > 72 || !/^[\p{Script=Han}0-9０-９ ，。！？、：；“”‘’「」《》（）…—～,!?~]+$/u.test(raw.line)) return null;
  const line = raw.line.trim();
  if (!/\p{Script=Han}/u.test(line) || [...line].length > 36) return null;
  return outing ? {activity:raw.activity,line} : {place:raw.place,style:raw.style,priority:raw.priority,line};
}

// Some providers serialize a tool call as an assistant message. Only the exact
// ballot envelope (optionally followed by an empty end_turn) is data here.
// Never execute a call from text or inspect reasoning, history or partial deltas.
function ballotArgs(response) {
  if (response.status !== 'completed' || !Array.isArray(response.output)) return;
  const visible = response.output.filter(item => item?.type !== 'reasoning');
  const [msg] = visible;
  if (visible.length !== 1 || msg?.type !== 'message' || msg.role !== 'assistant' ||
      msg.status !== 'completed' || !Array.isArray(msg.content)) return;
  let text = '';
  for (const part of msg.content) {
    if (part?.type !== 'output_text' || typeof part.text !== 'string' || text.length+part.text.length > 2048) return;
    text += part.text;
  }
  const match = /^[ \t\r\n]*<tool_call>([^<>]+)<\/tool_call>[ \t\r\n]*(?:<tool_call>([^<>]+)<\/tool_call>[ \t\r\n]*)?$/u.exec(text);
  if (!match) return;
  const unwrap = (json, name, size) => {
    const call = JSON.parse(json);
    if (call?.function_name !== name || Object.keys(call).length !== 2 ||
        !call.args || Object.getPrototypeOf(call.args) !== Object.prototype ||
        Object.keys(call.args).length !== size) return;
    // JSON.parse collapses duplicate keys. These envelopes have only two
    // wrapper keys and a flat list of string arguments.
    const keys = json.replace(/"(?:[^"\\]|\\.)*"/g,'').split(':').length-1;
    if (keys === size+2) return call.args;
  };
  try {
    if (match[2] && !unwrap(match[2],'end_turn',0)) return;
    return unwrap(match[1],'nether_cabin_reply',3);
  } catch { /* Malformed text is never a vote. */ }
}

function withdraw(turn) {
  if (!turn.cancelled || turn.delivered || !turn.cursor) return;
  try {
    void Promise.resolve(turn.host.withdrawPending?.(turn.cursor)).catch(() => {});
  } catch { /* A stopped host may no longer own this queue. */ }
}

export class CabinTurn {
  pending = null;
  lastSource = null;

  async ask(host, brief, signal, timeout = 45000, outing=false, acceptChoice) {
    if (signal?.aborted) throw Error('木屋回合已取消。');
    if (this.pending) throw Error('已有一个木屋回合在等待回答。');
    if (typeof host?.pushEvent !== 'function' || typeof brief !== 'string' || !brief.trim()) {
      throw Error('当前无法发起木屋回合。');
    }
    if (!Number.isFinite(timeout) || timeout <= 0) throw Error('木屋回合已超时。');
    this.lastSource = null;
    const requestId = randomUUID();
    const event = {
      source: WORLD, type: EVENT, origin: 'external', ts: new Date().toISOString(),
      senderKey: WORLD, meta: { requestId },
      text: '[木屋内部活动] ' + brief.trim() + '\n本轮 requestId=' + requestId +
        '。请按自己的性格，只调用一次 nether_cabin_reply 回答本轮，原样填写 requestId。' +
        '台词只说眼前的木屋活动，不透露私密信息，不要外发、另行发言或重复回复。',
    };
    return new Promise((resolve, reject) => {
      const turn = this.pending = { requestId, host, outing, acceptChoice, deadline: performance.now()+timeout };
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
        else {
          this.lastSource = turn.source;
          resolve(turn.choice);
        }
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
          else if (turn.ballot && turn.voteCursor === saved.cursor) this.#accept(turn.ballot,undefined,'text');
        } catch {
          // Do not retry. The event might already have been persisted.
          turn.finish('木屋事件投递失败。');
        }
      };
      void send();
    });
  }

  reply(args, ctx) {
    return this.#accept(args,ctx,'tool');
  }

  #accept(args, ctx, source) {
    const turn = this.pending;
    if (!turn || turn.choice || ctx?.signal?.aborted || performance.now() >= turn.deadline ||
        !hasStrings(args, ['requestId', ...(turn.outing ? outingFields:fields)]) || args.requestId !== turn.requestId) {
      return { text:'本次回答无法接收，请勿重复或外发。', failed:true };
    }
    const keys=turn.outing ? outingFields:fields;
    const choice=cleanChoice(Object.fromEntries(keys.map(k=>[k,args[k]])),turn.outing);
    if (!choice || (turn.acceptChoice && !turn.acceptChoice(choice))) {
      return { text:'请按木屋选项选择，并只写一句不超过 36 字的中文台词。', failed:true };
    }
    turn.choice = choice;
    turn.source = source;
    if (turn.cursor) turn.finish();
    return { text:'木屋已接收本轮选择，无需另行发言。' };
  }

  settled(events, status) {
    const turn = this.pending;
    if (!turn || !Array.isArray(events)) return;
    const match = events.find(e => e?.source === WORLD && e.type === EVENT &&
      (e.meta?.requestId ? e.meta.requestId === turn.requestId : turn.cursor && e.cursor === turn.cursor));
    if (!match) return;
    if (status === 'discarded') turn.finish('木屋事件已被丢弃。');
    if (status === 'delivered') {
      turn.delivered = true;
      if (turn.outing && match.origin === 'external' && match.meta?.requestId === turn.requestId &&
          (match.contextDelivery === undefined || match.contextDelivery === 'deliver') &&
          Number.isSafeInteger(match.cursor) && match.cursor > 0) turn.voteCursor = match.cursor;
    }
  }

  // The host assembles taps once per batch. Bind to the delivered invitation
  // when a model response starts, even if it arrived halfway through the batch.
  outputTap() {
    let round;
    const clear = () => { round = undefined; };
    return {
      externalizes: () => false,
      onAbort: clear,
      onEvent: event => {
        const turn = this.pending;
        if (!turn?.voteCursor || (turn.cursor && turn.cursor !== turn.voteCursor) ||
            turn.choice || performance.now() >= turn.deadline) return clear();
        if (event?.type === 'response.created') {
          const id = event.response?.id;
          round = typeof id === 'string' && id ? {id, requestId:turn.requestId} : undefined;
          return;
        }
        if (!round || round.requestId !== turn.requestId) return clear();
        if (round.done || event?.item?.type === 'function_call' ||
            ['error','response.failed','response.incomplete'].includes(event?.type)) return clear();
        if (event?.type !== 'response.completed') return;
        if (event.response?.id !== round.id) return clear();
        round.done = true;
        const args = ballotArgs(event.response);
        if (args?.requestId === turn.requestId) round.args = args;
      },
      onRoundEnd: () => {
        const turn = this.pending, args = round?.args;
        clear();
        if (!args || !turn || turn.requestId !== args.requestId || turn.choice) return;
        if (!turn.cursor) turn.ballot = args;
        else if (turn.cursor === turn.voteCursor) this.#accept(args,undefined,'text');
      },
    };
  }

  cancel() {
    this.pending?.finish('木屋回合已取消。', true);
  }
}
