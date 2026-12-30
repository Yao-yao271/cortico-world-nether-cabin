// Pure ES module for cabin pixel building-block definitions and field physics.

const r = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

export const BLOCK_TYPES = [
  {
    id: 'oak',
    label: '橡木块',
    color: '#c48f5a',
    accent: '#8c5c32',
    art: [
      r(0, 0, 16, 16, '#8c5c32'),
      r(1, 1, 14, 14, '#c48f5a'),
      r(1, 1, 14, 1, '#dfb07c'),
      r(1, 4, 14, 1, '#9c693b'),
      r(1, 8, 14, 1, '#8c5c32'),
      r(1, 12, 14, 1, '#9c693b'),
      r(5, 1, 1, 3, '#9c693b'),
      r(10, 5, 1, 3, '#8c5c32'),
      r(4, 9, 1, 3, '#9c693b'),
      r(11, 13, 1, 2, '#8c5c32'),
      r(2, 6, 3, 1, '#dfb07c'),
      r(7, 10, 3, 1, '#dfb07c'),
    ].join(''),
  },
  {
    id: 'grass',
    label: '草方块',
    color: '#6ec45e',
    accent: '#8b5e3c',
    soft: true,
    art: [
      r(0, 0, 16, 16, '#6e472b'),
      r(1, 4, 14, 11, '#8b5e3c'),
      r(0, 0, 16, 4, '#56a847'),
      r(1, 1, 14, 3, '#6ec45e'),
      r(1, 1, 14, 1, '#98e67e'),
      r(2, 4, 2, 2, '#6ec45e'),
      r(6, 4, 3, 2, '#56a847'),
      r(11, 4, 2, 2, '#6ec45e'),
      r(14, 4, 1, 2, '#56a847'),
      r(3, 8, 2, 1, '#6e472b'),
      r(10, 9, 2, 2, '#a3724e'),
      r(6, 12, 2, 1, '#6e472b'),
      r(12, 13, 2, 1, '#6e472b'),
    ].join(''),
  },
  {
    id: 'lantern',
    label: '红石灯',
    color: '#ffcf6e',
    accent: '#d97706',
    glow: true,
    art: [
      r(0, 0, 16, 16, '#92400e'),
      r(1, 1, 14, 14, '#d97706'),
      r(2, 2, 12, 12, '#f59e0b'),
      r(3, 3, 10, 10, '#ffcf6e'),
      r(5, 5, 6, 6, '#fef3c7'),
      r(6, 6, 4, 4, '#ffffff'),
      r(2, 2, 2, 2, '#92400e'),
      r(12, 2, 2, 2, '#92400e'),
      r(2, 12, 2, 2, '#92400e'),
      r(12, 12, 2, 2, '#92400e'),
      r(7, 2, 2, 1, '#fef3c7'),
      r(7, 13, 2, 1, '#fef3c7'),
      r(2, 7, 1, 2, '#fef3c7'),
      r(13, 7, 1, 2, '#fef3c7'),
    ].join(''),
  },
  {
    id: 'fish',
    label: '小鱼桶',
    color: '#67c3f3',
    accent: '#2b7cb3',
    art: [
      r(0, 0, 16, 16, '#2b7cb3'),
      r(1, 1, 14, 14, '#4aa3db'),
      r(2, 2, 12, 12, '#67c3f3'),
      r(2, 2, 12, 2, '#bae6fd'),
      r(1, 4, 14, 1, '#1e5a85'),
      r(1, 13, 14, 1, '#1e5a85'),
      r(5, 7, 5, 4, '#ff8a4c'),
      r(4, 8, 1, 2, '#ff8a4c'),
      r(10, 8, 2, 2, '#ffb478'),
      r(11, 7, 1, 1, '#ffb478'),
      r(11, 10, 1, 1, '#ffb478'),
      r(6, 8, 1, 1, '#1e293b'),
      r(7, 6, 2, 1, '#ffb478'),
      r(4, 5, 1, 1, '#e0f2fe'),
      r(3, 11, 2, 1, '#e0f2fe'),
    ].join(''),
  },
  {
    id: 'workbench',
    label: '工作台',
    color: '#b57b4a',
    accent: '#6d4423',
    art: [
      r(0, 0, 16, 16, '#6d4423'),
      r(1, 1, 14, 4, '#d99f68'),
      r(2, 2, 3, 2, '#8c5c32'),
      r(6, 2, 4, 2, '#8c5c32'),
      r(11, 2, 3, 2, '#8c5c32'),
      r(1, 5, 14, 1, '#523117'),
      r(1, 6, 14, 9, '#b57b4a'),
      r(3, 7, 3, 5, '#cbd5e1'),
      r(4, 7, 1, 4, '#f8fafc'),
      r(9, 7, 4, 2, '#64748b'),
      r(10, 9, 2, 4, '#6d4423'),
      r(4, 13, 8, 2, '#8c5c32'),
    ].join(''),
  },
  {
    id: 'chest',
    label: '星空宝箱',
    color: '#9c72e8',
    accent: '#583896',
    art: [
      r(0, 0, 16, 16, '#3b216b'),
      r(1, 1, 14, 14, '#583896'),
      r(2, 2, 12, 5, '#7c52c9'),
      r(2, 8, 12, 6, '#9c72e8'),
      r(1, 7, 14, 1, '#29154d'),
      r(6, 6, 4, 4, '#fbbf24'),
      r(7, 7, 2, 2, '#fef08a'),
      r(3, 3, 1, 1, '#fef08a'),
      r(11, 4, 1, 1, '#e9d5ff'),
      r(4, 11, 1, 1, '#fef08a'),
      r(11, 10, 2, 2, '#c4b5fd'),
    ].join(''),
  },
  {
    id: 'cushion',
    label: '云朵软垫',
    color: '#f3f6ff',
    accent: '#c5d2f2',
    soft: true,
    art: [
      r(0, 0, 16, 16, '#9fb3e6'),
      r(1, 1, 14, 14, '#c5d2f2'),
      r(2, 2, 12, 11, '#f3f6ff'),
      r(3, 2, 10, 2, '#ffffff'),
      r(2, 12, 12, 2, '#dbe4fa'),
      r(4, 5, 2, 2, '#dbe4fa'),
      r(10, 5, 2, 2, '#dbe4fa'),
      r(7, 8, 2, 2, '#dbe4fa'),
      r(5, 10, 1, 1, '#9fb3e6'),
      r(10, 10, 1, 1, '#9fb3e6'),
    ].join(''),
  },
  {
    id: 'cakebox',
    label: '草莓甜点箱',
    color: '#ff9ab5',
    accent: '#d95778',
    soft: true,
    art: [
      r(0, 0, 16, 16, '#b83b5e'),
      r(1, 5, 14, 10, '#ff9ab5'),
      r(1, 10, 14, 2, '#d95778'),
      r(1, 1, 14, 4, '#fff7ed'),
      r(2, 5, 3, 2, '#fff7ed'),
      r(7, 5, 3, 3, '#fff7ed'),
      r(12, 5, 2, 2, '#fff7ed'),
      r(4, 1, 2, 2, '#ef4444'),
      r(10, 1, 2, 2, '#ef4444'),
      r(7, 0, 2, 2, '#ef4444'),
      r(7, 2, 2, 1, '#4ade80'),
      r(3, 13, 2, 1, '#ffd6e2'),
      r(11, 13, 2, 1, '#ffd6e2'),
    ].join(''),
  },
  {
    id: 'bookshelf',
    label: '书架块',
    color: '#a86e42',
    accent: '#6e4222',
    art: [
      r(0, 0, 16, 16, '#6e4222'),
      r(1, 1, 14, 14, '#a86e42'),
      r(2, 2, 12, 5, '#3d2412'),
      r(2, 9, 12, 5, '#3d2412'),
      r(2, 2, 2, 5, '#e05a47'),
      r(4, 3, 2, 4, '#4e9af1'),
      r(6, 2, 2, 5, '#f2c94c'),
      r(9, 3, 2, 4, '#6fcf97'),
      r(11, 2, 3, 5, '#f8fafc'),
      r(2, 9, 3, 5, '#a78bfa'),
      r(5, 10, 2, 4, '#fb923c'),
      r(8, 9, 2, 5, '#60a5fa'),
      r(10, 10, 2, 4, '#f472b6'),
      r(12, 9, 2, 5, '#facc15'),
    ].join(''),
  },
  {
    id: 'crystal',
    label: '紫水晶块',
    color: '#c084fc',
    accent: '#7e22ce',
    chime: true,
    art: [
      r(0, 0, 16, 16, '#581c87'),
      r(1, 1, 14, 14, '#7e22ce'),
      r(2, 2, 12, 12, '#a855f7'),
      r(6, 1, 4, 12, '#c084fc'),
      r(7, 2, 2, 9, '#e9d5ff'),
      r(2, 5, 3, 8, '#c084fc'),
      r(3, 6, 1, 5, '#f3e8ff'),
      r(11, 4, 3, 9, '#c084fc'),
      r(12, 5, 1, 6, '#f3e8ff'),
      r(4, 12, 8, 2, '#9333ea'),
      r(4, 3, 1, 1, '#ffffff'),
      r(11, 2, 1, 1, '#ffffff'),
    ].join(''),
  },
  tile('log', '原木柱', '#885532', '#47301f', [
    [2,0,2,13,'#b67f47'],[6,3,1,13],[9,0,2,11,'#c28a52'],[13,5,1,10],[3,4,1,4],[10,13,2,3],
  ]),
  tile('cobble', '圆石', '#8e8994', '#454655', [
    [1,1,6,4],[8,1,7,4],[1,6,3,4],[5,6,6,4],[12,6,3,4],[1,11,8,4],[10,11,5,4],
    [1,1,5,1,'#c5c1c3'],[5,6,5,1,'#c5c1c3'],[10,11,4,1,'#c5c1c3'],
  ], true),
  tile('glass', '透明玻璃', '#9cdbed', '#e2f9ff', [
    [1,1,14,14,'#5baac33d'],[2,5,2,2],[4,3,2,2],[6,2,1,1],[9,12,2,1],[11,10,2,2],[13,8,1,2],
  ], 'transparent'),
  {
    id: 'door',
    label: '橡木门',
    color: '#b9793d',
    accent: '#562f20',
    w: 1,
    h: 2,
    multiTile: true,
    art: [
      // Outer dark oak frame (16x32)
      r(0, 0, 16, 32, '#562f20'),
      // Inner oak door slab
      r(1, 1, 14, 30, '#b9793d'),
      r(2, 1, 12, 1, '#dfb07c'),
      r(2, 1, 1, 29, '#d89b56'),
      // Vertical plank seams
      r(5, 1, 1, 30, '#8c5c32'),
      r(10, 1, 1, 30, '#8c5c32'),
      // Upper 4-pane MC gridded window (y: 3..14)
      r(2, 3, 12, 12, '#6d3c23'),
      r(3, 4, 10, 10, '#8ec5d6'),
      r(3, 4, 4, 4, '#bce7f2'),
      r(8, 4, 5, 4, '#a2d6e6'),
      r(3, 9, 4, 5, '#6ba6ba'),
      r(8, 9, 5, 5, '#7db8cb'),
      r(4, 5, 1, 1, '#fef3c7'),
      r(9, 5, 1, 1, '#fef3c7'),
      // Window mullions
      r(7, 3, 2, 12, '#6d3c23'),
      r(2, 8, 12, 2, '#6d3c23'),
      // Middle rail
      r(1, 15, 14, 2, '#7b4926'),
      // Lower solid recessed panel (y: 18..29)
      r(3, 18, 10, 11, '#8c5c32'),
      r(4, 19, 8, 9, '#a86e3b'),
      r(5, 19, 1, 9, '#8c5c32'),
      r(10, 19, 1, 9, '#8c5c32'),
      r(4, 19, 8, 1, '#d89b56'),
      // Brass doorknob at waist height
      r(11, 16, 3, 3, '#a16207'),
      r(12, 16, 2, 2, '#ffdf75'),
      r(12, 16, 1, 1, '#fef9c3'),
      // Two metal hinges on left
      r(1, 6, 2, 3, '#475569'),
      r(1, 6, 1, 2, '#94a3b8'),
      r(1, 22, 2, 3, '#475569'),
      r(1, 22, 1, 2, '#94a3b8'),
    ].join(''),
    openArt: [
      // Open doorway cavity with warm shadow tint
      r(2, 2, 12, 30, '#2a180d38'),
      // Preserved outer doorframe (top, left, right)
      r(0, 0, 16, 2, '#562f20'),
      r(0, 0, 2, 32, '#562f20'),
      r(14, 0, 2, 32, '#562f20'),
      r(2, 1, 12, 1, '#8c5c32'),
      // Slim folded wooden door leaf along left jamb
      r(2, 2, 4, 30, '#7b4926'),
      r(2, 2, 3, 29, '#b9793d'),
      r(3, 2, 1, 29, '#d89b56'),
      r(3, 4, 1, 4, '#8ec5d6'),
      r(3, 10, 1, 4, '#6ba6ba'),
      r(4, 17, 1, 2, '#ffdf75'),
      r(1, 6, 2, 3, '#94a3b8'),
      r(1, 22, 2, 3, '#94a3b8'),
    ].join(''),
  },
  {
    id: 'bed',
    label: '温暖小床',
    color: '#c54756',
    accent: '#642333',
    w: 2,
    h: 1,
    multiTile: true,
    art: [
      // Wooden headboard (left, facing='left' default) & footboard (right)
      r(0, 3, 3, 13, '#6d4423'),
      r(1, 4, 1, 10, '#9c693b'),
      r(0, 3, 3, 1, '#c48f5a'),
      r(29, 6, 3, 10, '#6d4423'),
      r(30, 7, 1, 7, '#9c693b'),
      r(29, 6, 3, 1, '#c48f5a'),
      // Bed frame rail & legs
      r(2, 11, 28, 3, '#8c5c32'),
      r(2, 11, 28, 1, '#b57b4a'),
      r(1, 14, 3, 2, '#523117'),
      r(28, 14, 3, 2, '#523117'),
      // Mattress base edge
      r(3, 9, 26, 2, '#efe5d1'),
      // Fluffy cream pixel pillow on head side
      r(3, 5, 8, 5, '#e7d3b5'),
      r(4, 5, 6, 4, '#fff7e6'),
      r(4, 5, 5, 1, '#ffffff'),
      r(5, 7, 4, 1, '#f3e7d3'),
      // Folded cream quilt cuff
      r(10, 6, 3, 5, '#e7d3b5'),
      r(11, 6, 2, 4, '#fff7e6'),
      // Warm berry-red plaid quilt
      r(13, 6, 16, 6, '#a83444'),
      r(13, 6, 16, 5, '#c54756'),
      r(13, 6, 16, 1, '#e8737f'),
      r(16, 7, 3, 4, '#e15c5d'),
      r(22, 7, 3, 4, '#e15c5d'),
      r(13, 9, 16, 1, '#a83444'),
      r(19, 6, 1, 6, '#a83444'),
      r(25, 6, 1, 6, '#a83444'),
      r(13, 11, 16, 1, '#7f2431'),
    ].join(''),
  },
  tile('sand', '沙子', '#ebd09b', '#b89460', [
    [1,1,14,2,'#ffefbe'],[3,4,2,1],[10,3,1,1],[7,6,3,1,'#ffefbe'],[12,8,2,1],
    [2,10,1,1],[6,12,2,1],[11,13,2,1,'#ffefbe'],[4,7,1,1,'#ffefbe'],
  ]),
  tile('slime', '黏液块', '#78d970', '#308657', [
    [2,2,12,12,'#a7ef81'],[3,3,10,10,'#66ce6b'],[2,2,5,1,'#ddffc3'],
    [4,5,2,3],[10,5,2,3],[7,9,2,2],[12,12,2,2,'#ddffc3'],
  ]),
  tile('noteblock', '音符盒', '#9e5842', '#462522', [
    [2,2,12,12],[3,3,10,10,'#693b36'],[7,4,5,2,'#ffd888'],[7,5,2,6,'#ffd888'],
    [4,9,4,3,'#ffe89d'],[2,14,12,1,'#df9964'],
  ]),
  tile('lever', '红石拉杆', '#bfc6d3', '#424151', [
    [2,10,12,5],[3,11,10,2,'#9694a1'],[6,7,4,4],[5,5,3,4,'#c38241'],[4,3,3,3,'#e1b077'],
    [3,1,4,3,'#ed4b46'],[4,1,2,1,'#ffac80'],
  ], null),
  tile('piston', '活塞', '#8e8c95', '#484854', [
    [1,2,6,12],[2,3,2,10,'#afabb3'],[6,6,6,4,'#d99854'],[11,0,5,16],[12,1,3,14,'#d89c54'],
    [11,3,5,2,'#efe7ce'],[11,11,5,2,'#efe7ce'],[8,4,2,2,'#e05248'],
  ]),
  tile('tnt', '趣味 TNT', '#e34539', '#8e2925', [
    [3,1,1,14],[8,1,1,14],[12,1,1,14],[0,5,16,6,'#fff2d7'],
    [1,6,4,1],[2,7,1,3],[6,6,1,4],[7,7,1,1],[8,8,1,1],[9,6,1,4],[11,6,4,1],[12,7,1,3],
  ]),
].map(def => ({
  solid: !['lever', 'bed', 'cushion'].includes(def.id),
  gravity: def.id === 'sand',
  bg: ['oak', 'log', 'cobble', 'grass', 'glass', 'bookshelf'].includes(def.id),
  w: 1,
  h: 1,
  multiTile: false,
  ...def,
}));

function tile(id, label, color, accent, details, base = false) {
  const frame = base === null ? '' : base === 'transparent'
    ? [r(0,0,16,1,color), r(0,15,16,1,color), r(0,1,1,14,color), r(15,1,1,14,color)].join('')
    : r(0,0,16,16,accent) + (base ? '' : r(1,1,14,14,color));
  return { id, label, color, accent, art: frame + details.map(([x,y,w,h,c]) =>
    r(x,y,w,h,c ?? (base === true ? color : accent))).join('') };
}

export const BLOCK_TYPE_MAP = Object.fromEntries(BLOCK_TYPES.map(b => [b.id, b]));
export function blockDims(type) {
  const def = BLOCK_TYPE_MAP[type];
  return { w: def?.w || 1, h: def?.h || 1 };
}
export function blockCells(type, col, row) {
  const { w, h } = blockDims(type);
  const cells = [];
  for (let dr = 0; dr < h; dr++) {
    for (let dc = 0; dc < w; dc++) {
      cells.push({ col: col + dc, row: row + dr });
    }
  }
  return cells;
}
export function footprintCells(b) {
  return blockCells(b.type, b.col, b.row);
}
export function blockSvg(type, state) {
  const def = BLOCK_TYPE_MAP[type];
  const { w, h } = blockDims(type);
  const art = type === 'door' && state?.open && def?.openArt ? def.openArt : (def?.art || '');
  return `<svg class="block-svg" viewBox="0 0 ${w * 16} ${h * 16}" shape-rendering="crispEdges" aria-hidden="true">${art}</svg>`;
}
export function bedSlotCol(bed, slot = 0) {
  return bed.col + (bed.state?.facing === 'right' ? 1 - slot : slot);
}
export function bedBlanketSvg(shared = false) {
  const fold = shared
    ? 'M6 18 Q15 18 20 14 Q25 9 29 10 Q32 11 35 10 Q40 9 44 14 Q49 18 58 18'
    : 'M11 19 Q21 19 27 14 Q33 8 41 9 Q46 10 51 10 Q57 10 58 14';
  const hem = shared
    ? 'Q62 26 55 26 Q47 28 39 26 Q32 28 25 26 Q17 28 9 26 Q2 26 6 18Z'
    : 'Q62 26 55 26 Q47 28 39 26 Q32 28 25 26 Q8 29 11 19Z';
  return `<svg class="block-svg" viewBox="0 0 32 16" aria-hidden="true">
    <g transform="scale(.5)" stroke-linecap="round" stroke-linejoin="round">
      <path d="${fold} ${hem}" fill="#812f46" stroke="#682c40" stroke-width="1.2"/>
      <path d="${fold} ${hem}" transform="translate(0 -1.5)" fill="#d95163"/>
      <path d="${fold}" fill="none" stroke="#f78183" stroke-width="6" transform="translate(0 2)"/>
      <path d="M15 24 Q20 23 22 18 L21 25 M26 25 L28 21 L28 25 M37 25 L37 20 L40 25 M48 25 L46 18 Q49 23 54 24"
        fill="#b03953"/>
      <path d="M14 22 Q19 24 25 22 Q32 24 39 22 Q48 24 56 22"
        fill="none" stroke="#ffb09a" stroke-width=".75" stroke-dasharray="1.3 1.8"/>
      <path d="${fold}" fill="none" stroke="#ae4353" stroke-width="4" transform="translate(0 1)"/>
      <path d="${fold}" fill="none" stroke="#ffe0b4" stroke-width="3.6"/>
      <path d="${fold}" fill="none" stroke="#fff8e3" stroke-width="2" transform="translate(0 -.8)"/>
      <g transform="translate(${shared ? 32 : 37} 18)" shape-rendering="crispEdges">
        <path fill="#fff4ce" d="M-4 -2H-3V-3H-1V-2H1V-3H3V-2H4V0H3V1H2V2H1V3H-1V2H-2V1H-3V0H-4Z"/>
        <path fill="#ffd886" d="M-11 -1h1v1h1v1h-1v1h-1v-1h-1v-1h1Z M10 -1h1v1h1v1h-1v1h-1v-1h-1v-1h1Z"/>
      </g>
    </g>
  </svg>`;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const integer = (v, a, b, d = a) => Number.isFinite(v) ? clamp(Math.trunc(v), a, b) : d;
const key = (col, row, layer = 'fg') => `${col},${row},${layer}`;
const directions = { right: [1,0], left: [-1,0], up: [0,1] };
const conductive = new Set(['crystal','door','lantern','noteblock','piston','tnt']);
const amenities = new Set(['lantern','bed','cushion','bookshelf','workbench','chest']);
const FAVORITE_TYPES = new Set(['fish', 'lantern', 'crystal', 'cakebox']);
const SOFT_TYPES = new Set(['cushion', 'grass', 'oak', 'cakebox']);
export const RECIPES = [
  ['oak','crystal','noteblock'], ['oak','cushion','bed'], ['oak','lantern','lever'],
  ['slime','cobble','piston'], ['fish','cakebox','cakebox',2],
  ['sand','lantern','glass'], ['sand','crystal','tnt'],
];
const recipe = (a,b) => RECIPES.find(([x,y]) => (a === x && b === y) || (a === y && b === x));
export const matchRecipe = (a,b) => recipe(a,b)?.[2] ?? null;
export const isSolid = b => !!b && b.layer === 'fg' && BLOCK_TYPE_MAP[b.type].solid &&
  !(b.type === 'door' && b.state.open);
export const quotaMap = (values, fallback = 0) => Object.fromEntries(BLOCK_TYPES.map(({ id }) =>
  [id, integer(values?.[id], 0, 99, fallback)]));
export function blockState(type, input) {
  const s = input ?? {};
  switch (type) {
    case 'door': return { open: s.open === true };
    case 'lantern': return { manual: s.manual === true, lit: s.manual === true };
    case 'lever': return { on: s.on === true };
    case 'piston': return { dir: Object.hasOwn(directions, s.dir) ? s.dir : 'right' };
    case 'noteblock': return { semitone: integer(s.semitone, 0, 24) };
    case 'bed': return { facing: s.facing === 'right' ? 'right' : 'left' };
    default: return {};
  }
}

export function legacyLayout(mode, cols) {
  const center = Math.floor(cols / 2);
  const c = Math.max(1, center - 2);
  const [a,b,d,e,f,g] = cols >= 8 ? [-4,-3,-2,1,2,3].map(n => n + center) : [0,1,2,3,4,5];
  const cells = mode === 'stairs'
    ? [[c,0],[c+1,0],[c+1,1],[c+2,0],[c+2,1],[c+2,2],[c+3,0],[c+3,1],[c-1,0],[c+4,0]]
    : [[a,0],[d,0],[e,1],[g,0],[e,0],[f,0],[b,0],[b,1],[a,1],[f,1]];
  return cells.map(([col,row],i) => ({
    type: BLOCK_TYPES[i].id, layer: 'fg',
    col: mode === 'scatter' ? (cols >= 10 ? Math.round(i*(cols-1)/9) : i%cols) : col,
    row: mode === 'scatter' ? Math.floor(i/cols) : row,
  }));
}

export const ROOM_SCALES = [60, 75, 100];
export const baseCellSize = (width, reserve) => clamp(Math.floor((width-reserve-48)/14),40,48);

export class CabinBlockField {
  constructor({ width=1280, height=720, floor=44, cellSize, portalRightReserve=168,
    maxBlocks=240, supplyMode='creative', quotas, inventory } = {}) {
    Object.assign(this, { width, height, floor, portalRightReserve, fixedSize: cellSize });
    this.maxBlocks = integer(maxBlocks,60,600,240);
    this.supplyMode = supplyMode === 'quota' ? 'quota' : 'creative';
    this.quotas = quotaMap(quotas, quotas ? 0 : 12);
    this.inventory = inventory ? quotaMap(inventory) : {...this.quotas};
    this.blocks = [];
    this.grid = new Map();
    this.drops = new Map();
    this.past = [];
    this.future = [];
    this.serial = 0;
    this.resize();
  }

  resize({ width=this.width, height=this.height, floor=this.floor } = {}) {
    Object.assign(this, {width,height,floor});
    this.cellSize = this.fixedSize || baseCellSize(width, this.portalRightReserve);
    const available = Math.max(6, Math.floor((width-this.portalRightReserve-32)/this.cellSize));
    this.maxRows = this.maxTiers = clamp(Math.floor((height-floor-96)/this.cellSize),6,11);
    // A fitted room already adapts its tile size. Moving columns would corrupt saved
    // coordinates and undo snapshots when a window temporarily becomes too narrow.
    const left = Math.min(...this.blocks.map(b => b.col), Infinity);
    const right = Math.max(...this.blocks.map(b => b.col + blockDims(b.type).w - 1), -1);
    const shift = this.fixedSize ? 0 : Math.max(0, Math.min(left, right + 1 - available));
    this.cols = Math.max(available, right + 1 - shift);
    this.originX = Math.max(8, Math.round((width-this.portalRightReserve-available*this.cellSize)/2));
    this.grid.clear();
    for (const b of this.blocks) {
      b.col -= shift;
      this.index(b);
    }
    if (shift) {
      for (const stack of [this.past,this.future]) for (const snapshot of stack) {
        const dx = Math.min(shift,...snapshot.blocks.map(b => b.col));
        for (const b of snapshot.blocks) b.col -= dx;
      }
    }
  }

  colToX(col) { return this.originX + (col + .5)*this.cellSize; }
  xToCol(x) { return clamp(Math.floor((x-this.originX)/this.cellSize),0,this.cols-1); }
  tierToBottom(row) { return this.floor + row*this.cellSize; }
  tierTopY(row) { return this.height - this.tierToBottom(row+1); }
  cellAt(x,y) {
    const col = Math.floor((x-this.originX)/this.cellSize);
    const row = Math.floor((this.height-this.floor-y)/this.cellSize);
    return this.inside(col,row) && x < this.width-this.portalRightReserve ? {col,row} : null;
  }
  inside(col,row) {
    return Number.isSafeInteger(col) && col >= 0 && col < this.cols &&
      Number.isSafeInteger(row) && row >= 0 && row < this.maxRows;
  }
  blockCenter(type, col, row) {
    const { w, h } = blockDims(type);
    return {
      x: this.originX + (col + w / 2) * this.cellSize,
      y: this.tierTopY(row + h - 1) + (h * this.cellSize) / 2,
      width: w * this.cellSize,
      height: h * this.cellSize,
    };
  }
  unindex(b) {
    for (const c of footprintCells(b)) {
      const k = key(c.col, c.row, b.layer);
      if (this.grid.get(k) === b) this.grid.delete(k);
    }
  }
  index(b) {
    const { w, h } = blockDims(b.type);
    const center = this.blockCenter(b.type, b.col, b.row);
    b.x = center.x;
    b.y = center.y;
    b.w = w;
    b.h = h;
    b.tier = b.row;
    if (!b.carriedBy) {
      for (const c of footprintCells(b)) {
        this.grid.set(key(c.col, c.row, b.layer), b);
      }
    }
    return b;
  }
  at(col,row,layer='fg') { return this.grid.get(key(col,row,layer)); }
  hitTest(x,y,layer='fg') {
    const p = this.cellAt(x,y);
    return p && this.at(p.col,p.row,layer);
  }
  stackAt(col) {
    return this.blocks.filter(b => !b.carriedBy && b.layer === 'fg' &&
      footprintCells(b).some(c => c.col === col)).sort((a,b) => a.row-b.row);
  }
  topBlock(col) { return this.stackAt(col).at(-1); }
  isExposed(b) {
    return !!b && b.layer === 'fg' && !b.carriedBy &&
      footprintCells(b).every(c => {
        const above = this.at(c.col, c.row + 1);
        return !above || above === b;
      });
  }
  surface(col, maxRow=this.maxRows-1) {
    for (let row = Math.min(maxRow, this.maxRows-1); row >= 0; row--) {
      const b = this.at(col,row);
      if (isSolid(b)) return b;
    }
    return null;
  }

  snapshot() {
    // A pending drop represents exactly one future credit, even across undo and save.
    const inventory = {...this.inventory};
    for (const drop of this.drops.values()) if (drop.credit) inventory[drop.type] = Math.min(99,inventory[drop.type]+1);
    const blocks = [];
    for (const b of this.blocks) {
      if (b.temporary) {
        if (b.paid) inventory[b.type] = Math.min(99,inventory[b.type]+1);
      } else blocks.push({...b,state:{...b.state}});
    }
    return {blocks, inventory, maxBlocks:this.maxBlocks, supplyMode:this.supplyMode, quotas:{...this.quotas}};
  }
  exportState() {
    const {blocks,inventory,...prefs} = this.snapshot();
    return {prefs, layout:{cols:this.cols, inventory, blocks:blocks.map(({col,row,layer,type,state}) =>
      ({col,row,layer,type,state:blockState(type,state)}))}};
  }
  remember() {
    this.past.push(this.snapshot());
    if (this.past.length > 64) this.past.shift();
    this.future.length = 0;
  }
  restore(from,to) {
    if (!from.length) return false;
    to.push(this.snapshot());
    Object.assign(this,from.pop());
    this.drops.clear();
    this.resize();
    return true;
  }
  undo() { return this.restore(this.past,this.future); }
  redo() { return this.restore(this.future,this.past); }
  configure({maxBlocks=this.maxBlocks, supplyMode=this.supplyMode, quotas, refill=false}={}) {
    const limit = integer(maxBlocks,60,600,240);
    if (limit < this.blocks.length) return {error:'limit'};
    this.remember();
    this.maxBlocks = limit;
    this.supplyMode = supplyMode === 'quota' ? 'quota' : 'creative';
    if (quotas) {
      const next = quotaMap(quotas);
      for (const id of Object.keys(next)) if (next[id] !== this.quotas[id]) this.inventory[id] = next[id];
      this.quotas = next;
    }
    if (refill) this.inventory = {...this.quotas};
    return {ok:true};
  }

  add({type,col,row,layer='fg',state,by='init',temporary=false}) {
    const b = this.index({id:`blk-${++this.serial}`,type,col,row,layer,state:blockState(type,state),
      label:BLOCK_TYPE_MAP[type].label, placedBy:by, carriedBy:null, temporary, paid:this.supplyMode === 'quota'});
    this.blocks.push(b);
    return b;
  }
  erase(b) {
    this.unindex(b);
    const idx = this.blocks.indexOf(b);
    if (idx >= 0) this.blocks.splice(idx,1);
  }
  spawnPreset(mode='cozy') {
    this.blocks.length = 0;
    this.grid.clear();
    this.drops.clear();
    if (mode !== 'empty') for (const item of legacyLayout(mode,this.cols)) this.add(item);
    return this.blocks;
  }
  resolvePlaceAnchor(type, col, row, layer='fg', replace=false, { checkPortal=false }={}) {
    if (typeof type!=='string' || !Object.hasOwn(BLOCK_TYPE_MAP,type)) return null;
    const { w, h } = blockDims(type);
    const ok = (c, r) => {
      if (this.canPlace(type, c, r, layer, replace) !== null) return false;
      if (checkPortal && this.originX + (c + w) * this.cellSize > this.width - this.portalRightReserve + 1) return false;
      return true;
    };
    if (ok(col, row)) return { col, row };
    if (w > 1 && ok(col - 1, row)) return { col: col - 1, row };
    if (h > 1 && ok(col, row - 1)) return { col, row: row - 1 };
    if (w > 1 && h > 1 && ok(col - 1, row - 1)) return { col: col - 1, row: row - 1 };
    return null;
  }
  hasSupport(type,col,row,ignoreBlock=null) {
    if (type !== 'bed' || row === 0) return true;
    const {w} = blockDims(type);
    for (let dx = 0; dx < w; dx++) {
      const below = this.at(col + dx, row - 1, 'fg');
      if (!below || below === ignoreBlock || !isSolid(below)) return false;
    }
    return true;
  }
  canPlace(type,col,row,layer='fg',replace=false) {
    if (typeof type!=='string' || !Object.hasOwn(BLOCK_TYPE_MAP,type) ||
        !(layer === 'fg' || (layer === 'bg' && BLOCK_TYPE_MAP[type].bg))) return 'invalid';
    const cells = blockCells(type, col, row);
    if (!cells.every(c => this.inside(c.col, c.row))) return 'invalid';
    if (layer === 'fg' && !this.hasSupport(type, col, row)) return 'unsupported';
    const olds = new Set();
    for (const c of cells) {
      const existing = this.at(c.col, c.row, layer);
      if (existing) olds.add(existing);
    }
    if (olds.size && !replace) return 'occupied';
    if (this.blocks.length - olds.size + 1 > this.maxBlocks) return 'limit';
    if (this.supplyMode === 'quota') {
      const same = [...olds].filter(o => o.type === type).length;
      if (this.inventory[type] + Math.min(1, same) < 1) return 'short';
    }
    return null;
  }
  credit(type, count=1) { this.inventory[type] = Math.min(99,this.inventory[type]+count); }
  place(type,col,row,{layer='fg',state,by='user',replace=false,temporary=false,snap=false,checkPortal=false}={}) {
    if (snap) {
      const anchor = this.resolvePlaceAnchor(type, col, row, layer, replace, { checkPortal });
      if (anchor) { col = anchor.col; row = anchor.row; }
    }
    const error = this.canPlace(type,col,row,layer,replace);
    if (error) return {error};
    const olds = new Set();
    for (const c of blockCells(type, col, row)) {
      const existing = this.at(c.col, c.row, layer);
      if (existing) olds.add(existing);
    }
    if (!temporary) this.remember();
    for (const old of olds) this.erase(old);
    if (this.supplyMode === 'quota') {
      let reused = false;
      for (const old of olds) {
        if (!reused && old.type === type) reused = true;
        else this.credit(old.type);
      }
      if (!reused) this.inventory[type]--;
    }
    const block = this.add({type,col,row,layer,state,by,temporary});
    return this.resolve({block});
  }
  mine(col,row,layer='fg') {
    const block = this.at(col,row,layer);
    if (!block) return {error:'empty'};
    if (!block.temporary) this.remember();
    this.erase(block);
    const drop = {id:block.id, type:block.type, x:block.x, y:block.y,
      credit:block.temporary ? block.paid : this.supplyMode === 'quota'};
    this.drops.set(drop.id,drop);
    return this.resolve({block,drop});
  }
  collect(id) {
    const drop = this.drops.get(id);
    if (!drop) return false;
    this.drops.delete(id);
    if (drop.credit) this.credit(drop.type);
    return true;
  }
  craft(first,second) {
    // Unplaced ingredients use the bag. Physical ingredients are consumed only on success.
    const inputs = [first,second];
    const types = inputs.map(v => typeof v === 'string' ? v : v?.type);
    const match = recipe(...types);
    if (!match) return {error:'recipe'};
    for (const v of inputs) {
      if (typeof v !== 'string' && (v.temporary || !this.blocks.includes(v))) return {error:'empty'};
      if (typeof v === 'string' && this.supplyMode === 'quota' && !this.inventory[v]) return {error:'short'};
    }
    const [, , type, count=1] = match;
    const change = count - inputs.filter(v => v === type).length;
    if (this.supplyMode === 'quota' && this.inventory[type]+change > 99) return {error:'full'};
    this.remember();
    for (const v of inputs) {
      if (typeof v !== 'string') this.erase(v);
      else if (this.supplyMode === 'quota') this.inventory[v]--;
    }
    if (this.supplyMode === 'quota') this.credit(type,count);
    return this.resolve({type,count});
  }

  relocate(b,col,row) {
    this.unindex(b);
    b.col = col;
    b.row = row;
    this.index(b);
  }
  move(b,col,row) {
    if (!this.blocks.includes(b)) return {error:'occupied'};
    const cells = blockCells(b.type, col, row);
    if (!cells.every(c => this.inside(c.col, c.row))) return {error:'occupied'};
    if (cells.some(c => {
      const existing = this.at(c.col, c.row, b.layer);
      return existing && existing !== b;
    })) return {error:'occupied'};
    if (b.layer === 'fg' && !this.hasSupport(b.type, col, row, b)) return {error:'unsupported'};
    this.remember();
    this.relocate(b,col,row);
    return this.resolve({block:b});
  }
  settleGravity() {
    const falls = [];
    for (const b of this.blocks.filter(b => !b.carriedBy && BLOCK_TYPE_MAP[b.type].gravity).sort((a,b) => a.row-b.row)) {
      const fromRow = b.row;
      let dest = fromRow;
      for (let row=fromRow-1; row>=0; row--) {
        const below = this.at(b.col,row);
        if (isSolid(below)) break;
        if (!below) dest = row;
      }
      if (dest !== fromRow) {
        this.relocate(b,b.col,dest);
        falls.push({block:b,fromRow,toRow:dest,fromTier:fromRow,toTier:dest});
      }
    }
    for (const b of this.blocks.filter(b => b.type === 'bed' && b.layer === 'fg' && !b.carriedBy && b.row > 0).sort((a,b) => a.row-b.row)) {
      if (this.hasSupport('bed', b.col, b.row, b)) continue;
      const fromRow = b.row;
      let dest = fromRow;
      for (let row = fromRow - 1; row >= 0; row--) {
        const blocked = blockCells('bed', b.col, row).some(c => {
          const ex = this.at(c.col, c.row, 'fg');
          return ex && ex !== b;
        });
        if (blocked) break;
        dest = row;
        if (row === 0 || this.hasSupport('bed', b.col, row, b)) break;
      }
      if (dest !== fromRow) {
        this.relocate(b, b.col, dest);
        falls.push({block:b,fromRow,toRow:dest,fromTier:fromRow,toTier:dest});
      }
    }
    return falls;
  }
  circuit(sources) {
    const reached = new Set(sources);
    const queue = sources.map(b => [b,0]);
    for (let i=0; i<queue.length; i++) {
      const [b,depth] = queue[i];
      if (depth >= 12) continue;
      for (const cell of footprintCells(b)) {
        for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const n = this.at(cell.col+dc,cell.row+dr);
          if (conductive.has(n?.type) && !reached.has(n)) {
            reached.add(n);
            queue.push([n,depth+1]);
          }
        }
      }
    }
    return reached;
  }
  solveRedstone({restore=false}={}) {
    const events = [];
    const fired = new Set();
    let moved;
    do {
      moved = false;
      const power = this.circuit(this.blocks.filter(b => b.type === 'lever' && b.state.on && !b.carriedBy));
      const push = [];
      for (const b of this.blocks) {
        if (b.layer !== 'fg' || b.carriedBy || !conductive.has(b.type)) continue;
        const s = b.state, on = power.has(b), was = !!s.powered;
        s.powered = on;
        if (b.type === 'lantern') s.lit = on || s.manual;
        if (b.type === 'door' && (was || on)) s.open = on;
        if (b.type === 'piston') s.extended = on;
        if (restore || on === was) continue;
        if (on && ['noteblock','tnt'].includes(b.type)) events.push({kind:b.type,block:b});
        if (b.type === 'piston') {
          const [dc,dr] = directions[s.dir];
          events.push({kind:'piston',block:b,dc,dr,extended:on});
          if (on && !fired.has(b)) push.push([b,dc,dr]);
        }
      }
      // Recompute power after a push. Each piston may move a block once per transaction.
      for (const [p,dc,dr] of push) {
        fired.add(p);
        const b = this.at(p.col+dc,p.row+dr);
        const dims = b ? blockDims(b.type) : null;
        if (!b || b.type === 'door' || dims.w > 1 || dims.h > 1 || b.state.extended || b.temporary) continue;
        const col = b.col+dc, row = b.row+dr;
        if (this.inside(col,row) && !this.at(col,row)) {
          this.relocate(b,col,row);
          moved = true;
        }
      }
    } while (moved);
    return events;
  }
  resolve(result={}) {
    const events = this.solveRedstone();
    const falls = this.settleGravity();
    return {...result,events,falls};
  }
  toggle(b, by='user') {
    if (!b || !this.blocks.includes(b)) return {error:'empty'};
    if (by === 'user') this.remember();
    const s = b.state;
    switch (b.type) {
      case 'lever': s.on = !s.on; break;
      case 'lantern': s.manual = !s.manual; break;
      case 'door': s.open = !s.open; break;
      case 'noteblock': s.semitone = (s.semitone+1)%25; break;
      case 'piston': s.dir = {right:'left',left:'up',up:'right'}[s.dir]; break;
      case 'bed': s.facing = s.facing === 'right' ? 'left' : 'right'; break;
    }
    return this.resolve({block:b});
  }
  explode(b,safe=true) {
    if (b?.type !== 'tnt' || !this.blocks.includes(b)) return {error:'empty'};
    if (safe) return {removed:[],events:[],falls:[]};
    this.remember();
    const removed = this.blocks.filter(o =>
      footprintCells(o).some(c => Math.hypot(c.col-b.col,c.row-b.row) <= 2));
    for (const o of removed) this.erase(o);
    return this.resolve({removed});
  }

  detectHouses() {
    // Up to eleven rows fit in one bit mask per column. Scan a roof span once
    // per floor height instead of testing every rectangle inside a solid wall.
    const houses = [];
    const solid = new Uint16Array(this.cols), wall = new Uint16Array(this.cols);
    const furniture = new Uint16Array(this.cols), bg = new Uint16Array(this.cols);
    let height = 0, furnished = false;
    for (const b of this.blocks) {
      if (b.carriedBy) continue;
      for (const c of footprintCells(b)) {
        if (c.col < 0 || c.col >= this.cols || c.row < 0 || c.row >= this.maxRows) continue;
        const mask = 1 << c.row;
        if (b.layer === 'bg') { bg[c.col] |= mask; furnished = true; }
        else {
          if (isSolid(b)) {
            wall[c.col] |= mask;
            solid[c.col] |= mask;
            height = Math.max(height,c.row);
          }
          if (b.type==='door') wall[c.col] |= mask;
          if (amenities.has(b.type)) { furniture[c.col] |= mask; furnished = true; }
        }
      }
    }
    if (!furnished) return houses;
    for (let top=2; top<=height; top++) {
      const roof = 1 << top;
      for (let bottom=0; bottom<=top-2; bottom++) {
        const floor = 1 << bottom;
        const interior = roof-floor;
        let left=-1, coverage=0, space=false, living=false;
        for (let x=0; x<this.cols; x++) {
          if (!(solid[x] & roof)) { left=-1; continue; }
          const amenity = !!(furniture[x] & (interior | roof));
          if ((wall[x] & interior) === interior) {
            if (left>=0 && x-left>=2 && space &&
                (living || amenity || coverage*5 >= 2*(x-left-1)*(top-bottom))) {
              houses.push({left,right:x,top,bottom});
            }
            left=x;
            coverage=0;
            space=false;
            living=amenity;
          } else if (left>=0) {
            living ||= amenity;
            space ||= !(solid[x] & (3 << bottom)) && (!bottom || !!(solid[x] & (floor>>1)));
            for (let bits=bg[x] & interior; bits; bits &= bits-1) coverage++;
          }
        }
      }
    }
    return houses;
  }

  // v0.5.0 drag and routine API. An empty cell below a floating roof is a valid target.
  liftBlock(id,by='user') {
    const block = this.blocks.find(b => b.id === id);
    if (!block) return {block:null,falls:[]};
    this.unindex(block);
    block.carriedBy = by;
    return this.resolve({block});
  }
  _findNearestAvailableCol(col, exclude=-1) {
    for (let d=0; d<this.cols; d++) for (const c of [col-d,col+d]) {
      if (c !== exclude && this.inside(c,0) && (this.topBlock(c)?.row ?? -1)+1 < this.maxRows) return c;
    }
    return null;
  }
  placeBlock(id,col,by='user',now=Date.now(),row) {
    const b = this.blocks.find(b => b.id === id);
    if (!b) return null;
    const fits = (c, r) => blockCells(b.type, c, r).every(cell => {
      if (!this.inside(cell.col, cell.row)) return false;
      const existing = this.at(cell.col, cell.row, b.layer);
      return !existing || existing === b;
    });
    if (!fits(col, row)) {
      const dims = blockDims(b.type);
      const trySnap = [[col - 1, row], [col, row - 1]].find(([c, r]) =>
        (dims.w > 1 || dims.h > 1) && fits(c, r));
      if (trySnap) {
        [col, row] = trySnap;
      } else {
        col = this._findNearestAvailableCol(col);
        if (col == null) return null;
        row = (this.topBlock(col)?.row ?? -1)+1;
      }
    }
    if (!b.carriedBy) this.unindex(b);
    Object.assign(b,{col,row,carriedBy:null,placedBy:by,userPlacedAt:by === 'user' ? now : 0});
    this.index(b);
    return this.resolve({block:b,col,tier:row});
  }
  dropAtPixel(id,x,y,by,now) {
    return this.placeBlock(id,this.xToCol(x),by,now,this.cellAt(x,y)?.row);
  }

  chooseRoutine({
    roles = ['host', 'guest'],
    poses = {},
    lastRoutine = '',
    recentUserBlockId = null,
    random = Math.random,
  } = {}) {
    if (!roles.length || !this.blocks.length) return null;

    const pick = (arr) => arr[Math.min(arr.length - 1, Math.floor(random() * arr.length))];
    const roleX = (role, idx) =>
      Number.isFinite(poses?.[role]?.x)
        ? poses[role].x
        : this.width * (idx === 0 ? 0.35 : 0.65);
    const nearestRoleTo = (x) => {
      let best = roles[0];
      let bestDist = Infinity;
      roles.forEach((rName, idx) => {
        const d = Math.abs(roleX(rName, idx) - x);
        if (d < bestDist) {
          bestDist = d;
          best = rName;
        }
      });
      return best;
    };
    const mateOf = (actor) => roles.find((rName) => rName !== actor) || null;
    const exposed = this.blocks.filter((b) => this.isExposed(b));
    const candidates = [];

    // 1. adopt_user
    if (recentUserBlockId) {
      const userBlock = this.blocks.find((b) => b.id === recentUserBlockId);
      if (this.isExposed(userBlock)) {
        const actor = nearestRoleTo(userBlock.x);
        const occupiedNeighbor = this._findOccupiedNeighbor(userBlock.col);
        const toCol =
          occupiedNeighbor ??
          this._findNearestAvailableCol(userBlock.col, userBlock.col);
        if (toCol !== null) {
          candidates.push({
            kind: 'adopt_user',
            actor,
            mate: mateOf(actor),
            blockId: userBlock.id,
            fromCol: userBlock.col,
            toCol,
            fromTier: userBlock.tier,
            toTier: this.stackAt(toCol).length,
          });
        }
      }
    }

    // 2. stack_block
    const exposedTier0 = exposed.filter((b) => b.tier === 0);
    const stackMoves = [];
    for (const b of exposedTier0) {
      for (let c = 0; c < this.cols; c++) {
        if (c === b.col) continue;
        const h = this.stackAt(c).length;
        if (h >= 1 && h < this.maxTiers) {
          stackMoves.push({ b, toCol: c, toTier: h });
        }
      }
    }
    if (stackMoves.length) {
      const move = pick(stackMoves);
      const actor = nearestRoleTo(move.b.x);
      candidates.push({
        kind: 'stack_block',
        actor,
        mate: mateOf(actor),
        blockId: move.b.id,
        fromCol: move.b.col,
        toCol: move.toCol,
        fromTier: move.b.tier,
        toTier: move.toTier,
      });
    }

    // 3. climb_tower
    const towerCols = [];
    for (let c = 0; c < this.cols; c++) {
      if (this.stackAt(c).length >= 2) towerCols.push(c);
    }
    if (towerCols.length) {
      const col = pick(towerCols);
      const top = this.topBlock(col);
      const actor = nearestRoleTo(top.x);
      candidates.push({
        kind: 'climb_tower',
        actor,
        mate: mateOf(actor),
        col,
        tier: top.tier,
        blockId: top.id,
        fromCol: col,
        toCol: col,
        topX: top.x,
        topY: this.tierTopY(top.tier),
      });
    }

    // 4. playful_steal (requires 2 roles)
    if (roles.length >= 2 && exposed.length) {
      const favorites = exposed.filter((b) => FAVORITE_TYPES.has(b.type));
      const b = pick(favorites.length ? favorites : exposed);
      const actor = pick(roles);
      let bestCol = null;
      let bestDist = -1;
      for (let c = 0; c < this.cols; c++) {
        if (c === b.col || this.stackAt(c).length >= this.maxTiers) continue;
        const dist = Math.abs(c - b.col);
        if (dist > bestDist) {
          bestDist = dist;
          bestCol = c;
        }
      }
      if (bestCol !== null) {
        candidates.push({
          kind: 'playful_steal',
          actor,
          mate: mateOf(actor),
          blockId: b.id,
          fromCol: b.col,
          toCol: bestCol,
          fromTier: b.tier,
          toTier: this.stackAt(bestCol).length,
        });
      }
    }

    // 5. toss_block (requires 2 roles)
    if (roles.length >= 2 && exposed.length) {
      const softExposed = exposed.filter(
        (b) => BLOCK_TYPE_MAP[b.type]?.soft || SOFT_TYPES.has(b.type),
      );
      if (softExposed.length) {
        const b = pick(softExposed);
        const actor = nearestRoleTo(b.x);
        const mate = mateOf(actor);
        const mateIdx = roles.indexOf(mate);
        const mateCol = this.xToCol(roleX(mate, mateIdx));
        const toCol = this._findNearestAvailableCol(mateCol, b.col);
        if (toCol !== null) {
          candidates.push({
            kind: 'toss_block',
            actor,
            mate,
            blockId: b.id,
            fromCol: b.col,
            toCol,
            fromTier: b.tier,
            toTier: this.stackAt(toCol).length,
          });
        }
      }
    }

    // 6. peek_or_nap
    const grounded = this.blocks.filter((b) => !b.carriedBy && !b.airborne);
    if (grounded.length) {
      const lantern = grounded.find((b) => b.type === 'lantern');
      const tallest = grounded.slice().sort((a, b) => b.tier - a.tier)[0];
      const target = lantern || tallest;
      const actor = pick(roles);
      const sideCol =
        target.col > 0
          ? target.col - 1
          : target.col + 1 < this.cols
            ? target.col + 1
            : target.col;
      candidates.push({
        kind: 'peek_or_nap',
        actor,
        mate: mateOf(actor),
        blockId: target.id,
        fromCol: target.col,
        toCol: sideCol,
        col: target.col,
        tier: target.tier,
        x: target.x,
        y: target.y,
      });
    }

    if (!candidates.length) return null;
    const pool = candidates.filter((c) => c.kind !== lastRoutine);
    const choices = pool.length ? pool : candidates;
    const adopt = choices.find((c) => c.kind === 'adopt_user');
    return adopt || pick(choices);
  }

  _findOccupiedNeighbor(col) {
    for (let d = 1; d < this.cols; d++) {
      for (const c of [col - d, col + d]) {
        if (c < 0 || c >= this.cols) continue;
        const h = this.stackAt(c).length;
        if (h >= 1 && h < this.maxTiers) return c;
      }
    }
    return null;
  }
}
