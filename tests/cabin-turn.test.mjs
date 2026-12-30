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

test('an activity turn only accepts an exact activity and short line, a building turn still requires the original fields',async()=>{
  const {host,turn,sent,answer,ask}=fixture();
  const promise=turn.ask(host,'一起玩什么？',undefined,1000,true);
  const reply={requestId:sent[0].event.meta.requestId,activity:'farm',line:'去看看收成？'};
  for(const value of [answer(),{...reply,style:'watch'},{...reply,activity:'__proto__'},
      {...reply,line:'https://example.org'},{...reply,line:'私'.repeat(37)}])assert.ok(turn.reply(value).failed);
  assert.ok(!turn.reply(reply).failed);
  assert.deepEqual(await promise,{activity:'farm',line:reply.line});
  const building=ask();
  assert.ok(turn.reply({...reply,requestId:answer().requestId}).failed);
  assert.ok(!turn.reply(answer()).failed);
  assert.deepEqual(await building,choice);
});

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

const fishing = {activity:'fishing',line:'月湾有大鱼，一起去钓吧！'};
const call = (args,name='nether_cabin_reply') =>
  '<tool_call>'+JSON.stringify({args,function_name:name})+'</tool_call>';
const endTurn = call({},'end_turn');
const created = (id='resp') => ({type:'response.created',response:{id,status:'in_progress',output:[]}});
const complete = (text,id='resp') => ({
  type:'response.completed',response:{id,status:'completed',output:[
    {type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}]},
  ]},
});
function voteFixture(push) {
  const f = fixture(push);
  const tap = f.turn.outputTap(); // A batch may already be open before the invitation.
  const ask = accept => f.turn.ask(f.host,'一起玩什么？',undefined,2000,true,accept);
  const args = () => ({...fishing,requestId:f.answer().requestId});
  const deliver = (overrides={}) => f.turn.settled([{
    ...f.sent.at(-1).event,...receipt(f.sent.length),...overrides,
  }],'delivered');
  const round = (...events) => {
    for (const event of events) tap.onEvent(event);
    tap.onRoundEnd();
  };
  return {...f,tap,ask,args,deliver,round};
}

test('one exact assistant ballot with optional end_turn is registered at round end, never from deltas', async () => {
  const {turn,tap,ask,args,deliver,sent} = voteFixture();
  for (const suffix of [endTurn,'']) {
    const promise = ask();
    assert.equal(turn.lastSource,null);
    deliver();
    await wait();
    const text = call(args())+suffix;
    assert.equal(tap.externalizes({type:'response.output_text.delta',delta:text}),false);
    tap.onEvent(created());
    tap.onEvent({type:'response.output_text.delta',delta:text});
    tap.onEvent({type:'response.output_text.done',text});
    const final = complete(text.slice(0,30));
    final.response.output[0].content.push({type:'output_text',text:text.slice(30)});
    final.response.output.unshift({type:'reasoning',content:[{type:'reasoning_text',text:'ignored'}]});
    tap.onEvent(final);
    assert.equal(turn.pending.choice,undefined);
    tap.onRoundEnd();
    assert.deepEqual(await promise,fishing);
    assert.equal(turn.lastSource,'text');
    tap.onRoundEnd();
    assert.equal(turn.pending,null);
  }
  assert.equal(sent.length,2);
});

test('text cannot vote for an undelivered, unrelated, cancelled or different invitation, or for construction', async () => {
  const {turn,tap,host,ask,args,deliver,round,sent} = voteFixture();
  const first = ask();
  await wait();
  const stale = complete(call(args()));
  for (const other of [{origin:'internal'},{source:'other'},{type:'other'},{contextDelivery:'archive-only'},
    {meta:{requestId:'previous'}},{cursor:2}]) {
    deliver(other);
    round(created(),stale);
    assert.ok(turn.pending);
  }
  tap.onEvent(created());
  deliver();
  round(stale);
  assert.ok(turn.pending);
  tap.onEvent(created());
  tap.onEvent(stale);
  turn.cancel();
  await assert.rejects(first,/取消/);
  const second = ask();
  deliver();
  tap.onRoundEnd();
  round(created(),stale);
  assert.ok(turn.pending);
  turn.settled([{...sent.at(-1).event,...receipt(2)}],'discarded');
  await assert.rejects(second,/丢弃/);
  const building = turn.ask(host,'盖房子吗？');
  deliver();
  round(created(),complete(call(args())));
  assert.equal(turn.pending.choice,undefined);
  const native={...choice,requestId:args().requestId};
  assert.ok(!turn.reply(native).failed);
  assert.deepEqual(await building,choice);
  assert.equal(turn.lastSource,'tool');
});

test('only the exact ballot envelope is data, rejecting surrounding prose, duplicates and other tools', async () => {
  const {turn,ask,args,deliver,round} = voteFixture();
  const promise = ask();
  deliver();
  await wait();
  const a=args(), vote=call(a);
  for (const text of ['选月湾钓鱼',JSON.stringify(a),'示例：'+vote,vote+' 好呀',vote+vote,
    vote+endTurn+endTurn, endTurn+vote, vote+call({},'other'), vote+call({extra:true},'end_turn'),
    vote.replace('{','{"extra":0,'),vote.replace('{"args":','{"args":{},"args":'),
    vote.replace('"activity":','"activity":"paint","activity":'),vote.replace('fishing','__proto__'),
    vote.replace('nether_cabin_reply','other'),vote.slice(0,-1),vote.replace('{"args":','{not-json'),
    call({...a,role:'guest'}),call({...a,line:'额外\n文字'}),call({...a,line:'长'.repeat(37)}),
    call({...a,line:'https://example.org'}),call({...a,requestId:'other'}),' '.repeat(2048)+vote]) {
    round(created(),complete(text));
    assert.ok(turn.pending);
  }
  assert.equal(turn.lastSource,null);
  round(created(),complete(vote));
  assert.deepEqual(await promise,fishing);
});

test('refusals, unrelated messages, incomplete streams, aborted attempts and mixed native calls never count as textual votes', async () => {
  const {turn,tap,ask,args,deliver,round} = voteFixture();
  const promise=ask();
  deliver();
  await wait();
  const text=call(args()), final=complete(text), message=final.response.output[0];
  const native={type:'function_call',status:'completed',name:'nether_cabin_reply'};
  for (const output of [[native,message],[message,message],[{...message,role:'user'}],
    [{...message,status:'incomplete'}],[{...message,content:[{type:'refusal',refusal:text}]}],
    [{type:'reasoning',content:message.content}]]) {
    round(created(),{...final,response:{...final.response,output}});
    assert.ok(turn.pending);
  }
  round(final);
  round(created('other'),final);
  round(created(),{...final,response:{...final.response,status:'incomplete'}});
  round(created(),{type:'response.output_text.done',text});
  round(created(),{type:'response.output_item.done',item:native},final);
  round(created(),final,final);
  for (const type of ['response.failed','response.incomplete','error']) round(created(),final,{type});
  tap.onEvent(created());
  tap.onEvent(final);
  tap.onAbort('preempted');
  tap.onRoundEnd();
  assert.ok(turn.pending);
  tap.onEvent(created());
  tap.onEvent(final);
  assert.ok(!turn.reply({...args(),activity:'volley'}).failed);
  tap.onRoundEnd();
  assert.deepEqual(await promise,{...fishing,activity:'volley'});
  assert.equal(turn.lastSource,'tool');
});

test('a streamed ballot ahead of the receipt still requires that exact event to be accepted', async () => {
  for (const allow of [true,false]) {
    let accept;
    const {turn,ask,args,deliver,round}=voteFixture(()=>new Promise(resolve=>{accept=resolve;}));
    const promise=ask();
    deliver();
    round(created(),complete(call(args())));
    assert.equal(turn.lastSource,null);
    assert.ok(turn.pending);
    accept(allow?receipt(1):{cursor:1,contextDelivery:'archive-only'});
    if (allow) assert.deepEqual(await promise,fishing);
    else await assert.rejects(promise,/未获投递/);
    assert.equal(turn.lastSource,allow?'text':null);
  }
});

test('off-menu votes through either route leave the turn available for a valid choice', async () => {
  for (const native of [true,false]) {
    const {turn,ask,args,deliver,round}=voteFixture();
    const promise=ask(v=>v.activity==='fishing');
    deliver();
    await wait();
    const invalid={...args(),activity:'farm'};
    assert.ok(turn.reply(invalid).failed);
    round(created(),complete(call(invalid)));
    assert.equal(turn.pending.choice,undefined);
    assert.equal(turn.lastSource,null);
    if (native) assert.ok(!turn.reply(args()).failed);
    else round(created(),complete(call(args())));
    assert.deepEqual(await promise,fishing);
    assert.equal(turn.lastSource,native?'tool':'text');
  }
});
