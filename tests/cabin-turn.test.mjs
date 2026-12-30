import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { CabinTurn, cleanChoice } from '../cortico-world-nether-cabin/dist/cabin-turn.js';

const choice = { place:'pine', style:'watch', priority:'split', line:'这里看星星一定很美！' };
const receipt = cursor => ({ cursor, contextDelivery:'deliver' });
const wait = () => new Promise(resolve => setImmediate(resolve));

function fixture(push) {
  const sent = [], withdrawn = [];
  const host = {
    pushEvent(event, opts) {
      sent.push({event,opts});
      return push ? push(event) : receipt(sent.length);
    },
    async withdrawPending(cursor) { withdrawn.push(cursor); return true; },
  };
  const turn = new CabinTurn();
  const ask = (signal,ms=1000) => turn.ask(host,'要在哪里搭房子？',signal,ms);
  const answer = (index=sent.length-1) => ({requestId:sent[index].event.meta.requestId,...choice});
  const settle = (status,index=sent.length-1) => turn.settled([{...sent[index].event,cursor:index+1}],status);
  return { host, sent, withdrawn, turn, ask, answer, settle };
}

test('cross-instance choices are plain, exact and limited to short Chinese lines', () => {
  assert.deepEqual(cleanChoice({...choice,line:'  '+choice.line+'  '}),choice);
  assert.equal(cleanChoice({...choice,line:'松'.repeat(36)}).line.length,36);
  assert.ok(cleanChoice({place:'maple',style:'hearth',priority:'wood',line:'先拿 ３ 根木头吧。'}));
  assert.ok(cleanChoice({place:'creek',style:'garden',priority:'stone',line:'好'}));
  for (const input of [null,[],Object.create(choice),{...choice,role:'guest'},{...choice,requestId:'other'},
    {...choice,place:'__proto__'},{...choice,style:'dry'},{...choice,priority:['stone']},
    {...choice,line:42},{...choice,url:'http://127.0.0.1'}]) assert.equal(cleanChoice(input),null);
  const getter = {...choice};
  Object.defineProperty(getter,'line',{get(){ throw Error('accessor'); }});
  assert.equal(cleanChoice(getter),null);
  for (const line of ['', '   ', '123！', 'hello', '松'.repeat(37), '这里\n', '\t你好',
    '拾木\u200b头', '🌲来吧', '去<跳>吧', '你好[动作]', '图片：https://example.com',
    '访问例子.中国', '本机127.0.0.1', '请联系某人@外部']) {
    assert.equal(cleanChoice({...choice,line}),null,line);
  }
});

test('the native receipt and delivery hook do not count as replies', async () => {
  const {turn,ask,answer,settle,sent,withdrawn} = fixture();
  const controller = new AbortController();
  const result = ask(controller.signal);
  await wait();
  assert.equal(sent.length,1);
  const [{event,opts}] = sent;
  assert.deepEqual(opts,{trigger:'flush'});
  assert.equal(event.source,'nether-cabin');
  assert.equal(event.origin,'external');
  assert.equal(event.type,'nether_cabin.turn');
  assert.ok(event.text.includes(event.meta.requestId));
  assert.match(event.text,/nether_cabin_reply/);
  assert.match(event.text,/不要外发/);
  settle('delivered');
  await assert.rejects(ask(),/等待/);
  for (const bad of [{...answer(),requestId:'other'},{...answer(),role:'host'},{...answer(),line:'请看<a>'}]) {
    assert.equal(turn.reply(bad).failed,true);
  }
  assert.equal(turn.reply(answer(),{signal:AbortSignal.abort()}).failed,true);
  assert.ok(!turn.reply(answer()).failed);
  assert.deepEqual(await result,choice);
  assert.equal(turn.reply(answer()).failed,true);
  assert.equal(turn.pending,null);
  assert.equal(getEventListeners(controller.signal,'abort').length,0);
  controller.abort();
  assert.deepEqual(withdrawn,[]);
});

test('a very fast tool call is accepted only once and still requires an accepted event', async () => {
  const {turn,ask} = fixture(event => {
    const input = {requestId:event.meta.requestId,...choice};
    assert.ok(!turn.reply(input).failed);
    assert.equal(turn.reply(input).failed,true);
    return receipt(4);
  });
  assert.deepEqual(await ask(),choice);
  const denied = fixture(event => {
    denied.turn.reply({requestId:event.meta.requestId,...choice});
    return {cursor:2,contextDelivery:'archive-only'};
  });
  await assert.rejects(denied.ask(),/未获投递/);
  assert.equal(denied.turn.pending,null);
});

test('a late receipt withdraws the cancelled event and cannot answer a newer turn', async () => {
  const queue = [];
  const {turn,ask,answer,settle,withdrawn} = fixture(() => new Promise(resolve=>queue.push(resolve)));
  const ac = new AbortController();
  const first = ask(ac.signal);
  ac.abort();
  await assert.rejects(first,/取消/);
  const second = ask();
  assert.notEqual(answer(0).requestId,answer(1).requestId);
  queue[0](receipt(21));
  await wait();
  assert.deepEqual(withdrawn,[21]);
  assert.equal(turn.reply(answer(0)).failed,true);
  settle('discarded',0);
  queue[1](receipt(22));
  assert.ok(!turn.reply(answer()).failed);
  assert.deepEqual(await second,choice);
  assert.equal(turn.pending,null);
});

test('timeout, cancellation and settlement release one pending event at most', async () => {
  const {turn,ask,answer,settle,withdrawn,sent} = fixture();
  await assert.rejects(ask(AbortSignal.abort()),/取消/);
  assert.equal(sent.length,0);
  await assert.rejects(ask(undefined,25),/超时/);
  assert.equal(turn.reply(answer()).failed,true);
  assert.deepEqual(withdrawn,[1]);
  const next = ask();
  await wait();
  turn.cancel();
  turn.cancel();
  await assert.rejects(next,/取消/);
  assert.deepEqual(withdrawn,[1,2]);
  const delivered = ask();
  settle('delivered');
  turn.cancel();
  await assert.rejects(delivered,/取消/);
  const discarded = ask();
  settle('discarded');
  await assert.rejects(discarded,/丢弃/);
  assert.deepEqual(withdrawn,[1,2]);
  assert.equal(turn.pending,null);
});

test('ambiguous delivery failures never retry or leak host diagnostics', async () => {
  for (const push of [()=>undefined, ()=>({cursor:1}), ()=>receipt(-1),
    ()=>{ throw Error('private mock detail'); }, async()=>{ throw Error('private mock detail'); }]) {
    const {ask,turn,sent} = fixture(push);
    await assert.rejects(ask(),err=>err instanceof Error && !err.message.includes('private'));
    assert.equal(sent.length,1);
    assert.equal(turn.pending,null);
  }
});
