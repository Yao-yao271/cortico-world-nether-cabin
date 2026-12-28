// Portable blueprints contain relative cells and editable state only, never runtime IDs.
import { BLOCK_TYPE_MAP, blockCells, blockState, footprintCells, legacyLayout } from './cabin-blocks.js';

const code = {
  o:'oak', l:'log', c:'cobble', g:'grass', w:'glass', d:'door', a:'lantern', b:'bed',
  h:'chest', k:'workbench', u:'cushion', r:'crystal', s:'slime', z:'sand', v:'lever',
  n:'noteblock', f:'bookshelf',
};
export function normalizeBlueprint(source) {
  if (!Array.isArray(source?.blocks) || !source.blocks.length || source.blocks.length>300) return null;
  const cells = new Set(), blocks = [];
  let minX=Infinity, minY=Infinity, maxX=0, maxY=0;
  for (const b of source.blocks) {
    const dx=b?.dx ?? b?.col, dy=b?.dy ?? b?.row, type=b?.type, layer=b?.layer ?? 'fg';
    if (!Number.isSafeInteger(dx) || dx<0 || !Number.isSafeInteger(dy) || dy<0 ||
        typeof type!=='string' || !Object.hasOwn(BLOCK_TYPE_MAP,type) ||
        !(layer==='fg' || (layer==='bg' && BLOCK_TYPE_MAP[type].bg))) return null;
    for (const c of blockCells(type,dx,dy)) {
      const id = [c.col,c.row,layer].join('/');
      if (cells.has(id)) return null;
      cells.add(id);
      minX=Math.min(minX,c.col); minY=Math.min(minY,c.row);
      maxX=Math.max(maxX,c.col); maxY=Math.max(maxY,c.row);
    }
    blocks.push({dx,dy,layer,type,state:blockState(type,b.state)});
  }
  if (maxY-minY>=11 || maxX-minX>=300) return null;
  for (const b of blocks) { b.dx-=minX; b.dy-=minY; }
  return {name:String(source.name ?? '').trim().slice(0,24),width:maxX-minX+1,height:maxY-minY+1,blocks};
}
export function serializeBlueprint(blocks,name) {
  return normalizeBlueprint({name,blocks:blocks.filter(b => !b.temporary && !b.carriedBy)});
}

function blueprint(id,name,foreground,background=[],notes=[]) {
  const blocks=[];
  let pitch=0;
  for (const [layer,rows] of [['bg',background],['fg',foreground]]) {
    rows.forEach((line,i) => Array.from(line).forEach((ch,dx) => {
      if (ch==='.') return;
      const state = ch==='n' ? {semitone:notes[pitch++]} : ch==='a' ? {manual:id!=='music_stage'} : {};
      blocks.push({dx,dy:rows.length-1-i,layer,type:code[ch],state});
    }));
  }
  return {id,...normalizeBlueprint({name,blocks})};
}

export const BLUEPRINTS = [
  blueprint('cozy_house','温馨小木屋',
    ['.ooooo.','oooaooo','......l','d.b.hkl'],
    ['.oowoo.','.ooooo.']),
  blueprint('star_tower','猫猫观星塔',
    ['..r..a..','..l..l..','.oooooo.','..l..l..','.cl.....','cclb.d..'],
    ['..wwww..','..oooo..','..lwwl..','..lool..']),
  blueprint('music_stage','音符乐队屋',
    ['orwawso','l.....l','lv....l','annnnnl','clcwclc'],
    ['.wwwww.','.ooooo.'],[2,6,9,13,16]),
  blueprint('slime_park','黏液蹦床乐园',
    ['.....uu.','....wwww','.z..l..l','.c.....l','sss.d.ul'],
    ['....wwww','....wwoo','....oooo']),
];
export const LEGACY_PRESETS = ['cozy','stairs','scatter'];
export function getBlueprint(id,cols=12) {
  return BLUEPRINTS.find(b => b.id===id) ??
    (LEGACY_PRESETS.includes(id) ? {id,...serializeBlueprint(legacyLayout(id,cols),id)} : null);
}

const furnishings = new Set(['bed','chest','lantern','workbench','lever','bookshelf','cushion','noteblock','door']);
function phase(b,roof) {
  if (b.layer==='bg') return 0;
  if (b.dy===roof || b.dy>=2 && b.type==='oak') return 4;
  if (furnishings.has(b.type)) return 2;
  return b.dy<=1 ? 1:3;
}
export function planBlueprintBuild(blueprint,col=0,row=0) {
  const bp = normalizeBlueprint(blueprint);
  if (!bp || ![col,row].every(n => Number.isSafeInteger(n) && n>=0)) return [];
  return bp.blocks.map(({dx,dy,...b}) => ({
    ...b,col:col+dx,row:row+dy,phase:phase({...b,dy},bp.height-1),
  })).sort((a,b) => a.phase-b.phase || a.row-b.row || a.col-b.col);
}

// Prefer a clean site near the middle. Never replace an existing unrelated build.
export function findSite(field,bp) {
  if (bp.height>field.maxRows || bp.width>field.cols) return null;
  const center=(field.cols-bp.width)/2;
  const sites=Array.from({length:field.cols-bp.width+1},(_,i)=>i)
    .sort((a,b)=>Math.abs(a-center)-Math.abs(b-center));
  for (const col of sites) {
    if (field.colToX(col+bp.width-1)+field.cellSize/2 > field.width-field.portalRightReserve) continue;
    if (!field.blocks.some(b => footprintCells(b).some(c =>
      c.col>=col && c.col<col+bp.width && c.row<bp.height))) return col;
  }
  return null;
}

// Centered footprint within safe portal bounds (used when user explicitly clears colliding blocks).
export function centeredSite(field,bp) {
  if (!bp || bp.height>field.maxRows || bp.width>field.cols) return null;
  const center=(field.cols-bp.width)/2;
  const sites=Array.from({length:field.cols-bp.width+1},(_,i)=>i)
    .sort((a,b)=>Math.abs(a-center)-Math.abs(b-center));
  for (const col of sites) {
    if (field.colToX(col+bp.width-1)+field.cellSize/2 <= field.width-field.portalRightReserve) return col;
  }
  return null;
}
