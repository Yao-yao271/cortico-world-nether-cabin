import { BLOCK_TYPE_MAP, footprintCells } from './cabin-blocks.js';

export const HOUSE_WIDTH = 7;
export const HOUSE_HEIGHT = 6;
export const DEFAULT_HOUSE_STYLE = 'hearth';
export const HOUSE_STYLES = [
  {id:'hearth',label:'暖灯木屋',hint:'双窗木墙，石瓦屋脊下亮着一盏灯',wood:21,stone:13},
  {id:'garden',label:'草顶小屋',hint:'绿草铺满屋檐，烟囱从右边探出头',wood:18,stone:11},
  {id:'watch',label:'星灯双塔',hint:'两座石塔之间，双灯照亮玻璃天窗',wood:9,stone:23},
];

// Bottom to top. All styles leave the same 5×3 play area between the two 1×2 doors.
const types = {o:'oak', l:'log', c:'cobble', w:'glass', d:'door', a:'lantern', g:'grass'};
const layouts = {
  hearth:{
    bg:['.loool.', '.owowo.', '.owowo.'],
    fg:['d.....d', '.......', 'l.....l', 'cloaolc', '.clwlc.', '..ccc..'],
  },
  garden:{
    bg:['.loool.', '.owowo.', '.l...l.'],
    fg:['d.....d', '.......', 'l.....l', 'gloaolg', '.ggggg.', '.....c.'],
  },
  watch:{
    bg:['.coooc.', '.lwwwl.', '.lwwwl.'],
    fg:['d.....d', '.......', 'c.....c', 'cawwwac', 'cc...cc', 'c.....c'],
  },
};

export function houseSteps(left,style=DEFAULT_HOUSE_STYLE) {
  if (typeof style!=='string' || !Object.hasOwn(layouts,style)) return [];
  const steps = [];
  for (const [layer,rows] of Object.entries(layouts[style])) {
    rows.forEach((line,row) => [...line].forEach((ch,dx) => {
      if (ch==='.') return;
      const step = {col:left+dx,row,type:types[ch],layer};
      if (ch==='a') step.state = {manual:true};
      steps.push(step);
    }));
  }
  return steps;
}

// Reserve the entire rectangle, including both layers of the air under the eaves.
// Keep a walkable cell outside each door and stay clear of the return portal.
function obstruction(field,left,own) {
  const right = left+HOUSE_WIDTH-1;
  if (!field.inside(left-1,0) || !field.inside(right+1,HOUSE_HEIGHT-1) ||
      (field.buildLeftPx && field.colToX(left)-field.cellSize/2<field.buildLeftPx) ||
      field.colToX(right+1)+field.cellSize/2 > field.width-field.portalRightReserve ||
      field.tierTopY(HOUSE_HEIGHT-1)<0) return '需要七格宽、六格高的空地，两端门外各留一格。';
  for (const b of field.blocks) {
    if (own?.has(b) || b.row>=HOUSE_HEIGHT) continue;
    if (b.col<=right && b.col+b.w>left) return '这里已有积木，换一块空地吧。';
    if (b.layer==='fg' && b.row<2 && b.col<=right+1 && b.col+b.w>left-1) return '请在两扇门外各留一格通道。';
  }
  return '';
}

export function findHomestead(field,actors,point,canReach,style=DEFAULT_HOUSE_STYLE) {
  if (!actors.length || actors.length>2 || !HOUSE_STYLES.some(s=>s.id===style)) return null;
  const options = [];
  const positions = actors.map(role=>point(role).x);
  for (let left=1; left+HOUSE_WIDTH<field.cols; left++) {
    if (obstruction(field,left)) continue;
    const cost = positions.reduce((sum,x,i)=>sum+Math.abs(x-field.colToX(left+1+i*4)),0) +
      (field.buildLeftPx ? Math.abs(field.colToX(left+3)-(field.viewWidth||field.width)*.5625)*4 :
        Math.abs(field.colToX(left+3)-field.width/2)*.5);
    options.push({left,cost});
  }
  options.sort((a,b)=>a.cost-b.cost);
  const site = options.find(({left})=>actors.every((role,i)=>canReach(role,left+1+i*4,0)));
  return site ? {left:site.left,steps:houseSteps(site.left,style)} : null;
}

const pieces = new WeakSet();
const key = b => [b.layer,b.col,b.row].join('/');
const staged = (field,b) => pieces.has(b) && b.temporary && !b.paid && field.blocks.includes(b);

export function siteProblem(field,steps,temporary=[]) {
  const left = Math.min(...steps.map(s=>s.col));
  const plan = new Map(steps.map(s=>[key(s),s.type]));
  const matches = HOUSE_STYLES.some(({id})=>{
    const expected = houseSteps(left,id);
    return steps.length===expected.length && expected.every(s=>plan.get(key(s))===s.type);
  });
  if (!matches) return '小屋图纸有重叠或缺失。';
  const own = new Set(temporary);
  if (own.size!==temporary.length || temporary.some(b=>!staged(field,b) || b.carriedBy ||
      plan.get(key(b))!==b.type || footprintCells(b).some(c=>field.at(c.col,c.row,b.layer)!==b))) {
    return '正在搭建的积木被移动了。';
  }
  const issue = obstruction(field,left,own);
  if (issue) return issue;
  if (field.blocks.length-own.size+steps.length>field.maxBlocks) return '方块数量将超过房间上限。';
  if (field.supplyMode==='quota') {
    const needed = new Map();
    for (const {type} of steps) needed.set(type,(needed.get(type)||0)+1);
    for (const [type,count] of needed) {
      if (!Number.isSafeInteger(field.inventory[type]) || field.inventory[type]<count) {
        return BLOCK_TYPE_MAP[type].label+'不够，搭建小屋需要 '+count+' 块。';
      }
    }
  }
  return '';
}

export function buildPiece(field,step) {
  if (field.canPlace(step.type,step.col,step.row,step.layer)) return null;
  const block = field.add({...step, temporary:true, by:'pet'});
  // The quota is charged at completion. A snapshot must not refund borrowed pieces.
  block.paid = false;
  pieces.add(block);
  return block;
}

export function discardBuild(field,temporary) {
  for (const block of temporary) if (staged(field,block)) field.erase(block);
}

export function finishBuild(field,steps,temporary) {
  const error = siteProblem(field,steps,temporary);
  if (error) return {error};
  if (temporary.length!==steps.length) return {error:'小屋还没搭完。'};
  // One undo snapshot excludes all temporary pieces. Do not fire existing circuits.
  field.remember();
  for (const block of temporary) {
    block.temporary = false;
    block.paid = field.supplyMode==='quota';
    if (block.paid) field.inventory[block.type]--;
  }
  return {ok:true};
}
