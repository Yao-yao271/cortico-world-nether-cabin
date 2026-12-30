import { paintPatch, paintCottage } from './cabin-plains.js';
import { paintLodge } from './cabin-lodge.js';
import { ITEMS, PATCHES } from './cabin-packs.js';
import { homesteadArt } from './cabin-homestead-art.js';
import { createHorizon } from './cabin-horizon.js';
import { createMineView, mineName } from './cabin-mine.js';
import { createFarmView } from './cabin-farm.js';
import { createSatchel, fieldIcon } from './cabin-satchel.js';
import { OUTINGS } from './cabin-outings.js';

const art={
  ladder:'<path fill="#341724" d="M1 0h4v1h6V0h4v16h-4v-2H5v2H1zM5 4v2h6V4zm0 5v2h6V9z" fill-rule="evenodd"/><path fill="#ba6532" d="M2 1h2v14H2zm10 0h2v14h-2zM4 2h8v1H4zm0 5h8v1H4zm0 5h8v1H4z"/><path fill="#ffd783" d="M2 1h1v14H2zm10 0h1v14h-1zM4 2h6v1H4zm0 5h6v1H4zm0 5h6v1H4z"/>',
  hp:'<path fill="#973347" d="M0 2h1V1h3v1h2V1h3v1h1v4H9v1H8v1H7v1H6v1H4V9H3V8H2V7H1V6H0Z"/><path fill="#ff5960" d="M1 2h3v1h2V2h3v4H7v1H6v1H4V7H3V6H1Z"/><path fill="#ffdfb9" d="M2 2h2v1H3v1H2Z"/>',
  food:'<path fill="#bc5524" d="M4 1h4v1h1v1h1v4H8v1H4V6H2V3h2Z"/><path fill="#ffac26" d="M4 1h4v1h1v3H7v1H4V5H3V3h1Z"/><path fill="#ffed8b" d="M5 2h2v1H5v1H4V3h1Z"/><path fill="#ffe3bc" d="M2 6h2v2H3v2H1V9H0V7h2Z"/>',
  berry:'<path fill="#456334" d="M5 4V2h2V1h6v1h-2v2h-1v2H8V4Z"/><path fill="#8fde48" d="M7 2h4v1H7z"/><path fill="#922541" d="M3 5h4v1h2V5h4v1h2v5h-2v2h-2v1H6v-1H4v-2H2V6h1Z"/><path fill="#fb4d49" d="M3 6h4v2h2V6h4v5h-3v2H7v-2H3Z"/><path fill="#ffddae" d="M4 7h2v2H4zm6 0h2v1h-2Z"/>',
  wheat:'<path fill="#ca7525" d="M1 13h2v-2h2V8H4V5h2v2h1V4h1v2h2V3h2V1h3v4h-2v2h-1v2H9v2H6v2H4v2H1Z"/><path fill="#ffdd52" d="M2 13h2v-2h2V8h2v2H6v2H4v2H2ZM9 5h2v2H9Zm3-4h3v3h-3ZM6 3h2v3H6zm4 5h4v2h-4Zm-3 3h4v2H7Z"/>',
  pie:'<path fill="#9f462e" d="M1 7h14v4h-2v2H3v-2H1Z"/><path fill="#ffba42" d="M1 6h2V4h10v2h2v3h-2v2H3V9H1Z"/><path fill="#c5423a" d="M4 5h2v2H4Zm4 1h2v2H8Zm3-1h2v2h-2Z"/><path fill="#fff196" d="M2 8h12v1H2ZM5 3h7v1H5Z"/>',
  pack:'<path fill="#efac4c" d="M6 1h5v2h2v3h1v8H2V5h1V3h3Z"/><path fill="#a95429" d="M3 6h10v6H3Zm3-4h4v1H6Z"/><path fill="#ffe688" d="M4 4h8v2H4Zm3 2h2v2H7Zm-3 4h8v2H4Z"/>',
  compass:'<path fill="#ffcf75" d="M5 0h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H5v-1H3v-2H1v-2H0V5h1V3h2V1h2Z"/><path fill="#3b3945" d="M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2Z"/><path fill="#fff0c0" d="m5 12 2-6 3 3Z"/><path fill="#ff6951" d="m11 4-1 6-4-4Z"/>',
};
function icon(id) {
  if (!art[id]) return fieldIcon(id) || homesteadArt(id);
  const s=id==='hp'||id==='food'?10:16;
  return '<svg viewBox="0 0 '+s+' '+s+'" shape-rendering="crispEdges" aria-hidden="true">'+art[id]+'</svg>';
}

const patchNames={wood:'采木',stone:'凿石',berry:'摘红莓',wheat:'收小麦'};
const patchPositions={wood:.075,stone:.822,berry:.402,wheat:.72};
export const cabinX=.235;

export function trailView(ctx) {
  const {root,wall,el,name,roles,command,soundOn}=ctx;
  function click(parent,cls,id,text,title=text) {
    const n=el(parent,'button',cls,text);
    n.type='button';n.dataset.trail=id;n.title=title;n.setAttribute('aria-label',title);
    n.addEventListener('click',e=>{ e.stopPropagation();command(cls==='trip-door'?'cottage':id); });
    return n;
  }
  function sprite(parent,id) {
    const n=el(parent,'span','trip-icon');n.innerHTML=icon(id);return n;
  }
  const meadow=el(root,'div','trip-meadow cabin-ui');
  const horizon=createHorizon({parent:meadow,command});
  const garden=el(meadow,'div','trip-garden');
  const farm=createFarmView({parent:garden,command:id=>command('farm-'+id)});
  const cave=el(root,'div','trip-cave cabin-ui');
  const mine=createMineView({parent:cave,command:id=>command('mine-'+id)});
  const plot=el(meadow,'div','trip-terrain');
  for(let i=0;i<4;i++)el(meadow,'i','trip-bird').style.setProperty('--n',i);
  function precipitation(parent,count) {
    const weather=el(parent,'div','trip-weather');
    for(let i=0;i<count;i++){
      const drop=el(weather,'i','');
      drop.style.left=((i*37)%101)+'%';
      drop.style.animationDelay=-(i*173%4003)+'ms';
    }
    return weather;
  }
  precipitation(meadow,46);
  const room=el(wall,'div','trip-lodge');
  room.setAttribute('aria-hidden','true');
  wall.prepend(room);
  const canvas=el(room,'canvas','');
  const panes=Array.from({length:8},()=>precipitation(room,7));
  const fire=el(room,'i','trip-flame');
  const house=el(plot,'div','trip-cottage');
  paintCottage(el(house,'canvas',''));
  for(let i=0;i<4;i++)el(house,'i','trip-smoke').style.setProperty('--n',i);
  const door=click(house,'trip-door','cross','','推门进屋 F');
  const panel=el(door,'i','trip-plank');
  el(panel,'i','trip-lock');
  el(door,'span','trip-caption','进屋 F');
  const returnDoor=click(root,'trip-door trip-back cabin-ui','cross','','推门去平原 F');
  el(el(returnDoor,'i','trip-plank'),'i','trip-lock');
  el(returnDoor,'span','trip-caption','去平原 F');
  const patches=new Map();
  for (const id of PATCHES) {
    const n=click(plot,'trip-patch','get-'+id,'',patchNames[id]);
    n.dataset.patch=id;
    const image=el(n,'canvas',''),tag=el(n,'span','trip-caption',patchNames[id]);
    patches.set(id,{n,image,tag});
  }
  const ui=el(root,'div','trip-ui cabin-ui');
  const talk=el(ui,'section','trip-talk');
  talk.hidden=true;
  talk.setAttribute('role','status');
  talk.setAttribute('aria-live','polite');
  function discuss(m) {
    talk.hidden=!m;
    talk.replaceChildren();
    delete talk.dataset.choice;
    if(!m)return;
    talk.dataset.mode=m.mode;
    const head=el(talk,'div','trip-topic');
    sprite(head,'compass');
    el(head,'b','',m.arcade?'游戏厅玩哪台？':'今天玩什么？');
    el(head,'small','',m.fallback?'转为本地商量':({live:'双宠模型',demo:'模拟回复',local:'本地商量'})[m.mode]);
    for(const {role,line} of m.lines) {
      const row=el(talk,'div','trip-idea');
      row.dataset.role=role;
      el(row,'b','',name(role));
      el(row,'span','',line);
    }
    const foot=el(talk,'div','trip-verdict');
    if(m.activity){
      talk.dataset.choice=m.activity;
      el(foot,'b','','说好啦，去'+OUTINGS[m.activity]+'！');
    }else{
      const next=m.lines.length===1?'guest':'host';
      el(foot,'span','',m.waiting?name(next)+'在想…':'听听伙伴怎么说…');
      if(m.waiting)click(foot,'','local-choice','先自己玩','停止等待模型，用本地规则商量');
    }
  }
  const throws=el(ui,'div','trip-flights');
  const satchel=createSatchel({...ctx,ui,icon});
  const sites=el(root,'div','trip-sites cabin-ui');
  const plaques=new Map();
  const extras=new Map();
  for(const [id,at] of [['wood',2.15],['stone',2.36]]){
    const n=click(plot,'trip-patch','ridge-'+id,'',patchNames[id]);
    n.dataset.patch=id;
    extras.set(id,{n,image:el(n,'canvas',''),tag:el(n,'span','trip-caption',patchNames[id]),at});
  }
  const welcome=el(ui,'div','trip-welcome');
  const houseName=el(welcome,'span','');
  const lamp=click(welcome,'','light-house','点亮星灯','点亮星灯需要随身的 1 份铜矿和 1 颗水晶');
  const lantern=el(room,'div','trip-star');
  lantern.innerHTML='<svg viewBox="0 0 24 31" shape-rendering="crispEdges"><path fill="#391a2b" d="M11 0h2v7h4v3h3v3h2v12h-4v3h-4v3h-4v-3H6v-3H2V13h2v-3h3V7h4z"/><path fill="#d89146" d="M8 8h8v3h3v2H5v-2h3zM4 23h16v2h-4v2H8v-2H4z"/><path fill="#6af7ff" d="M5 14h14v8H5z"/><path fill="#fff8c1" d="M11 12h2v4h4v3h-4v4h-2v-4H7v-3h4z"/></svg>';
  const cards=el(ui,'div','trip-cards');
  const seatNodes={};
  for (const role of ['host','guest']) {
    const card=click(cards,'trip-card',role,'','切换到'+name(role)+'，再次点击打开背包');
    card.dataset.seat=role;
    const head=el(card,'span','trip-heading');
    el(head,'span','trip-name',name(role));
    el(head,'small','',role==='host'?'1':'2');
    seatNodes[role]=card;
  }
  const region=el(ui,'div','trip-region');
  sprite(region,'compass');
  const locations=['风铃平原','向阳田野','星落矿岭'].map((text,i)=>click(region,'trip-stop','go-'+i,text,'两只一起去'+text));
  const title=el(region,'span','','');
  const menu=el(ui,'nav','trip-menu');
  const auto=click(menu,'','auto','','自由行动或等候');
  const audio=click(menu,'','sound','音效','开关音效');
  click(menu,'','help','?','查看玩法');
  click(menu,'trip-quit','exit','离开','保存并离开 Esc');
  const bar=el(ui,'div','trip-bar');
  const quick=(id,text,key,art)=>{
    const cell=click(bar,'trip-quick',id,'',text+' '+key);
    if (art) sprite(cell,art);
    el(cell,'span','',text);
    el(cell,'kbd','',key);return cell;
  };
  const cross=quick('cross','进屋','F','house');
  quick('bag','背包','I','pack');
  const special=quick('near','采集','E','berry');
  const build=quick('home','建家','H','bench');
  quick('blocks','搭积木','B','wood');
  quick('lounge','客厅','G','map');
  const bagToggle=click(ui,'trip-small','bag','','打开背包 I');
  sprite(bagToggle,'pack');el(bagToggle,'span','','背包 I');
  const drawer=el(ui,'dialog','trip-drawer');
  drawer.hidden=true;
  drawer.setAttribute('role','dialog');
  drawer.setAttribute('aria-label','随身背包与玩法');
  drawer.addEventListener('cancel',e=>{e.preventDefault();command('close');});
  drawer.addEventListener('click',e=>{
    if(e.target!==drawer) return;
    const box=drawer.getBoundingClientRect();
    if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) command('close');
  });
  const veil=el(ui,'div','trip-veil');
  const marker=el(ui,'i','trip-marker');
  el(marker,'i','');
  let lastRoom='',lastDrawer='',offset=0,dimensions,regionId=-1,nearby='';
  function resize(field,scene,home) {
    const {height:h,floor,cellSize}=field;
    const w=field.viewWidth || field.width;
    dimensions={width:w,height:h,floor,cellSize,night:root.dataset.light==='night',weather:root.dataset.weather,rain:root.dataset.weather==='rain'};
    const size=Math.max(1,Math.min(6,w/480,h/258));
    const style=scene==='home'?(home?.style || 'hearth'):undefined;
    const key=[w,h,floor,root.dataset.light,root.dataset.weather,style].join('/');
    root.style.setProperty('--trip-floor',floor+'px');
    if (scene==='plain') {
      horizon.resize(dimensions);
      Object.assign(house.style,{left:w*cabinX+'px',width:size*116+'px',height:size*100+'px'});
      for (const [id,{n,at}] of [...patches,...extras]) {
        const s=size*(id==='wood'?1.08:id==='stone'?.89:.87);
        Object.assign(n.style,{width:s*64+'px',height:s*76+'px',left:(at??patchPositions[id])*w+'px'});
      }
    } else if (scene!=='mine') {
      fire.hidden=!!style;
      houseName.textContent=home?.name || '我们的家';
      if (key!==lastRoom) {
        lastRoom=key;
        const art=paintLodge(canvas,w,h,floor,root.dataset.light==='night',root.dataset.weather,style);
        art.panes.forEach((style,i)=>Object.assign(panes[i].style,style));
        Object.assign(fire.style,art.hearth);
      }
      Object.assign(returnDoor.style,{width:cellSize*1.95+'px',height:cellSize*3.3+'px',left:w*cabinX+'px'});
    }
  }
  function scroll(x) {
    offset=x;
    horizon.scroll(x);
    const width=dimensions?.width || innerWidth;
    garden.inert=x<width*.035 || x>width*1.965;
    house.inert=x>width*.4;
    for (const [id,p] of patches) p.n.tabIndex=x>(patchPositions[id]+.06)*width?-1:0;
    for (const p of extras.values()) p.n.tabIndex=x<(p.at-1)*width?-1:0;
    throws.style.translate=plot.style.translate=garden.style.translate=sites.style.translate=x?-x+'px 0':'';
  }
  function homes(list,rooms) {
    for (const [key,entry] of plaques) if (!list.some(h=>h.key===key)){
      entry.sign.remove();entry.threshold.remove();entry.east?.remove();plaques.delete(key);
    }
    for (const h of list) {
      const id='live-'+h.key;
      if(!plaques.has(h.key)) {
        const sign=click(sites,'trip-homelabel',id,'','进入'+h.name);
        const threshold=click(sites,'trip-threshold',id,'','推门进入'+h.name);
        plaques.set(h.key,{sign,threshold});
      }
      const entry=plaques.get(h.key),{sign,threshold}=entry,s=ctx.outdoor.cellSize;
      if(h.eastX!=null && !entry.east) {
        entry.east=click(sites,'trip-threshold trip-east','live-east-'+h.key,'','推右门进入'+h.name);
      } else if(h.eastX==null && entry.east) {
        entry.east.remove();delete entry.east;
      }
      sign.textContent=rooms.has(h.key)?'回家 F':'入住 F';
      Object.assign(sign.style,{left:h.center+'px',top:h.y-10+'px'});
      Object.assign(threshold.style,{left:h.x+'px',width:s+'px',height:2*s+'px'});
      if(entry.east)Object.assign(entry.east.style,{left:h.eastX+'px',width:s+'px',height:2*s+'px'});
    }
  }
  function locate(id,action) {
    if (id!==regionId) {
      regionId=id;
      locations.forEach((n,i)=>n.setAttribute('aria-pressed',String(i===id)));
    }
    if(nearby===action)return;
    nearby=action;
    cross.querySelector('span:not(.trip-icon)').textContent=action;
  }
  function drawBag(state,role,stock,busy,kind) {
    if (!kind) {
      if (drawer.open) drawer.close();
      drawer.hidden=true;lastDrawer='';return;
    }
    const person=state[role],duo=roles().length===2;
    const key=JSON.stringify([kind,role,person.bag,person.hp,person.food,duo,busy,stock.axe,stock.pick,stock.wood,stock.stone]);
    if (key===lastDrawer) return;
    lastDrawer=key;
    const focus=drawer.contains(document.activeElement) ? document.activeElement.dataset.trail : null;
    drawer.hidden=false;
    drawer.replaceChildren();
    const header=el(drawer,'header','');
    sprite(header,kind==='bag'?'pack':'compass');
    el(header,'strong','',kind==='bag'?name(role)+'的背包':'风铃原野 · 旅行手册');
    click(header,'','close','×','关闭 Esc');
    if (!drawer.open) drawer.showModal();
    if (kind==='help') {
      for (const [label,text] of [
        ['横向探索','点上方地名让两只一起跑过去，或按 1 / 2 选伙伴。点地面、按 A / D 行走，空格跳跃。'],
        ['掏物品','滚轮或 [ ] 选物品，R 或点中间使用，Q 抛给伙伴。生命、饱食有变化时在头顶短暂出现。'],
        ['田野 T','点土垄播种，再点一次浇水。下雨会帮忙。长熟后点作物收获，缺种子去左边的小摊领。'],
        ['下矿 M','点矿脉敲碎矿石，石镐更快。清完一层再下楼。按 F 坐升降机回地面。'],
        ['结伴远行','每次双宠来访，先商量想做什么。开着双宠模型时每次进门最多三轮，可能计费。其余时间由本地事件接力，点击角色就能接手。'],
        ['偶遇','敲碎深层矿脉时有机会塌方，没有木料也能借井架脱困。想烤派时会一起凑齐麦穗和红莓。'],
        ['找食物','点果丛、麦田、树和矿石。也可以走到附近按 E 采集。背包 I 可以吃、烤派或分给伙伴。'],
        ['照顾她们','走动和劳动消耗饱食度。摔落三格以上会受伤。饥饿时会自动吃饭，吃饱后休息能恢复生命。'],
        ['搭新家','背包中存入木料和石料，或按 H 让她们自己采集、制作工具、搭房。按 B 自由放积木，Q 收起。'],
        ['搬新家','点新屋门牌入住。用一份铜矿和一颗水晶点亮星灯。屋内积木会单独保存。按 G 去客厅下棋，Esc 保存离开。'],
      ]){
        const row=el(drawer,'p','trip-help');el(row,'b','',label);el(row,'span','',text);
      }
      return;
    }
    const stats=el(drawer,'div','trip-stats');
    sprite(stats,'hp');el(stats,'span','','生命 '+person.hp+' / 20');
    sprite(stats,'food');el(stats,'span','','饱食 '+person.food+' / 20');
    if (duo) click(stats,'','switch','换伙伴');
    const other=role==='host'?'guest':'host';
    const grid=el(drawer,'div','trip-pack');
    for (const [id,item] of Object.entries(ITEMS)){
      const tile=el(grid,'div','trip-item');
      tile.dataset.item=id;
      const take=click(tile,'trip-take','roll-'+id,'','拿出'+item.name);
      sprite(take,id);
      take.disabled=!person.bag[id];
      el(tile,'span','',item.name);
      el(tile,'b','',String(person.bag[id]));
      if (item.food) {
        click(tile,'','eat-'+id,'吃掉','饱食 +'+item.food+'，生命 +'+item.heal).disabled=!person.bag[id] || person.food===20 && person.hp===20;
      }
      if (duo)click(tile,'','give-'+id,'给伙伴','把一份'+item.name+'送给'+name(other)).disabled=!person.bag[id] || state[other].bag[id]>=99;
    }
    el(drawer,'small','trip-hint','点图标拿到手里，滚轮切换，按 R 使用。'+(duo?'按 Q 抛给伙伴。':''));
    if(state.outings?.recent?.length)el(drawer,'small','trip-hint','最近的主意　'+state.outings.recent.map(id=>OUTINGS[id]).join(' · '));
    if(duo && (state.team.rescues || state.team.meals || state.team.gifts)){
      const {rescues,meals,gifts,helper}=state.team;
      const recent=helper?'　上次搭梯的是'+name(helper):'';
      el(drawer,'small','trip-hint','一起远行　互救 '+rescues+' 次　送食 '+gifts+' 次　合烤 '+meals+' 次'+recent);
    }
    const make=el(drawer,'div','trip-recipe');
    sprite(make,'pie');
    el(make,'span','','2 麦穗 + 1 红莓 · 饱食 +10 / 生命 +6');
    click(make,'','bake','烤浆果派').disabled=person.bag.wheat<2 || !person.bag.berry || person.bag.pie>=99;
    const depot=el(drawer,'div','trip-depot');
    sprite(depot,'bench');
    const info=el(depot,'div','');
    el(info,'b','','共用工作台　木料 '+stock.wood+'　石料 '+stock.stone);
    el(info,'small','','建家会优先使用这里的材料');
    const canGive= ['wood','stone'].some(id=>person.bag[id] && stock[id]<99);
    click(depot,'','store',busy?'施工中':'存入建材').disabled=busy || !canGive;
    const gear=el(drawer,'div','trip-gear');
    for (const [id,title,desc] of [['axe','石斧','采木'],['pick','石镐','凿石']]){
      const row=el(gear,'div','');
      sprite(row,id);
      const txt=el(row,'div','');
      el(txt,'strong','',title);
      el(txt,'small','',stock[id]?desc+' +3':id==='axe'?'2 木 + 1 石':'2 木 + 2 石');
      if (!stock[id]) click(row,'','craft-'+id,'制作','缺少材料时会先采集').disabled=busy;
    }
    if (focus) Array.from(drawer.querySelectorAll('button')).find(n=>n.dataset.trail===focus)?.focus({preventScroll:true});
  }
  function render(state,role,stock,enabled,working,drawerKind) {
    for (const [seat,card] of Object.entries(seatNodes)) {
      card.hidden=!roles().includes(seat);
      card.setAttribute('aria-pressed',String(seat===role));
      card.title=name(seat)+' · 生命 '+state[seat].hp+'/20 · 饱食 '+state[seat].food+'/20';
    }
    satchel.render(state,role);
    auto.setAttribute('aria-pressed',String(enabled));
    audio.setAttribute('aria-pressed',String(!!soundOn?.()));
    audio.textContent=soundOn?.()?'音效':'静音';
    auto.textContent=enabled?'自主玩耍':'等候中';
    build.querySelector('span:not(.trip-icon)').textContent=working?'暂停':stock.paused?'继续建家':stock.complete?'再建一间':'建家';
    const underground=state.scene==='mine';
    title.hidden=!underground;
    for (const stop of locations) stop.hidden=underground;
    if(underground)title.textContent='地下 '+(state.mine.depth+1)+' 层 · '+mineName(state.mine);
    if(dimensions){
      if(state.scene==='plain')farm.render(state.farm,dimensions);
      if(underground)mine.render(state.mine,dimensions);
    }
    welcome.hidden=state.scene!=='home';
    if(!welcome.hidden) {
      const lit=state.lights.includes(state.residence);
      lamp.textContent=lit?'星灯已点亮':'点亮星灯';
      lamp.disabled=lit;
      lantern.hidden=!lit;
      room.classList.toggle('glowing',lit);
    }else{lantern.hidden=true;room.classList.remove('glowing');}
    special.querySelector('span:not(.trip-icon)').textContent=underground?'开采':state.zone===1?'耕种':'采集';
    const tool=underground?'pick':state.zone===1?'seed':'berry';
    if(special.dataset.tool!==tool) {
      special.dataset.tool=tool;
      special.querySelector('.trip-icon').innerHTML=icon(tool);
    }
    for (const [id,{n,image,tag}] of [...patches,...extras]) {
      const time=state.regrow[id];
      const spent=String(!!time);
      if (n.dataset.spent!==spent) {
        n.dataset.spent=spent;
        paintPatch(image,id,!!time);
      }
      tag.textContent=time?time+' 秒':patchNames[id];
      n.title=tag.textContent;
    }
    drawBag(state,role,stock,working,drawerKind);
  }
  function point(p,size,hidden) {
    satchel.position(offset);
    marker.hidden=hidden;
    if(!hidden)marker.style.transform='translate('+Math.round(p.x-offset-6)+'px,'+Math.round(p.y+6)+'px)';
  }
  function animateItem(id,from,frames,ms,dir=1,size=28) {
    const node=sprite(ui,id);
    node.classList.add('trip-prop');
    Object.assign(node.style,{left:from.x-offset-size/2+'px',top:from.y-size*.8+'px',width:size+'px',height:size+'px',scale:dir+' 1'});
    const motion=node.animate(frames,{duration:ms,easing:'ease-out'});
    motion.onfinish=motion.oncancel=()=>node.remove();
  }
  function pass(id,from,to) {
    const dx=to.x-from.x,dy=to.y-from.y;
    animateItem(id,from,[{translate:'0 0'},{translate:dx*.53+'px '+(dy*.5-65)+'px',offset:.46},
      {translate:dx+'px '+dy+'px',opacity:.2}],540);
  }
  // A handoff stays in world space even if the camera is still settling.
  // The body animation never replaces or mirrors the figure canvas.
  function gesture(role,kind,dir) {
    const body=root.querySelector('.cabin-pet[data-role="'+role+'"] .cabin-pet-body');
    if (!body) return;
    const frames=kind==='throw'?
      [[0,0,0,1,1],[-6,4,-16,1.08,.86],[5,-5,15,.96,1.08],[0,0,0,1,1]]:
      [[0,0,0,1,1],[2,3,8,1.12,.85],[4,-15,4,.93,1.12],[-2,3,-9,1.09,.89],[0,0,0,1,1]];
    return body.animate(frames.map(([x,y,a,w,h])=>({
      translate:dir*x+'px '+y+'px',rotate:dir*a+'deg',scale:w+' '+h
    })),{duration:kind==='throw'?490:460,easing:'ease-in-out'});
  }
  function toss(id,from,to,ms) {
    const n=sprite(throws,id);
    n.classList.add('trip-prop','trip-toss');
    n.dataset.item=id;
    Object.assign(n.style,{left:from.x-16+'px',top:from.y-16+'px',width:'32px',height:'32px'});
    const dx=to.x-from.x,dy=to.y-from.y-14;
    const arc=Math.min(from.y*.55,Math.max(84,Math.min(158,Math.abs(dx)*.46)));
    const frames=Array.from({length:21},(_,i)=>{
      const t=i/20;
      return {translate:dx*t+'px '+(dy*t-4*arc*t*(1-t))+'px',rotate:Math.sign(dx)*360*t+'deg'};
    });
    const flight=n.animate(frames,{duration:ms,fill:'forwards'});
    flight.oncancel=flight.onfinish=()=>n.remove();
    return flight;
  }
  function action(id,ms,grip,tool,dir,ridge=false) {
    (ridge?extras:patches).get(id)?.n.animate?.([{rotate:'0deg'},{rotate:'-5deg'},{rotate:'4deg'},{rotate:'0deg'}],{duration:ms});
    if (tool) animateItem(tool,grip,[{rotate:-32*dir+'deg'},{rotate:101*dir+'deg',offset:.55},
      {rotate:18*dir+'deg'}],ms,dir,40);
  }
  return {resize,render,point,action,pass,gesture,toss,discuss,door,returnDoor,veil,patches,patchPositions,cave,
    prop(id){
      const n=sprite(ui,id);
      n.classList.add('trip-prop');
      n.dataset.item=id;
      return n;
    },
    satchel,scroll,locate,homes,farm,mine,plaques,extra:id=>extras.get(id),
    shaft:meadow.querySelector('[data-horizon=mine]'),
    freeze(){ satchel.clear();if(drawer.open)drawer.close();ui.hidden=true;meadow.inert=cave.inert=sites.inert=returnDoor.inert=true; },
    remove(){ horizon.remove();farm.remove();mine.remove();sites.remove();cave.remove();meadow.remove();room.remove();returnDoor.remove();ui.remove(); }};
}
