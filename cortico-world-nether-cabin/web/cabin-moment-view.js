import { momentArt } from './cabin-moment-art.js';

// The invitation and the answer belong together. Only one bubble speaks at a time.
const lines = {
  plane: [
    ['喂，接一下我的信！','背面写好回信了，接着！'],
    ['这架只飞到你那里。','那我给它画条回家的路。'],
  ],
  mirror: [
    ['你能学得一模一样吗？','连眨哪只眼都一样。'],
    ['我做一下，你做一下。','最后一下，一起！'],
  ],
  book: [
    ['这页有一颗会动的星星。','别翻页，它要飞出来了！'],
    ['昨天读到哪里了？','夹着星星的那一页。'],
  ],
  cake: [
    ['我们一人一半？','你的那块也要有草莓。'],
    ['猜猜哪块比较甜？','交换一下就知道啦。'],
  ],
  stars: [
    ['看，天上有条尾巴。','连上这颗，就是小鲸鱼！'],
    ['你找尾巴，我找眼睛。','它正往我们这边游呢。'],
  ],
  snow: [
    ['给小屋添个室友吧。','我把围巾借给它！'],
    ['我滚个大雪球。','鼻子和围巾就交给我吧。'],
  ],
  guard: [['嘘……我替你留盏灯。'],['好梦，我就在这里。']],
};

export function createMomentView(trip, ctx) {
  const {item,auto,lead:a,mate:b,source} = trip;
  const {point,hand,face,turn,gaze,spark,reduced} = ctx;
  const guard = item.id==='guard';
  const actors = guard ? [a] : [a,b];
  const unit = ctx.field().cellSize/48;
  const words = lines[item.id][Math.floor(Math.random()*lines[item.id].length)];
  const layer = document.createElement('div');
  layer.className = 'cabin-moment';
  layer.setAttribute('aria-hidden','true');
  Object.assign(layer.dataset,{id:item.id,lead:a,origin:auto?'auto':'request'});
  ctx.effects.append(layer);
  let speaking;
  function say(role,text,duration,lift=0) {
    if (speaking) ctx.clearBubble(speaking);
    speaking = ctx.say(role,text,duration,auto,lift*unit) ? role : null;
    return !!speaking;
  }
  function art(id,p,w,h,frames,ms=480) {
    const node=document.createElement('div');
    node.className='cabin-moment-prop';
    node.dataset.prop=id;
    node.innerHTML=momentArt(id);
    Object.assign(node.style,{left:p.x+'px',top:p.y+'px',width:w*unit+'px',height:h*unit+'px'});
    layer.append(node);
    if (!reduced()) node.animate(frames || [
      {transform:'scale(.5) translateY(6px)',opacity:0},
      {transform:'scale(1.08)',opacity:1},
      {transform:'scale(1)',opacity:1},
    ],{duration:ms,easing:'ease-out'});
    return node;
  }
  function arc(id,from,to,w,h,loft,ms) {
    const dir = to.x>=from.x ? 1 : -1;
    const frames=Array.from({length:25},(_,i)=>{
      const t=i/24, dx=(from.x-to.x)*(1-t);
      const dy=(from.y-to.y)*(1-t)-4*t*(1-t)*loft*unit;
      const rotation=id==='plane' ? dir*(t*64-16) : Math.sin(Math.PI*t)*14*dir;
      return {transform:'translate('+dx+'px,'+dy+'px) rotate('+rotation+'deg)'};
    });
    const node=art(id,to,w,h,frames,ms);
    if (id==='plane' && dir<0) node.firstElementChild.style.transform='scaleX(-1)';
    return node;
  }
  const look = () => {
    turn(a,point(b).x);
    if (!guard) turn(b,point(a).x);
  };
  let chatting;
  function invite() {
    layer.dataset.phase='invite';
    look();
    face(a,guard?'love':'happy');
    if (!guard) { face(b,'surprised'); ctx.nod(b); }
    chatting=say(a,words[0],guard?2800:1950);
  }
  function approach() {
    layer.dataset.phase='approach';
    face(a,'stand');
    if (!guard) face(b,'happy');
  }
  function play(after) {
    layer.dataset.phase='play';
    look();
    const pa=point(a),pb=point(b);
    const middle=(pa.x+pb.x)/2, floor=Math.min(pa.y,pb.y);
    const center = height => ({x:middle,y:floor-height*unit});
    const above = (role,h) => ({x:point(role).x,y:point(role).y-h*unit});
    const happy = role => { ctx.nod(role); face(role,'happy'); };
    const love = () => {
      for (const r of actors) face(r,'love');
      spark(center(74),'♥','#ffa5c2',3);
    };
    const sit = () => actors.forEach(r=>face(r,'sit'));
    const lift = {stars:122,plane:50,mirror:65,snow:48,book:29}[item.id] || 8;
    if (!guard && chatting) after(1100,()=>say(b,words[1],2600,lift));
    const hop = (role,high=42) => {
      const p=point(role);
      if (!reduced()) ctx.jump(role,p.x,p.y,high*unit,440);
      happy(role);
      after(530,look);
    };
    if (item.id==='plane') {
      const flight=(sender,receiver) => {
        happy(sender);
        for (const r of actors) gaze(r,{x:Math.sign(hand(receiver).x-hand(sender).x)*(r===sender ? .75 : -.75),y:-.8});
        const plane=arc('plane',hand(sender),hand(receiver),53,41,98,1260);
        after(980,()=>hop(receiver,21));
        after(1270,()=>{
          plane.remove();
          actors.forEach(r=>gaze(r,null));
          spark(hand(receiver),'✦','#c4eeff',3);
          ctx.sound('blockPickup',hand(receiver));
        });
      };
      flight(a,b);
      after(2210,()=>flight(b,a));
      after(3880,love);
      return 5100;
    }
    if (item.id==='mirror') {
      for (const [r,delay] of [[a,0],[b,660]]) {
        after(delay,()=>{ face(r,'sit'); ctx.nod(r); });
        after(delay+470,()=>{ face(r,'stand'); face(r,'wink'); });
        after(delay+1320,()=>hop(r));
      }
      after(3070,()=>{
        hop(a,60); hop(b,60);
        art('mirror',center(115),54,38);
        spark(center(113),'✦','#ffd599',4);
      });
      after(3940,love);
      return 5100;
    }
    if (item.id==='book') {
      sit();
      const width = Math.min(84,Math.abs(pa.x-pb.x)/unit-40);
      arc('book',source,center(24),width,width*.64,56,790);
      after(820,()=>{ ctx.nod(a); actors.forEach(r=>gaze(r,{x:0,y:.8})); });
      after(2150,()=>{
        actors.forEach(r=>{ gaze(r,{x:0,y:-1}); face(r,'surprised'); });
        arc('star',center(35),center(87),32,32,14,940);
      });
      after(3240,()=>{ spark(center(94),'✦','#ffdf82',4); happy(b); });
      after(4300,love);
      return 5500;
    }
    if (item.id==='cake') {
      const offer = role => {
        const p=point(role);
        const reach=Math.min(39,Math.abs(middle-p.x)/unit-14);
        return {x:p.x+Math.sign(middle-p.x)*reach*unit,y:p.y-28*unit};
      };
      const cake=arc('cake',source,center(32),58,49,56,780);
      after(840,()=>{ happy(a); spark(center(32),'✦','#ffd597',3); });
      after(1850,()=>{
        cake.remove();
        arc('slice',center(32),offer(b),31,36,33,580);
        ctx.nod(b);
      });
      after(2580,()=>arc('slice',center(32),offer(a),31,36,33,580));
      after(3600,()=>{
        layer.replaceChildren();
        love(); ctx.sound('happy',center(32));
      });
      return 4970;
    }
    if (item.id==='stars') {
      sit();
      actors.forEach(r=>gaze(r,{x:0,y:-1}));
      const target = center(148);
      arc('star',hand(a),{x:middle-46*unit,y:target.y},30,30,16,1120);
      after(970,()=>arc('star',hand(b),{x:middle+46*unit,y:target.y},28,28,17,980));
      after(2040,()=>{
        layer.replaceChildren();
        art('stars',target,184,98);
        spark(target,'✦','#a9ecff',8);
        happy(a); happy(b);
      });
      after(4210,love);
      return 6100;
    }
    if (item.id==='snow') {
      arc('snowball',hand(a),center(21),47,47,35,800);
      after(820,()=>{ spark(center(31),'✦','#bdeaff',3); happy(a); });
      after(1340,()=>arc('snowball',hand(b),center(54),35,35,45,720));
      after(2220,()=>{
        layer.replaceChildren();
        art('snow',center(37),73,78);
        for (const dx of [-47,51,-23]) art('flake',{x:middle+dx*unit,y:floor-(dx<0?112:90)*unit},21,21);
        happy(b);
        spark(center(76),'✦','#e3faff',6);
      });
      after(3870,()=>{ hop(a,30); hop(b,30); });
      return 5720;
    }
    // Only the awake pet acts. The sleeper's pose and wake-up timer remain untouched.
    face(a,'sit');
    const lamp={x:source.x+(pa.x<source.x?-1:1)*unit*44,y:source.y-unit*73};
    arc('guard',hand(a),lamp,46,56,30,680);
    after(720,()=>{ face(a,'love'); spark(lamp,'✦','#ffdd90',3); });
    after(2230,()=>ctx.nod(a));
    return 4100;
  }
  function dispose() {
    if (speaking) ctx.clearBubble(speaking);
    for (const r of actors) gaze(r,null);
    layer.remove();
  }
  return {invite,approach,play,dispose};
}
