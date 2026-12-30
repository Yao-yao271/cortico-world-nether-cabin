// A door on the ground floor is an address, not a copy of the starter room.
// Closing a door, changing a roof or rebuilding a wall never erases its interior.
export const MAX_ROOMS=6;
export function roomKey(value) {
  return typeof value==='string' && /^plot-(0|[1-9]\d{0,3})$/.test(value) &&
    Number(value.slice(5))<4096;
}
export function findResidences(field) {
  if (!field || field.blocks.some(b=>b.temporary)) return [];
  const homes=[];
  for (const house of field.detectHouses()) {
    const {left,right,bottom,top}=house;
    if (bottom || homes.some(h=>h.left===left)) continue;
    const [entry,east]=[left,right].filter(col=>field.at(col,0)?.type==='door');
    if (entry==null) continue;
    const span=right-left+1;
    const roof=field.blocks.filter(b=>b.layer==='fg' && b.col>=left && b.col<=right && b.row>=top);
    const style=roof.some(b=>b.type==='grass')?'garden':
      roof.filter(b=>b.type==='lantern').length>=2?'watch':'hearth';
    homes.push({key:'plot-'+left,left,right,top,entry,style,eastX:east==null?null:field.colToX(east),
      name:({garden:'草顶小屋',watch:'星灯双塔',hearth:'暖灯小屋'})[style],
      x:field.colToX(entry),center:field.colToX(left)+(span-1)*field.cellSize/2,
      y:field.tierTopY(Math.max(...roof.map(b=>b.row),top))});
  }
  return homes;
}

// Start with just enough furniture to sleep and make things. The rest belongs
// to the player. Dates, names and visit credentials are never room identifiers.
export function furnishResidence(field,style) {
  if (field.supplyMode!=='creative') return;
  const add=(type,col,row=0,state)=>field.add({type,col,row,state,layer:'fg'});
  add('bed',1,0,{facing:'right'});
  add('chest',0);
  add('lantern',0,1,{manual:true});
  add('workbench',field.cols-1);
  if (field.cols>=12) {
    add(style==='garden'?'grass':style==='watch'?'crystal':'bookshelf',field.cols-2);
    add('cushion',field.cols-4);
  }
}

export function lightResidence(state,role) {
  if (state.scene!=='home' || !roomKey(state.residence) || state.lights.includes(state.residence) ||
      state.lights.length>=MAX_ROOMS || !['host','guest'].includes(role)) return false;
  const bag=state[role].bag;
  if (bag.copper<1 || bag.crystal<1) return false;
  bag.copper--;bag.crystal--;
  state.lights.push(state.residence);
  return true;
}
