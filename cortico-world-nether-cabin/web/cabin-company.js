import { bedSlotCol, isSolid } from './cabin-blocks.js';

// Empty saves keep their layout, including a deliberately empty room. Only a new home gets furniture.
export function furnishRoom(field) {
  const end = field.cols - 1;
  const add = (type, col, row = 0, state) => field.add({ type, col, row, state, layer: 'fg' });
  add('bed', 1, 0, { facing: 'left' });
  add('bookshelf', 0);
  add('lantern', 0, 1, { manual: true });
  add('workbench', end);
  if (end >= 7) {
    add('chest', end - 1);
    add('cakebox', end, 1);
  }
  if (end >= 11) {
    add('slime', end - 3);
    add('cushion', 4);
    add('noteblock', end - 2);
  }
  if (end >= 17) {
    add('crystal', end - 1, 1);
    add('fish', 3);
  }
}

// Keep the approach on real traversable cells. Never carve a route through someone's building.
export function togetherPlan(field, roles, point, canReach, bedTime = false, available) {
  const first = point(roles[0]).x;
  const second = point(roles[1] || roles[0]).x;
  const byX = first <= second ? roles : [...roles].reverse();
  const targets = [];
  if (bedTime) {
    for (const bed of field.blocks) {
      if (bed.type !== 'bed' || bed.layer !== 'fg' || bed.carriedBy) continue;
      for (const reverse of [false, true]) {
        const plan = roles.map((role, index) => {
          const slot = reverse ? 1 - index : index;
          return { role, col:bedSlotCol(bed, slot), row:bed.row, bed, slot };
        });
        if (plan.every(t => !available || available(t, roles))) targets.push(plan);
      }
    }
  } else {
    for (let col = 0; col + 1 < field.cols; col++) {
      if (field.colToX(col + 1) + field.cellSize / 2 > field.width - field.portalRightReserve) break;
      const clear = c => !isSolid(field.at(c, 0)) && !isSolid(field.at(c, 1));
      if (clear(col) && clear(col + 1)) targets.push(byX.map((role, i) => ({role, col:col+i, row:0})));
    }
  }
  const distance = plan => plan.reduce((sum, slot) =>
    sum + Math.abs(field.colToX(slot.col) - point(slot.role).x) + slot.row * field.cellSize, 0);
  targets.sort((a,b) => distance(a) - distance(b));
  return targets.find(plan => plan.every(t => canReach(t.role, t.col, t.row))) || null;
}

const stories = [
  ['窗外有颗星星掉进了雪里。', '我把它捧到灯下，它就化成了一滴水。', '原来是月亮寄来的一片雪花呀。'],
  ['有人在木门外轻轻敲了三下。', '我跑去开门，门口只站着一阵风。', '它把松针留在了门垫上，说是今晚的书签。'],
  ['床底下藏着一座很小的岛。', '退潮的时候，枕头就变成了船。', '把被子拉高一点，我们出发啦。'],
];

export function createCompany(ctx) {
  const { roles, point, hand, move, canReach, say, face, spark, sound, fly, later, notice } = ctx;
  let scene, destination, storyIndex = 0;
  function clear() {
    const old = scene;
    if (destination) ctx.aiming?.(false);
    scene = destination = null;
    if (!old) return;
    old.ball?.remove();
    for (const role of old.actors) {
      ctx.stop(role);
      ctx.clearBubble(role);
    }
  }
  function run(action, chosen, at) {
    const field = ctx.field();
    const actors = chosen && roles().includes(chosen) ? [chosen] : roles();
    if (!field || !actors.length) return;
    clear();
    const current = scene = { actors };
    const valid = () => scene === current && actors.every(r => roles().includes(r));
    const after = (ms, fn) => later(() => { if (valid()) fn(); }, ms);
    const finish = ms => after(ms, () => { scene = null; });
    const fail = reason => {
      if (!valid()) return;
      clear();
      notice(reason);
    };
    if (action === 'call' && !at) {
      destination = actors;
      ctx.aiming?.(true);
      notice(actors.length === 2 ? '点一处能站下两只的地面或平台，按 Esc 取消' : '点一下要去的地面或平台，按 Esc 取消');
      return;
    }
    if (action === 'call' || action === 'meet' || action === 'nap') {
      const plan = action === 'call' ? at :
        togetherPlan(field, actors, point, canReach, action === 'nap', ctx.availableBed);
      if (!plan) return fail(action === 'nap' ? '需要一张能走到的软床。可以从方块库里拿一张。' : '找不到两格相邻的空地，给我们留条路吧。');
      let remaining = plan.length;
      for (const target of plan) {
        if (!valid()) break;
        const { role, col, row, bed, slot } = target;
        ctx.wake(role);
        move(role, col, row, {
          run:true,
          onFail(reason) {
            if (!valid()) return;
            if (reason === 'cancelled') clear();
            else fail('这里走不过去，请留两格高的通道。');
          },
          onArrive() {
            if (!valid()) return;
            if (bed) {
              if (!field.blocks.includes(bed) || bed.col > col || bed.col + 1 < col || bed.row !== row) {
                return fail('小床挪了位置，再叫我们一次吧。');
              }
              if (!ctx.sleep(role, bed, slot)) return fail('这边的床位已经有人啦。');
            }
            if (--remaining) return;
            if (action === 'nap') {
              actors.forEach(ctx.clearBubble);
              say(actors[0], actors.length > 1 ? '被角分你一半，晚安。' : '帮我留一盏小灯吧。');
              scene = null;
            } else if (action === 'meet') {
              const [left, right] = plan.map(t => t.role);
              ctx.turn(left, 1);
              ctx.turn(right, -1);
              for (const r of actors) face(r, 'love');
              spark({x:(point(left).x+point(right).x)/2, y:point(left).y-72}, '♥', '#ffabb4');
              sound('love', hand(left));
              say(left, '靠近一点点。');
              after(1600, () => { ctx.clearBubble(left); say(right, '这么近，可以吗？'); });
              finish(4100);
            } else {
              for (const visitor of actors) face(visitor, 'happy');
              say(role, actors.length > 1 ? '我们都到啦！' : '到啦！');
              finish(1100);
            }
          },
        });
      }
      return;
    }

    for (const role of actors) ctx.wake(role);
    if (action === 'story') {
      const story = stories[storyIndex++ % stories.length];
      const source = field.blocks.find(b => b.type === 'bookshelf' && !b.carriedBy);
      if (source) fly('bookshelf', source, hand(actors[0]));
      story.forEach((line, i) => after(i * 2800, () => {
        const role = actors[i % actors.length];
        actors.forEach(ctx.clearBubble);
        face(role, i === 1 ? 'surprised' : 'happy');
        say(role, line, 2700);
      }));
      finish(story.length * 2800);
    } else if (action === 'jump') {
      actors.forEach((role, i) => after(i * 110, () => {
        const p = point(role);
        ctx.jump(role, p.x, p.y, 54, 490);
        face(role, 'happy');
        spark(hand(role), '✦');
      }));
      finish(1300);
    } else if (action === 'snack') {
      const cake = field.blocks.find(b => b.type === 'cakebox' && b.layer === 'fg');
      const source = cake || { x:field.width / 2, y:field.height / 2 };
      actors.forEach((role, i) => {
        after(i * 550, () => fly('cakebox', i ? hand(actors[0]) : source, hand(role)));
        after(430 + i * 550, () => {
          face(role, 'love');
          sound('happy', hand(role));
          spark(hand(role), '♥', '#ffb2c8', 3);
          if (i === 0) say(role, actors.length > 1 ? '草莓尖尖那半给你！' : '还给你留了一口。');
          else after(1100, () => { ctx.clearBubble(actors[0]); say(role, '那我把奶油分给你。'); });
        });
      });
      finish(4200);
    } else if (action === 'ball') {
      const ball = current.ball = ctx.ball();
      let count = 0, next = 0;
      const pass = () => {
        if (!valid()) return;
        const role = actors[next];
        const target = actors[(next+1) % actors.length];
        const from = hand(role), to = hand(target);
        const loft = Math.min(150, Math.min(from.y, to.y) - 28, 95 + Math.abs(to.x - from.x) * .15);
        const ms = Math.min(1200, 780 + Math.abs(to.x - from.x) * .55);
        const arc = Array.from({length:25}, (_,i) => {
          const t = i / 24;
          const x = from.x + (to.x-from.x)*t;
          const y = from.y + (to.y-from.y)*t - 4*t*(1-t)*loft;
          return { transform:'translate(' + (x-16) + 'px,' + (y-16) + 'px) rotate(' + t*360 + 'deg)' };
        });
        if (ctx.reduced()) ball.style.transform = arc[0].transform;
        else ball.animate(arc, { duration:ms, fill:'forwards' });
        ball.dataset.passes = String(count);
        face(role, 'happy');
        after(ms, () => {
          spark(hand(target), '✦', '#ffe485', 3);
          sound('blockPickup', to);
          next = (next+1) % actors.length;
          if (++count < 6) return pass();
          ball.remove();
          say(target, actors.length > 1 ? '六次！一回都没掉。' : '我接住六次啦！');
          finish(1600);
        });
      };
      if (actors.length > 1) {
        const dir = point(actors[0]).x <= point(actors[1]).x ? 1 : -1;
        ctx.turn(actors[0], dir);
        ctx.turn(actors[1], -dir);
      }
      pass();
    } else if (action === 'wake') {
      say(actors[0], '睡醒了，伸个懒腰。');
      finish(900);
    } else {
      for (const role of actors) {
        face(role, 'love');
        spark(hand(role), '♥', '#ffd2de', 3);
      }
      say(actors[0], '今天的摸摸也收到了。');
      finish(1700);
    }
  }

  function callTo(x, y) {
    if (!destination) return;
    const field = ctx.field();
    const col = field.xToCol(x);
    const rowAtPointer = Math.floor((field.height-field.floor-y)/field.cellSize);
    const top = Math.min(field.maxRows - 2, Math.max(0, rowAtPointer + 1));
    let row = top;
    while (row && !isSolid(field.at(col, row-1))) row--;
    const clear = c => field.inside(c,row) && field.inside(c,row+1) &&
      (row === 0 || isSolid(field.at(c,row-1))) && !isSolid(field.at(c,row)) && !isSolid(field.at(c,row+1));
    if (x >= field.width - field.portalRightReserve || !clear(col)) {
      notice('到不了那里，换个地方，或按 Esc 取消。');
      return;
    }
    const actors = [...destination].sort((a,b) => point(a).x - point(b).x);
    const pairs = actors.length === 1 ? [[col]] : [[col,col+1], [col-1,col]];
    for (const cells of pairs) {
      if (!cells.every(clear)) continue;
      const plan = cells.map((c,i) => ({ role:actors[i], col:c, row }));
      if (!plan.every(t => canReach(t.role,t.col,t.row))) continue;
      run('call', actors.length === 1 ? actors[0] : 'both', plan);
      return;
    }
    notice('走不到那里，换一处宽敞的地方吧。');
  }
  return { run, clear, callTo, get busy() { return !!scene; }, get calling() { return !!destination; } };
}
