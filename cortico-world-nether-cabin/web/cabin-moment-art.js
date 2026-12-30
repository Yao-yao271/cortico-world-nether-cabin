// Small, self-contained props. Integer contours keep the edges of adjoining pixels aligned.
const ink = '#362744';
const navy = '#243353';
const ice = '#a9e9ff';
const cream = '#fff5cc';
const gold = '#ffbf46';
const r = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const p = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
const at = (x, y, art) => group(`translate(${x} ${y})`, art);
const mirror = (w, half) => half + group(`translate(${w} 0) scale(-1 1)`, half);
const svg = (w, h, ...parts) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-hidden="true">${parts.join('')}</svg>`;

function glint(x, y, color = gold) {
  return at(x, y, p('M-1-4H1V-2H2V-1H4V1H2V2H1V4H-1V2H-2V1H-4V-1H-2V-2H-1Z', color) +
    r(-1,-1,2,2,'#fff'));
}

function paw(pad, shade, light) {
  const toe = r(0,0,3,5,ink) + r(1,1,1,3,pad) + r(1,1,1,1,light);
  return at(0,3,toe) + at(3,0,toe) + at(6,0,toe) + at(9,3,toe) +
    p('M4 5H8V6H10V8H11V12H10V13H7V12H5V13H2V12H1V8H2V6H4Z', ink) +
    p('M4 6H8V7H9V8H10V12H7V11H5V12H2V8H3V7H4Z', shade) +
    p('M4 6H8V7H9V8H10V10H2V8H3V7H4Z', pad) + r(4,7,3,1,light);
}

const page = p('M0 4H3V2H6V1H15V2H19V3H21V26H18V25H15V24H6V25H1V24H0Z', ink) +
  p('M1 5H4V3H19V5H21V25H19V24H16V23H5V24H1Z', '#b74350') +
  p('M2 5H5V3H16V4H19V5H21V23H18V22H14V21H5V22H2Z', '#d89256') +
  p('M3 4H6V2H15V3H18V4H20V21H17V20H14V19H6V20H3Z', cream) +
  p('M4 4H6V3H15V4H17V5H6V6H4Z', '#fff') + r(19,5,1,15,'#f5cc87');

const slice = p('M0 8H2V7H4V6H7V5H12V6H13V17H12V18H1V17H0Z', '#602c46') +
  r(1,9,11,8,'#ec9150') + r(1,10,11,2,'#ffcf78') + r(1,14,11,2,'#ffdc93') +
  r(1,12,11,2,'#e43562') + r(3,12,2,1,'#ff9ab5') + r(8,13,3,1,'#ff9ab5') +
  p('M1 9H3V8H5V7H7V6H11V7H12V11H10V10H7V12H5V10H1Z', '#fff5e6') +
  r(10,9,2,1,'#ffc7c0') + p('M4 3H5V2H10V3H11V7H10V8H5V7H4Z', '#852342') +
  r(5,3,5,4,'#fa365d') + r(6,4,1,2,'#ffdbbb') + r(8,5,1,1,'#ffa780') +
  p('M4 1H6V2H7V0H9V2H11V3H8V4H7V3H4Z', '#286858') + r(5,1,2,1,'#a6ed69') + r(8,1,1,2,'#79d256');

// A whale drawn in starlight, with a little fountain above its back.
function constellation() {
  const dots = [[5,24],[12,16],[24,11],[38,12],[51,19],[59,25],[66,24],[63,14],[71,16],[76,21],
    [85,17],[83,26],[77,30],[68,30],[56,35],[43,37],[36,42],[32,38],[21,38],[11,34]];
  const outline = 'M' + dots.map(([x,y]) => x + ' ' + y).join('L') + 'Z';
  return svg(90,48,
    `<path d="${outline}" fill="#164078" fill-opacity=".6" stroke="${navy}" stroke-width="4"/>`,
    `<path d="${outline}M32 38L29 30L43 37M13 33L19 30" fill="none" stroke="#89edff" stroke-width="2"/>`,
    p('M24 9V5H22V4H19V2H23V3H25V5H26V9ZM27 8V4H29V2H33V4H30V6H29V8Z', ice),
    r(16,22,4,5,navy), r(17,22,2,3,'#fff'), r(20,27,4,2,'#ff9db3'),
    dots.map(([x,y], i) => [0,2,4,7,10,13,16,18].includes(i) ? glint(x,y) :
      r(x-1,y-1,2,2,'#fff')).join(''),
    glint(48,7,ice), glint(72,40,ice), r(7,7,2,2,cream), r(60,42,2,2,cream));
}

const flakeArm = p('M10 0H14V4H15V3H16V2H18V5H17V6H16V7H15V8H14V11H10V8H9V7H8V6H7V5H6V2H8V3H9V4H10Z', navy) +
  p('M11 1H13V6H15V5H16V4H17V5H16V6H15V7H13V11H11V7H9V6H8V5H7V4H8V5H9V6H11Z', ice) +
  r(11,2,1,8,'#fff') + p('M3 3H5V5H6V6H7V7H8V8H9V9H10V10H8V9H7V8H6V7H5V6H4V5H3Z', '#70cfff') +
  r(3,3,2,2,'#e7fdff');
const ball = p('M5 0H11V1H13V3H15V5H16V11H15V13H13V15H11V16H5V15H3V13H1V11H0V5H1V3H3V1H5Z', navy) +
  p('M5 1H11V2H12V4H14V5H15V11H14V12H12V14H11V15H5V14H4V12H2V11H1V5H2V4H4V2H5Z', '#74b7ed') +
  p('M5 1H11V2H12V4H14V9H13V11H11V12H9V13H4V12H2V11H1V5H2V4H4V2H5Z', '#e7fbff') +
  p('M3 5H5V3H9V2H11V4H7V5H5V7H3Z', '#fff') + r(3,9,2,1,'#bde7ff') + r(10,10,2,1,'#9ecfff');

const props = new Map([
  ['plane', svg(26,20,
    p('M0 8H4V7H7V6H11V5H14V4H17V3H21V2H24V1H26V4H25V7H24V10H23V13H22V16H21V19H18V18H16V17H14V16H13V17H12V18H11V19H8V12H6V11H3V10H0Z', navy),
    p('M3 9H5V8H8V7H12V6H15V5H18V4H22V3H24L9 11H7V10H3Z', '#f3ffff'),
    p('M9 11L24 3L11 13V17H9Z', '#58b6e3'), p('M10 12L23 4L12 13V16H11V17H10Z', '#ff8ca4'),
    p('M12 13L25 2L20 18H19V17H16V16H14V15H12Z', ice),
    p('M12 13L25 2L17 13H19V14H15V13Z', '#fff'),
    r(17,15,3,1,'#52abdf'), r(1,15,3,1,ice), r(4,13,2,1,cream))],
  ['mirror', svg(26,18, at(0,5,paw('#ff8fae','#e24b79','#fff3dc')), at(14,0,paw('#6adaff','#4785d6','#fff')))],
  ['book', svg(42,27, mirror(42,page), r(20,5,2,18,'#b87355'),
    r(5,6,12,10,'#80d5f3'), r(7,7,3,3,'#ffe075'),
    p('M5 15H7V13H9V11H11V12H13V10H14V9H15V11H16V13H17V16H5Z', '#22877c'),
    r(5,15,12,2,'#87be65'), r(10,12,4,4,'#ea8143'), p('M9 13V12H10V11H11V10H13V11H14V12H15V13Z', '#bb3c4a'),
    r(11,14,1,2,ink), r(24,6,12,1,'#8a524d'), r(24,9,9,1,'#ae7056'), r(24,12,6,1,'#ae7056'), r(24,15,5,1,'#ae7056'),
    p('M31 13H33V14H34V13H36V16H35V17H34V18H33V17H32V16H31Z', '#ec5074'),
    p('M25 20H29V27H28V26H27V25H26V26H25Z', '#178e91'))],
  ['cake', svg(28,24, r(1,19,26,3,navy), r(4,22,20,1,navy), r(2,19,24,2,ice),
    mirror(28,at(0,2,slice)), glint(14,4))],
  ['slice', svg(15,18,at(1,0,slice))],
  ['star', svg(22,22,
    '<g opacity=".26">' + p('M6 0H13V5H15V7H19V9H21V14H16V16H13V22H6V17H4V15H0V8H4V6H6Z', gold) + '</g>',
    p('M8 1H11V6H12V8H14V9H17V10H19V13H14V14H12V16H11V21H8V16H7V14H5V13H0V10H5V9H7V7H8Z', '#9a4b2e'),
    p('M9 2H10V7H11V9H13V10H16V11H18V12H13V13H11V15H10V20H9V15H8V13H6V12H1V11H6V10H8V8H9Z', gold),
    glint(9,11,cream), glint(18,4), r(16,17,2,2,cream), r(2,4,2,2,'#fff2a1'))],
  ['stars', constellation()],
  ['flake', svg(24,24, [0,90,180,270].map(a => group(`rotate(${a} 12 12)`,flakeArm)).join(''),
    r(9,9,6,6,'#58bced'), glint(12,12,'#fff'))],
  ['snowball', svg(16,16,ball)],
  ['snow', svg(28,30,
    mirror(28,p('M1 13H3V16H5V14H7V18H9V21H6V19H3V18H0V16H1Z', '#673c40') + r(2,16,2,1,'#e69d4e')),
    group('translate(4 14) scale(1.25 1)',ball), r(8,20,12,5,'#e7fbff'), r(13,21,2,2,navy), r(13,25,2,2,navy),
    at(6,2,ball), r(10,9,2,2,navy), r(16,9,2,2,navy), r(8,12,3,1,'#ff9daf'), r(17,12,3,1,'#ff9daf'),
    p('M13 11H16V12H18V13H13Z', '#f3782a'), r(12,14,4,1,navy),
    p('M7 16H21V20H19V25H15V20H8V19H7Z', '#77243e'),
    r(8,16,12,3,'#ed3557'), r(9,16,8,1,'#ff9b6d'), r(16,19,2,5,'#f64d58'), r(16,21,2,1,gold),
    p('M8 7V4H10V2H12V1H17V2H19V4H20V7Z', ink), r(10,4,9,2,'#8663cd'), r(12,2,5,3,'#c2a3fa'),
    r(7,5,14,3,ink), r(8,6,12,1,'#e3c3ff'), r(16,0,3,3,cream))],
  ['guard', svg(22,27,
    r(8,18,6,7,ink), r(9,20,4,4,'#ce7145'), r(4,23,14,4,ink), r(5,24,12,2,'#c47a43'), r(6,24,9,1,gold),
    p('M9 1H15V3H12V5H10V8H9V12H11V14H14V15H18V13H21V17H19V19H17V21H13V22H7V21H4V19H2V16H1V7H2V5H4V3H6V2H9Z', ink),
    p('M9 2H12V3H11V5H9V8H8V12H10V15H13V16H18V15H20V17H18V19H16V20H13V21H7V20H5V18H3V16H2V7H3V5H5V4H7V3H9Z', gold),
    p('M3 8H4V6H6V5H9V6H7V7H6V9H5V14H4V16H3Z', cream),
    r(5,12,3,1,ink), r(6,14,3,1,'#ff805a'), r(8,19,7,1,'#e37c35'),
    r(14,1,3,1,gold), r(16,2,1,5,'#ffd68a'), glint(17,8), r(20,3,2,2,cream))],
]);

export function momentArt(id) {
  return props.get(id) || '';
}
