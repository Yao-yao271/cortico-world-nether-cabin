import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { BLOCK_TYPE_MAP, ROOM_SCALES, CabinBlockField, blockCells, blockDims, blockState, quotaMap } from '../web/cabin-blocks.js';
import { normalizeBlueprint } from '../web/cabin-blueprints.js';
import { MOMENTS } from '../web/cabin-moments.js';
import { parlorPrefs } from '../web/cabin-parlor-data.js';
import { readTrail } from '../web/cabin-packs.js';
import { MAX_ROOMS, findResidences, roomKey } from '../web/cabin-residence.js';
import { planOf } from '../web/cabin-council.js';

export const CABIN_BYTES = 384 * 1024;
const object = v => v && typeof v==='object' && !Array.isArray(v);
const idPattern = /^bp-[a-f0-9-]{1,40}$/;
const integer = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;

function requireValid(ok,reason='木屋数据格式无效') {
  if (!ok) throw new TypeError(reason);
}
function quantities(value) {
  requireValid(object(value) && Object.entries(value).every(([id,n])=>
    Object.hasOwn(BLOCK_TYPE_MAP,id) && Number.isFinite(n)),'请检查方块种类和配额');
  return quotaMap(value);
}
function patchPrefs(old,patch,loading=false) {
  requireValid(object(patch));
  const next={...old};
  for (const key of ['safeTnt','autoBuild','dim']) if (Object.hasOwn(patch,key)) {
    requireValid(typeof patch[key]==='boolean');
    next[key]=patch[key];
  }
  if ('sky' in patch) {
    requireValid(['clear','rain','snow'].includes(patch.sky), '未知的窗外天气');
    next.sky=patch.sky;
  }
  if ('roomScale' in patch) {
    if (ROOM_SCALES.includes(patch.roomScale)) next.roomScale=patch.roomScale;
    else requireValid(loading, '未知的木屋比例');
  }
  if ('homestead' in patch) {
    const s=patch.homestead;
    const valid=object(s) && integer(s.wood,0,99) && integer(s.stone,0,99) &&
      ['axe','pick','paused','complete'].every(k=>typeof s[k]==='boolean');
    if (valid) {
      const {wood,stone,axe,pick,paused,complete}=s;
      next.homestead={wood,stone,axe,pick,paused,complete};
      for (const key of ['plan','lastTrip']) if (key in s) {
        const plan=planOf(s[key]);
        if (plan && (key!=='plan' || !complete)) next.homestead[key]=plan;
        else requireValid(loading,'未知的双宠建家计划');
      }
    } else requireValid(loading,'请检查建家材料和工具');
  }
  if ('parlor' in patch) {
    const prefs=parlorPrefs(patch.parlor);
    if (prefs) next.parlor=prefs;
    else requireValid(loading,'请检查客厅偏好和对局记录');
  }
  if ('trail' in patch) {
    const trail=readTrail(patch.trail);
    if (trail) next.trail=trail;
    else requireValid(loading,'请检查背包、体力和场景');
  }
  if ('momentMarks' in patch) {
    const ids = Array.isArray(patch.momentMarks) ? patch.momentMarks : [];
    const known = ids.filter(id => MOMENTS.some(m=>m.id===id));
    requireValid(loading || (Array.isArray(patch.momentMarks) && ids.length<=MOMENTS.length &&
      ids.length===known.length), '未知的双宠手记');
    next.momentMarks=[...new Set(known)];
  }
  if ('maxBlocks' in patch) {
    requireValid(Number.isFinite(patch.maxBlocks),'上限必须为数字');
    next.maxBlocks=Math.max(60,Math.min(600,Math.trunc(patch.maxBlocks)));
  }
  if ('supplyMode' in patch) {
    requireValid(['creative','quota'].includes(patch.supplyMode),'未知的供应模式');
    next.supplyMode=patch.supplyMode;
  }
  if ('quotas' in patch) next.quotas=quantities(patch.quotas);
  return next;
}

function cleanLayout(layout,prefs,{migrate=false,maxCols=4096}={}) {
  requireValid(object(layout) && Array.isArray(layout.blocks),'请提供木屋布局');
  requireValid(layout.blocks.length<=prefs.maxBlocks,'方块数超过房间上限');
  const minCols = Math.max(6,...layout.blocks.map(b=>{
    if (!object(b) || !Number.isSafeInteger(b.col)) return 0;
    const w = typeof b.type==='string' && Object.hasOwn(BLOCK_TYPE_MAP,b.type) ? blockDims(b.type).w : 1;
    return migrate ? Math.min(b.col+w,maxCols) : b.col+1;
  }));
  const cols=migrate ? Math.max(layout.cols ?? minCols, minCols) : (layout.cols ?? minCols);
  requireValid(integer(cols,1,maxCols),'无效网格宽度');
  const inventory=layout.inventory==null ? {...prefs.quotas} : quantities(layout.inventory);
  if (!migrate) {
    const seen=new Set();
    const blocks=layout.blocks.map(b=>{
      requireValid(object(b));
      const {col,row,type,layer}=b;
      requireValid(typeof type==='string' && Object.hasOwn(BLOCK_TYPE_MAP,type),'未知方块');
      requireValid(layer==='fg' || (layer==='bg' && BLOCK_TYPE_MAP[type].bg),'不支持的方块图层');
      const cells=blockCells(type,col,row);
      for (const c of cells) {
        requireValid(integer(c.col,0,cols-1) && integer(c.row,0,10),'方块超出网格范围');
        const id=[c.col,c.row,layer].join('/');
        requireValid(!seen.has(id),'同层格子重复');
        seen.add(id);
      }
      return {col,row,layer,type,state:blockState(type,b.state)};
    });
    return {cols,blocks,inventory};
  }
  // Gentle v0.5.1/v0.5.2 migration: prioritize multi-tile doors/beds and skip colliding legacy 1x1 cells.
  const seen=new Set();
  const blocks=[];
  const ordered=layout.blocks.map((b,index)=>({b,index})).sort((a,b)=>{
    const ma=typeof a.b?.type==='string' && BLOCK_TYPE_MAP[a.b.type]?.multiTile ? 0 : 1;
    const mb=typeof b.b?.type==='string' && BLOCK_TYPE_MAP[b.b.type]?.multiTile ? 0 : 1;
    return ma-mb || a.index-b.index;
  });
  let migratedCount=0;
  for (const {b} of ordered) {
    requireValid(object(b));
    let {col,row}=b;
    const {type,layer}=b;
    requireValid(integer(col,0,cols-1) && integer(row,0,10),'方块超出网格范围');
    requireValid(typeof type==='string' && Object.hasOwn(BLOCK_TYPE_MAP,type),'未知方块');
    requireValid(layer==='fg' || (layer==='bg' && BLOCK_TYPE_MAP[type].bg),'不支持的方块图层');
    const {w,h}=blockDims(type);
    if (h>1 && row+h-1>10) row=Math.max(0,11-h);
    if (w>1 && col+w-1>=cols) col=Math.max(0,cols-w);
    const cells=blockCells(type,col,row);
    const inBounds=cells.every(c=>integer(c.col,0,cols-1) && integer(c.row,0,10));
    const overlaps=cells.some(c=>seen.has([c.col,c.row,layer].join('/')));
    if (!inBounds || overlaps) {
      if (prefs.supplyMode==='quota') inventory[type]=Math.min(99,(inventory[type] ?? 0)+1);
      migratedCount++;
      continue;
    }
    for (const c of cells) seen.add([c.col,c.row,layer].join('/'));
    blocks.push({col,row,layer,type,state:blockState(type,b.state)});
  }
  if (migratedCount) {
    console.warn(`[cabin-state] Migrated ${migratedCount} legacy cell(s) overlapping multi-tile door/bed.`);
  }
  return {cols,blocks,inventory};
}

function cleanBlueprint(data,{migrate=false}={}) {
  requireValid(object(data) && typeof data.name==='string','请输入蓝图名称');
  const name=data.name.trim();
  requireValid(name && !/[\\/:*?"<>|\x00-\x1f]/u.test(name),'请使用简短的蓝图名，勿填入路径');
  let normalized=normalizeBlueprint(data);
  if (!normalized && migrate && Array.isArray(data.blocks) && data.blocks.length<=300) {
    const blocks=data.blocks.map(block=>({
      col:block.dx ?? block.col, row:block.dy ?? block.row,
      layer:block.layer ?? 'fg', type:block.type, state:block.state,
    }));
    const layout=cleanLayout({cols:300,blocks},{maxBlocks:300},{migrate:true,maxCols:300});
    normalized=normalizeBlueprint({name,blocks:layout.blocks});
  }
  requireValid(normalized,'请检查蓝图，最多保存 300 块');
  requireValid(idPattern.test(data.id) && integer(data.createdAt,0,Number.MAX_SAFE_INTEGER));
  return {...normalized,id:data.id,createdAt:data.createdAt};
}
function defaults() {
  // null means first use (show the original cozy preset). An empty array is a saved empty room.
  return {version:1,prefs:{safeTnt:true,autoBuild:true,maxBlocks:240,supplyMode:'creative',
    quotas:quotaMap(null,12)},layout:null,blueprints:[]};
}

// readTrail supplies defaults for a complete pre-ridge save. Missing just one
// part of a newer save must not turn it into an apparent first visit instead.
function validateLocalTrail(raw,{prefs,plain,rooms}) {
  const trail=prefs.trail;
  if (!trail) {
    requireValid(!plain && !rooms);
    return false;
  }
  const legacy=!Object.hasOwn(raw,'farm');
  for (const key of ['zone','span','residence','lights','mine']) {
    requireValid(Object.hasOwn(raw,key)!==legacy);
  }
  for (const seat of ['host','guest']) for (const item of ['seed','carrot','copper','crystal']) {
    requireValid(Object.hasOwn(raw[seat].bag,item)!==legacy);
  }
  if (legacy) {
    requireValid(!rooms && ['plain','cabin'].includes(trail.scene));
    return true;
  }
  const savedRoom=key=>Object.hasOwn(rooms??{},key);
  requireValid(trail.lights.length===raw.lights.length && trail.lights.every(savedRoom));
  requireValid(!trail.residence || savedRoom(trail.residence));
  if (trail.scene==='home') {
    // A demolished exterior may still own a saved room. Only an occupied
    // address needs to be enterable right now, or restore would drop us outside.
    requireValid(plain);
    const field=new CabinBlockField({width:32*plain.cols+32,portalRightReserve:0,cellSize:32});
    for (const block of plain.blocks) field.add(block);
    requireValid(findResidences(field).some(h=>h.key===trail.residence));
  }
  return false;
}

function backupLocalSave(file) {
  const backup=join(dirname(file),'windbell.before-ridge.json');
  try { fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL); }
  catch (error) {
    if (error.code==='EEXIST' && fs.lstatSync(backup,{throwIfNoEntry:false})?.isFile()) return;
    throw Object.assign(Error('旧存档备份失败，已保留原文件。'),{code:'BACKUP_FAILED'});
  }
}

export function readCabin(file,{strict=false}={}) {
  const state=defaults();
  if (!file) return state;
  let result,beforeRidge;
  try {
    const stat=fs.statSync(file,{throwIfNoEntry:false});
    if (!stat) return state;
    requireValid(stat.isFile() && stat.size<=CABIN_BYTES);
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    requireValid(saved.version===1 && Array.isArray(saved.blueprints) && saved.blueprints.length<=8);
    const prefs=patchPrefs(state.prefs,saved.prefs,!strict);
    const options={migrate:!strict};
    const blueprints=[];
    for (const entry of saved.blueprints) {
      try {
        const plan=cleanBlueprint(entry,options);
        if (!blueprints.some(existing=>existing.id===plan.id)) blueprints.push(plan);
        else requireValid(!strict);
      } catch (error) {
        if (strict) throw error;
        console.warn('[cabin-state] Skipped an unreadable blueprint while loading the room.');
      }
    }
    result={version:1,prefs,layout:saved.layout===null?null:cleanLayout(saved.layout,prefs,options),blueprints};
    // A corrupt outdoor plot must never make a valid old cabin disappear.
    if (saved.plain || strict && 'plain' in saved) {
      try { result.plain=cleanLayout(saved.plain,prefs,options); }
      catch (error) {
        if (strict) throw error;
        console.warn('[cabin-state] Skipped unreadable outdoor plot.');
      }
    }
    if (strict && 'rooms' in saved) requireValid(object(saved.rooms) && Object.keys(saved.rooms).length<=MAX_ROOMS);
    if (object(saved.rooms)) {
      result.rooms={};
      for (const [key,layout] of Object.entries(saved.rooms)) {
        if (!roomKey(key) || Object.keys(result.rooms).length>=MAX_ROOMS) {
          requireValid(!strict);
          continue;
        }
        try { result.rooms[key]=cleanLayout(layout,prefs,options); }
        catch { if(strict)throw Error('invalid room');console.warn('[cabin-state] Skipped unreadable residence.'); }
      }
    }
    beforeRidge=strict && validateLocalTrail(saved.prefs.trail,result);
  } catch {
    if (strict) throw Object.assign(Error('本地存档无法读取，已保留原文件。'),{code:'INVALID_SAVE'});
    state.layout=cleanLayout({blocks:[]},state.prefs);
    return state;
  }
  if (beforeRidge && basename(file)==='windbell.json') backupLocalSave(file);
  return result;
}

export function editCabin(state,patch) {
  requireValid(object(patch));
  const next={...state};
  let blueprint;
  switch (patch.op) {
    case 'updatePrefs':
    case 'saveLayout': {
      const prefs=patchPrefs(state.prefs,patch.prefs ?? patch);
      next.prefs=prefs;
      if (patch.op==='saveLayout') {
        next.layout=cleanLayout(patch.layout ?? patch,prefs);
        if ('plain' in patch) next.plain=cleanLayout(patch.plain,prefs);
        if ('rooms' in patch) {
          requireValid(object(patch.rooms),'房间列表无效');
          next.rooms={...state.rooms};
          for (const [key,layout] of Object.entries(patch.rooms)) {
            requireValid(roomKey(key),'房间位置无效');
            next.rooms[key]=cleanLayout(layout,prefs);
          }
          requireValid(Object.keys(next.rooms).length<=MAX_ROOMS,'独立房间数量超限');
        }
      } else if (state.layout) {
        requireValid(state.layout.blocks.length<=prefs.maxBlocks,'现有方块超过新上限');
        const inventory={...state.layout.inventory};
        for (const id of Object.keys(prefs.quotas)) {
          if (state.prefs.quotas[id]!==prefs.quotas[id]) inventory[id]=prefs.quotas[id];
        }
        next.layout={...state.layout,inventory};
      }
      requireValid(!next.plain || next.plain.blocks.length<=prefs.maxBlocks,'平原方块超过新上限');
      requireValid(Object.values(next.rooms || {}).every(room=>room.blocks.length<=prefs.maxBlocks),'新家方块超过上限');
      break;
    }
    case 'resetLayout':
      next.layout=cleanLayout({blocks:[]},state.prefs);
      break;
    case 'saveBlueprint': {
      const old=state.blueprints.find(b=>patch.id ? b.id===patch.id : b.name===patch.name?.trim?.().slice(0,24));
      requireValid(!patch.id || old,'未找到要覆盖的蓝图');
      requireValid(old || state.blueprints.length<8,'最多保存 8 套蓝图');
      blueprint=cleanBlueprint({...patch,id:old?.id ?? 'bp-'+randomUUID(),createdAt:old?.createdAt ?? Date.now()});
      next.blueprints=old ? state.blueprints.map(b=>b===old?blueprint:b) : [...state.blueprints,blueprint];
      break;
    }
    case 'deleteBlueprint':
      next.blueprints=state.blueprints.filter(b=>b.id!==patch.id);
      requireValid(next.blueprints.length!==state.blueprints.length,'未找到该蓝图');
      break;
    default: throw new TypeError('不支持的木屋操作');
  }
  const data=JSON.stringify(next);
  requireValid(Buffer.byteLength(data)<=CABIN_BYTES,'存档超过 384 KB');
  return {next,data,blueprint};
}
