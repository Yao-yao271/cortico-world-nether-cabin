import { PARLOR, isArcade, needsPair, arcadeText, BERRY_GOAL, BRIDGE_GOAL, VOLLEY_GOAL,
  FISH_GOAL, CAKE_GOAL, SNOW_GOAL } from './cabin-parlor-data.js';
import { chipPosition, parlorArt } from './cabin-parlor-art.js';

const channels=['落日归帆','萤火森林','雪夜列车'];
const lines=['快看，太阳掉到帆船里了。','林子里亮起来了，一闪一闪的。','那列车会开到我们家门口吗？'];
const invitations={gomoku:'来下五子棋？我执黑，先走。',four:'比一比，谁先连成四个？',
  tv:'留个位置，我们看会儿电视吧。',record:'有张唱片想和你一起听。'};

export function parlorMenu({panel,el,button,name,duo,prefs}) {
  const hall=button(panel,'','lounge-hall','星灯游戏厅 · J');
  hall.disabled=!duo;
  el(hall,'span','','★');
  el(hall,'strong','','星灯游戏厅');
  el(hall,'small','',duo?'进去逛逛　J ›':'等另一只进屋');
  const legend=el(panel,'div','parlor-legend');
  el(legend,'strong','','直达机台');
  el(legend,'small','',duo?'她们会自己玩，你也可以接手':'等两位伙伴都进屋');
  const games=el(panel,'div','parlor-choices parlor-games');
  const items=el(panel,'div','parlor-choices');
  const note={gomoku:'连成五子就赢',four:'从上方投下棋子',tv:'三个像素小剧场',record:'木屋小曲《松针》',
    snowball:'对战 · 命中 '+SNOW_GOAL+' 球',fishing:'合作 · 钓 '+FISH_GOAL+' 分',bakery:'合作 · 烤 '+CAKE_GOAL+' 份',paint:'对战 · 抢彩砖',
    shuffle:prefs.arcade?'避开上一局':'随机开一局',
    volley:'对战 · 抢到 '+VOLLEY_GOAL+' 分',bridge:'合作 · 亮 '+BRIDGE_GOAL+' 对灯',berries:'合作 · 接 '+BERRY_GOAL+' 分'};
  for (const kind of ['snowball','fishing','bakery','paint','volley','bridge','berries','shuffle','gomoku','four','tv','record']) {
    const title=kind==='shuffle'?'抽一张':PARLOR[kind];
    const disabled=(needsPair(kind) || kind==='shuffle') && !duo;
    const btn=button(isArcade(kind) || kind==='shuffle'?games:items,'','lounge-'+kind,title);
    btn.disabled=disabled;
    btn.dataset.kind=kind;
    el(btn,'span','parlor-sample').innerHTML=parlorArt(kind);
    const words=el(btn,'span');
    el(words,'strong','',title);
    el(words,'small','',disabled?'等另一只进屋':note[kind]);
  }
  const results=el(panel,'div','parlor-results');
  el(results,'strong','','棋桌战绩');
  const {host,guest,draw,last}=prefs;
  el(results,'span','',name('host')+' '+host+' 胜　'+name('guest')+' '+guest+' 胜　'+draw+' 平');
  if (last) el(results,'small','','上一局 · '+PARLOR[last.kind]+'　'+last.ply+' 手'+
    (last.winner==='draw'?'握手言和':'，'+name(last.winner)+'获胜'));
  if (prefs.arcade) {
    const {rounds,last:game}=prefs.arcade;
    el(results,'small','','小游戏 '+rounds+' 局 · 上次'+PARLOR[game.kind]+'　'+arcadeText(game));
  }
  const footer=el(panel,'footer');
  const toggle=button(footer,prefs.auto?'自主相约 · 开':'自主相约 · 关','lounge-auto','允许两只在自主玩耍时相约到客厅');
  toggle.setAttribute('aria-pressed',String(prefs.auto));
  el(footer,'small','','家具玩完收好，留出四格宽的平地即可。');
}

export function createParlorView(s,ctx) {
  const {el,button,ui,effects,face,name,turn,gaze,point,nod,sound,spark,reduced}=ctx;
  const {seats,kind,board,x,y,width}=s;
  const [a,b]=seats;
  const pieces=kind==='four'?['红','黄']:['黑','白'];
  const card=el(ui,'section','cabin-parlor-live');
  card.setAttribute('aria-label',PARLOR[kind]);
  Object.assign(card.dataset,{kind,origin:s.origin,phase:s.phase});
  const head=el(card,'div','parlor-now');
  const title=el(head,'strong','',PARLOR[kind]);
  const info=el(head,'span','','正在入座…');
  const tools=el(card,'div','parlor-controls');
  const control=(label,key)=>button(tools,label,'watch-'+key);
  const zoomButton=control(board?'看棋':'放大','zoom');
  const speedButton=board?control('快棋','speed'):null;
  const next=kind==='tv'?control('换台','channel'):null;
  const rematch=board?control('再来一局','rematch'):null;
  control(board?'收桌':'收起','stop');
  const large=el(card,'div','parlor-closeup');
  const prop=el(effects,'div','cabin-parlor-piece');
  prop.dataset.kind=kind;
  Object.assign(prop.style,{left:x+'px',top:y+'px',width:width+'px',height:width*5/6+'px'});
  large.hidden=prop.hidden=zoomButton.hidden=true;
  if (next) next.hidden=true;
  if (rematch) rematch.hidden=true;
  let beat=0, channelTurn=0, stopRecord, disposed=false;
  function speed() {
    if (!speedButton) return;
    speedButton.textContent=s.fast?'常速':'快棋';
    speedButton.setAttribute('aria-label',s.fast?'切回常速':'切换快棋');
  }
  function say(role,text) {
    if (!role) return;
    seats.forEach(ctx.clearBubble);
    ctx.say(role,text,2300,s.origin==='auto',Math.max(4,width*.19));
  }
  function paint() {
    const art=parlorArt(kind,board,s.variant,board && point(a).x>x);
    prop.innerHTML=art;
    if (!large.hidden) magnify();
    if (!board) return;
    card.dataset.ply=String(board.ply);
    const label=side=>name(seats[side-1])+'（'+pieces[side-1]+'）';
    if (!board.winner) info.textContent=board.ply?'第 '+board.ply+' 手 · 轮到'+label(board.turn):label(1)+'先手';
    for (const r of seats) {
      const target=board.last<0?0:(board.last%board.cols)/(board.cols-1)-.5;
      gaze(r,{x:Math.sign(x-point(r).x)*.64+target*.3,y:.32});
    }
  }
  function magnify() {
    large.innerHTML=prop.innerHTML;
    if (board) large.firstElementChild.setAttribute('viewBox','19 0 82 68');
  }
  function zoom() {
    large.hidden=!large.hidden;
    zoomButton.textContent=large.hidden?(board?'看棋':'放大'):'缩小';
    zoomButton.setAttribute('aria-label',zoomButton.textContent);
    if (!large.hidden) magnify();
    else large.replaceChildren();
  }
  function change() {
    paint();
    info.textContent='第 '+(s.variant+1)+' 台 · '+channels[s.variant];
    const r=seats[channelTurn++%seats.length];
    say(r,lines[s.variant]);
    nod(r);
    sound('leverClick',{x});
  }
  function sit() {
    card.dataset.phase='play';
    prop.hidden=zoomButton.hidden=false;
    if (next) next.hidden=false;
    for (const r of seats) {
      turn(r,x);
      face(r,'sit');
      gaze(r,{x:Math.sign(x-point(r).x)*.65,y:.2});
    }
    if (kind==='tv') change();
    else {
      paint();
      if (board) say(b,kind==='four'?'那我守住中间。':'好呀，我接着下。');
      else {
        info.textContent='木屋小曲 · 松针';
        say(b || a,'这段像窗台上蹦跳的小鸟。');
      }
    }
    if (!reduced()) prop.animate?.([{opacity:0,scale:'.8'},{opacity:1,scale:'1'}],{duration:310});
  }
  function connection(linked) {
    if (disposed) return;
    if (linked) {
      title.textContent=PARLOR[kind]+' · 手机已连接';
      return;
    }
    if (kind==='record') stopRecord=ctx.playRecord?.(()=>{
      if (!disposed) info.textContent='唱片未响 · 请检查声音权限';
    });
  }
  function move(actor) {
    paint();
    nod(actor);
    // Travel from the seated pet's hand to this exact cell in the small board.
    // A gravity disc rises above the rack before dropping through its column.
    const chip=prop.querySelector('.parlor-drop');
    if (chip && !reduced()) {
      const origin=ctx.hand(actor);
      const four=kind==='four', unit=width/120;
      const {x:tx,y:ty}=chipPosition(kind,board.last);
      const dx=(origin.x-x)/unit+60-tx,dy=(origin.y-y)/unit+100-ty;
      const frames=Array.from({length:21},(_,i)=>{
        const t=i/20, u=four?Math.min(1,t/.62):t;
        const h=four?-ty-10:0;
        const drop=four && t>.62?(ty+10)*((t-.62)/.38)**2:0;
        const px=dx*(1-u), py=dy*(1-u)+h*u-4*u*(1-u)*30+drop;
        return {transform:'translate('+px+'px,'+py+'px)'};
      });
      chip.animate(frames,{duration:s.fast?220:480});
    }
    sound('blockPickup',{x});
    if (!s.fast && !board.winner && board.ply%9===5) {
      say(actor,['这一步，你猜到了吗？','这边也要小心哦。','我再想想下一步。'][Math.floor(board.ply/9)%3]);
    }
  }
  function finish() {
    card.dataset.phase='finish';
    if (next) next.hidden=true;
    if (!board) {
      info.textContent='节目结束';
      say(b || a,kind==='tv'?'明天再看一集吧。':'再听一遍，我就能跟上拍子啦。');
      return;
    }
    const winner=seats[board.winner-1];
    card.dataset.winner=winner || 'draw';
    info.textContent=board.ply+' 手 · '+(winner?name(winner)+'获胜':'平局');
    speedButton.hidden=true;
    rematch.hidden=false;
    for (const r of seats) face(r,r===winner?'love':'happy');
    say(winner || a,winner?'连起来啦！再来一盘吗？':'这盘不分胜负，再试一次？');
    spark({x,y:y-width*.86},'✦','#ffe193',4);
    sound('craftSuccess',{x});
  }
  speed();
  return {sit,change,move,zoom,speed,finish,connection,
    invite() {
      for (const r of seats) { turn(r,x);face(r,'happy'); }
      say(a,b?invitations[kind]:kind==='tv'?'看看今天放什么。':'给自己放首小曲。');
    },
    sway() {
      nod(seats[beat++%seats.length]);
      if (beat%3===0) spark({x,y:y-width*.76},'♪','#ffda9b',1);
    },
    dispose() {
      disposed=true;
      stopRecord?.();
      card.remove();
      prop.remove();
    },
  };
}
