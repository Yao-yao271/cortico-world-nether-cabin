import { PLACES, PRIORITIES, planOf } from './cabin-council.js';
import { homesteadArt } from './cabin-homestead-art.js';
import { HOUSE_STYLES } from './cabin-homestead-plan.js';

function add(parent,tag,cls,text) {
  const node=document.createElement(tag);
  node.className=cls;
  if (text!=null) node.textContent=text;
  parent.append(node);
  return node;
}

// Only the built-in pixel drawings go through the SVG parser.
function picture(parent,id) {
  add(parent,'span','council-art').innerHTML=homesteadArt(id);
}

export function renderCouncil(board,info) {
  const live=info.mode==='live';
  const replies=info.replies.slice(-3);
  const plan=planOf(info.plan);
  const name=role=>info.names[role] || (role==='guest' ? '小伙伴' : '主宠');
  const header=add(board,'div','council-heading');
  picture(header,'map');
  add(header,'strong','council-title','行前手记');
  const badge=add(header,'span','council-mode',live ? '双宠商量 · 使用当前模型' : '演示 · 未连模型');
  badge.dataset.mode=live ? 'live' : 'demo';
  const pause=add(header,'span','council-pause');
  add(pause,'kbd','','H');
  add(pause,'span','','暂停');

  const page=add(board,'div','council-page');
  const places=add(page,'div','council-places');
  for (const [id,place] of Object.entries(PLACES)) {
    const card=add(places,'div','council-card');
    card.dataset.place=id;
    if (plan?.place===id) card.dataset.choice='chosen';
    else if (!plan && replies.at(-1)?.place===id) card.dataset.choice='proposed';
    picture(card,id);
    const details=add(card,'div','council-place');
    add(details,'strong','',place.label);
    add(details,'small','',place.wood+' · '+place.stone);
  }
  for (const reply of replies) {
    const row=add(page,'div','cabin-council-line');
    row.dataset.role=reply.role==='guest' ? 'guest' : 'host';
    add(row,'bdi','council-name',name(row.dataset.role));
    add(row,'span','council-words',reply.line);
  }
  const note=add(board,'div','council-note');
  if (plan) {
    const style=HOUSE_STYLES.find(item=>item.id===plan.style);
    picture(note,'house');
    add(note,'strong','council-result','说好啦');
    add(note,'span','council-route',[PLACES[plan.place].label,style.label,PRIORITIES[plan.priority]].join(' · '));
  } else if (info.waiting) {
    add(note,'bdi','council-who',name(info.waiting));
    add(note,'span','','正在想下一步…');
  } else {
    add(note,'span','',replies.length ? '正在商量最后的路线…' : '摊开地图，选个地方安家…');
  }
}
