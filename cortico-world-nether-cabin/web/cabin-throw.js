import { isSolid } from './cabin-blocks.js';

const radius = .30;
const epsilon = 1e-8;
const clamp = (x, low, high) => Math.max(low, Math.min(x, high));

// At an exact corner count only motion into the face. A block sliding along
// a wall must not land on the top of every tile in the wall.
function crosses(value, speed, low, high) {
  return (value > low + epsilon || (Math.abs(value-low) < epsilon && speed > 0)) &&
    (value < high - epsilon || (Math.abs(value-high) < epsilon && speed < 0));
}

// Work in cells, with a positive upward velocity. Intersect the parabola with
// the expanded faces before sampling it, so a slow frame cannot skip a wall.
export function traceThrow(field, from, target, {ignoreId, catchAtEnd=false}={}) {
  const size = field.cellSize, base = field.tierTopY(-1), left = field.originX;
  const right = Math.min(field.cols, (field.width-field.portalRightReserve-left)/size) - radius;
  const top = field.maxRows - radius;
  let x = clamp((from.x-left)/size, radius, right);
  let y = clamp((base-from.y)/size, radius, top);
  const dx = (target.x-left)/size - x;
  const duration = clamp(.48 + (Math.abs(dx)-2)*.059, .48, .89);
  const lift = clamp(1.5 + Math.abs(dx)*.15, 1.8, 2.8);
  const gravity = 8*lift/(duration*duration);
  let vx = dx/duration, vy = ((base-target.y)/size - y + 4*lift)/duration;
  let elapsed = 0, bounces = 0;
  const height = t => y + (vy - gravity*t/2)*t;
  const sample = t => ({x:left+(x+vx*t)*size, y:base-height(t)*size, ms:(elapsed+t)*1000});
  const result = {points:[sample(0)], hits:[], caught:false, landing:null};
  const boxes = [];
  for (const b of field.blocks) {
    if (b.id===ignoreId || b.carriedBy || !isSolid(b)) continue;
    const l=b.col-radius, r=b.col+b.w+radius, bottom=b.row-radius, high=b.row+b.h+radius;
    if (crosses(x,0,l,r) && crosses(y,0,bottom,high)) return result;
    boxes.push({l,r,bottom,high,block:b});
  }

  function firstHit() {
    let hit;
    const check = (t,kind,block=null) => {
      if (t >= -epsilon && (!hit || t < hit.t-epsilon)) hit={t:Math.max(0,t),kind,block};
    };
    // The two roots cross the underside on ascent and the top on descent.
    const crossing = (h,sign) => (vy + sign*Math.sqrt(vy*vy + 2*gravity*(y-h))) / gravity;
    check(crossing(radius,1),'floor');
    if (vy>0) check(crossing(top,-1),'ceiling');
    if (vx) check(((vx>0 ? right : radius)-x)/vx,'wall');
    for (const {l,r,bottom,high,block} of boxes) {
      const down = crossing(high,1);
      if (crosses(x+vx*down,vx,l,r)) check(down,'floor',block);
      if (vy>0) {
        const up = crossing(bottom,-1);
        if (crosses(x+vx*up,vx,l,r)) check(up,'ceiling',block);
      }
      if (vx) {
        const side = ((vx>0 ? l : r)-x)/vx;
        if (crosses(height(side),vy-gravity*side,bottom,high)) check(side,'wall',block);
      }
    }
    return hit;
  }

  // At most one horizontal stop, three overhead contacts and three landings.
  for (let leg=0; leg<7; leg++) {
    const hit = firstHit();
    const caught = catchAtEnd && !leg && duration < hit.t-epsilon;
    const t = caught ? duration : hit.t;
    const frames = Math.ceil(t*90);
    for (let i=1; i<frames; i++) result.points.push(sample(t*i/frames));
    const end = sample(t);
    if (frames) result.points.push(end);
    if (caught) {
      result.caught = true;
      break;
    }
    const {block} = hit;
    let kind = hit.kind;
    if (kind==='floor' && block?.type==='slime' && bounces<2) kind='slime';
    result.hits.push({kind,block,...end});
    x += vx*t;
    y = height(t);
    vy -= gravity*t;
    elapsed += t;
    if (kind==='wall') vx=0;
    else if (kind==='ceiling') vy=0;
    else if (kind==='slime') {
      bounces++;
      vx *= .62;
      vy *= -.62;
    } else {
      const col = block ? clamp(Math.floor(x),block.col,block.col+block.w-1) : Math.floor(x);
      const row = block ? block.row + block.h : 0;
      const occupied = field.at(col,row);
      if (field.inside(col,row) && (!occupied || occupied.id===ignoreId)) result.landing={col,row};
      break;
    }
  }
  return result;
}
