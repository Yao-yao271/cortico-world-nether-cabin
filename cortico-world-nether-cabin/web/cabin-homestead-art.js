// Local pixel props for gathering supplies and building a home.
const ink = '#392539', slate = '#293049', pine = '#163a38';
const oak = '#ad5830', honey = '#f7a748', cream = '#fff2bb', ice = '#8ffaff';
const r = (x,y,w,h,fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const p = (d,fill) => `<path d="${d}" fill="${fill}"/>`;
const at = (x,y,art) => `<g transform="translate(${x} ${y})">${art}</g>`;
const stamp = (x,y,size,art) => at(x,y,`<g transform="scale(${size} ${size})">${art}</g>`);
const repeat = (n,draw) => Array.from({length:n},(_,i)=>draw(i)).join('');
const svg = (w,h,...parts) => `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-hidden="true">${parts.join('')}</svg>`;

const roots = p('M10 3H26V9H28V11H31V15H23V14H21V16H15V14H12V15H5V12H8V10H10Z',ink) +
  p('M11 4H24V10H26V12H29V14H24V13H20V15H16V12H12V14H7V13H9V11H11Z',oak) +
  p('M12 5H15V10H13V12H10V11H12ZM17 8H19V14H17Z',honey) +
  p('M6 15H3V13H1V10H4V12H6V9H8V13H10V15ZM27 15V13H29V10H31V12H33V11H35V14H32V15Z','#569841') +
  r(4,12,2,2,'#a9da50') + r(30,11,1,3,'#c0ed62');
const fruit = p('M1 0H5V1H6V5H5V6H1V5H0V1H1Z','#78243e') +
  r(1,1,4,4,'#f74643') + r(1,1,3,2,'#ff7950') + r(2,1,1,2,cream);
const crystal = p('M2 0H5V2H7V6H5V8H2V7H0V3H1V1H2Z','#184162') +
  p('M2 1H4V2H6V5H4V7H2V6H1V3H2Z','#08c8dc') + r(2,2,2,3,ice) + r(3,1,1,2,'#fff');
const pebble = p('M2 1H4V0H8V2H10V4H11V7H0V3H2Z',slate) +
  p('M1 4H3V2H5V1H7V3H9V5H10V6H1Z','#62638a') + r(2,3,5,2,'#99aecb') + r(4,2,3,1,'#e3e7f4');

// Both tools pivot at (12,20). The shared band keeps the grip visible when mirrored.
const handle = r(10,1,4,23,ink) + r(11,2,2,21,oak) + r(11,2,1,20,honey) +
  r(9,15,6,3,ink) + r(10,15,4,2,'#f8b641') + r(10,15,2,1,cream) + r(10,22,4,1,honey);
const collar = r(9,1,6,7,ink) + r(10,2,4,5,honey) + r(10,2,2,4,cream) + r(11,4,2,2,'#aa602e');
const log = p('M0 2H2V0H6V2H8V6H6V8H2V6H0Z',ink) +
  p('M1 2H3V1H5V2H7V6H5V7H3V6H1Z',honey) + r(2,2,4,3,'#ffd78a') + r(3,3,2,2,oak);
const brick = p('M0 3H1V1H3V0H11V7H10V9H0Z',slate) +
  p('M1 3H3V1H10V6H9V8H1Z','#646581') + r(1,4,6,3,'#8f99b2') +
  p('M1 3H3V1H10V2H8V4H1Z','#d2dcec') + r(4,5,2,1,'#595b79');

const props = new Map([
  ['tree',svg(36,44,at(0,28,roots),
    p('M16 0H20V3H22V6H24V9H26V11H28V15H25V17H28V20H31V24H28V26H31V28H34V31H36V35H30V37H24V35H21V37H15V35H12V37H6V35H0V31H2V28H5V26H8V24H5V20H8V17H11V15H8V11H10V9H12V6H14V3H16Z',pine),
    p('M17 2H19V5H21V8H23V10H25V12H27V14H22V17H25V19H27V21H30V23H25V26H28V28H30V30H33V32H34V34H28V35H25V33H20V35H16V33H11V35H8V33H2V31H4V29H7V27H10V24H13V22H7V21H9V19H12V17H15V14H10V12H13V9H15V6H17Z','#187259'),
    p('M17 2H19V6H21V9H23V11H25V13H20V12H17V14H11V12H13V10H15V7H17ZM14 16H19V14H22V17H24V19H26V21H20V20H17V22H12V20H9V19H12V18H14ZM9 27H13V24H17V25H20V23H23V26H25V28H28V31H24V30H19V33H15V31H11V32H4V31H7V29H9Z','#43a743'),
    p('M16 5H18V8H16V11H13V10H14V7H16ZM12 16H17V18H14V20H9V19H12ZM7 28H11V26H14V28H12V30H7Z','#aeeb5c'),
    at(17,8,fruit),at(10,18,fruit),at(22,17,fruit),at(15,27,fruit),at(26,29,fruit))],
  ['stump',svg(36,16,roots,
    p('M9 2H12V0H24V2H27V7H24V8H12V7H9Z',ink),
    p('M10 3H13V1H23V3H26V6H23V7H13V6H10Z','#ffd985'),
    r(13,3,10,3,oak),r(14,3,7,2,honey),r(16,4,3,1,oak),r(22,2,3,1,cream))],
  ['rock',svg(40,30,
    p('M1 26V16H4V11H7V7H10V4H14V1H24V3H28V7H30V13H34V16H37V21H40V28H35V30H9V28H4V26Z',slate),
    p('M3 24V16H5V12H8V8H12V5H15V3H23V5H27V8H29V15H24V19H20V26H10V27H6V24Z','#62627f'),
    p('M4 19H9V15H13V11H21V7H24V4H22V2H15V4H11V7H8V11H6V14H4Z','#9dacc4'),
    p('M9 11V8H12V5H16V3H22V5H17V7H14V9H12V11Z','#d9e1f3'),
    p('M16 27V21H19V18H21V15H24V12H30V15H33V18H36V21H38V27H34V28H20V27Z','#464f6b'),
    p('M18 23V21H20V19H23V16H25V14H30V16H32V18H35V20H29V22H26V24H21V23Z','#8996b4'),
    r(24,16,5,2,'#d4dffa'),at(9,13,crystal),at(16,9,crystal),at(27,20,crystal),
    at(0,23,pebble),at(10,22,pebble),r(30,2,2,7,ice),r(28,5,6,1,'#fff'))],
  ['rubble',svg(36,14,at(7,3,pebble),at(15,1,pebble),at(22,5,pebble),at(0,7,pebble),
    at(13,6,pebble),r(11,10,3,2,'#71e6f6'),r(32,12,4,2,'#7e7c9a'),r(3,4,2,2,ice))],
  ['bench',svg(42,26,
    r(5,13,6,13,ink),r(31,13,6,13,ink),r(6,17,4,8,oak),r(32,17,4,8,oak),
    r(9,19,24,4,ink),r(10,20,22,2,'#cc7539'),r(7,18,1,6,honey),r(33,18,1,6,honey),
    r(0,11,42,7,ink),r(1,12,40,5,oak),r(1,12,40,2,honey),r(2,12,18,1,cream),
    r(6,15,2,1,ink),r(34,15,2,1,ink),
    p('M3 12V5H5V3H8V1H14V3H17V5H19V12Z',ink),r(9,2,4,2,honey),
    r(4,6,14,5,'#d4522f'),r(5,4,12,4,'#ff8d32'),r(6,4,9,1,'#ffc758'),
    r(9,7,4,4,ink),r(10,7,2,3,'#ffe07a'),
    r(21,3,17,11,slate),r(22,4,15,9,'#2671b0'),r(21,3,3,11,ice),r(35,3,3,11,ice),
    r(22,5,1,7,'#55acde'),r(36,5,1,7,'#55acde'),
    p('M25 8H27V7H28V6H29V5H31V6H32V7H33V8H34V9H33V12H26V9H25Z','#d2fbff'),r(28,9,3,3,'#3575aa'))],
  ['axe',svg(24,24,handle,
    p('M4 2H16V1H20V3H22V6H23V11H21V13H17V11H15V9H12V7H4Z',ink),
    r(5,3,12,3,'#8197a9'),r(5,3,10,1,cream),
    p('M14 3H17V2H19V4H21V7H22V10H20V12H18V10H16V8H14Z','#6683a0'),
    p('M17 2H19V4H21V7H22V10H20V12H18V9H19V6H18V4H17Z',ice),
    r(20,5,1,4,'#fff'),collar)],
  ['pick',svg(24,24,handle,
    p('M0 8H2V5H5V3H8V2H16V3H19V5H22V8H24V13H21V10H18V8H6V10H3V13H0Z',slate),
    p('M1 9H3V6H6V4H9V3H15V4H18V6H21V9H23V11H22V9H19V7H5V9H2V11H1Z','#7291a8'),
    p('M3 7V6H6V4H9V3H15V4H18V6H21V7H18V6H6V7Z','#c8f0f5'),
    r(1,9,1,3,ice),r(22,9,1,3,ice),r(5,5,3,1,'#fff'),collar)],
  ['map',svg(24,24,
    p('M0 3H3V1H8V3H16V1H21V3H24V21H21V23H16V21H8V23H3V21H0Z',ink),
    r(1,4,22,16,honey),r(4,2,3,20,'#ffdf8a'),r(17,2,3,20,'#ffdf8a'),r(4,4,16,16,cream),
    r(2,5,2,14,oak),r(20,5,2,14,oak),r(5,3,2,17,'#f6ce75'),r(17,4,2,16,'#f6ce75'),
    p('M5 17H7V15H10V17H13V19H5Z','#4598b7'),r(8,12,2,2,oak),r(11,10,2,2,oak),
    p('M12 5H14V7H16V5H18V7H16V9H18V11H16V9H14V11H12V9H14V7H12Z','#d4353c'),
    r(6,7,4,2,'#64aa55'),r(7,6,2,4,'#64aa55'))],
  ['house',svg(24,24,
    r(15,1,5,10,ink),r(16,2,3,7,'#aa6652'),r(2,10,20,13,ink),r(3,11,18,10,oak),
    r(3,13,18,2,honey),r(3,17,18,2,'#e18a49'),r(1,21,22,3,slate),r(2,21,20,2,'#9e99ac'),
    p('M0 10H2V8H5V6H7V4H9V2H11V0H13V2H15V4H17V6H19V8H22V10H24V13H0Z',ink),
    p('M2 10H4V9H6V7H8V5H10V3H14V5H16V7H18V9H20V10H22V12H2Z','#c23543'),
    p('M3 10H5V8H7V6H9V4H11V2H13V5H11V7H9V9H7V11H3Z','#ff874d'),
    r(10,7,4,4,ink),r(11,8,2,2,cream),r(4,13,7,7,ink),r(5,14,5,5,'#ffe375'),
    r(7,14,1,5,oak),r(5,16,5,1,oak),r(12,13,8,10,ink),r(13,14,6,8,'#784039'),
    r(14,14,1,8,'#aa5e3a'),r(17,18,1,2,cream),r(1,19,3,3,'#75b343'))],
  ['wood',svg(24,24,
    p('M0 14H2V10H4V7H8V5H12V3H16V1H21V3H23V8H24V14H22V16H19V18H15V21H9V22H2V20H0Z',ink),
    p('M2 17V13H5V8H10V6H14V4H17V2H20V4H22V9H23V13H21V15H18V17H14V19Z',oak),
    p('M7 9H10V7H14V5H18V3H20V5H17V7H13V9H10V11H7ZM13 15H16V13H20V11H22V13H19V15H16V17H13Z',honey),
    r(13,5,2,7,'#ffdf64'),r(15,10,3,7,'#ffdf64'),at(0,14,log),at(8,14,log),at(4,7,log))],
  ['stone',svg(24,24,at(6,3,brick),at(1,12,brick),at(12,12,brick),r(18,6,2,5,ice),r(16,8,6,1,'#fff'))],
]);

// Route badges are deliberately small, independent pictures. Showing all three
// at once never embeds a full landscape or duplicates a gradient identifier.
function badge(sky,water,...details) {
  return svg(24,24,p('M3 0H21V2H23V4H24V20H22V23H20V24H4V23H2V20H0V4H1V2H3Z',ink),
    r(2,3,20,17,cream),r(4,1,16,21,cream),r(3,3,18,17,sky),r(4,14,16,7,water),...details);
}
const miniPine = p('M3 0H5V3H6V5H5V6H7V8H6V9H8V11H0V9H2V8H1V6H3V5H2V3H3Z','#123f40') +
  p('M3 3H4V6H3V8H2V6H3ZM1 9H4V10H1Z','#58b778');
props.set('pine',badge('#353665','#7095c5',
  p('M14 4H17V5H15V8H16V9H19V8H20V10H18V11H14V10H12V6H14Z','#ffeb98'),
  r(7,5,2,1,cream),r(10,8,1,1,cream),at(3,8,miniPine),at(9,10,miniPine),r(17,16,3,1,cream)));
props.set('creek',badge('#80dcff','#16aeae',r(13,5,4,4,'#fff292'),
  p('M3 13H7V9H10V12H13V14H17V10H21V16H3Z','#409758'),
  p('M6 14H9V12H16V14H19V17H16V15H9V17H6Z','#9d5128'),
  r(9,12,7,1,'#ffdf79'),r(8,18,7,1,ice),r(4,5,2,14,pine),r(5,6,4,2,'#349954')));
props.set('maple',badge('#f17b5e','#bb513f',r(12,7,7,6,'#ffdf70'),r(13,6,5,8,'#ffdf70'),
  p('M13 14H17V11H21V20H15V18H18V16H13Z','#804256'),r(7,10,2,10,ink),
  p('M3 9H5V6H10V8H12V10H14V14H10V15H4V13H3Z','#b62639'),
  r(5,7,4,5,'#ff501b'),r(6,6,4,2,'#ffbc31'),r(10,17,5,2,'#ffad39')));

// The scenery changes the source of wood and stone, not the inventory keys.
const leaf = p('M0 6H2V4H4V2H7V1H12V3H9V5H5V7H0Z',pine) +
  p('M2 6H4V4H7V3H10V2H7V3H5V4H3V5H2Z','#9bdd56');
function cane(x,y,h) {
  return at(x,y,r(0,0,6,h,pine)+r(1,1,4,h-1,'#4fa344')+r(2,1,2,h-2,'#a6df52')+
    repeat(Math.floor((h-1)/9),i=>r(-1,8+i*9,8,2,pine)+r(0,8+i*9,5,1,'#dae775'))+
    r(1,0,4,2,'#ffeb8d')+r(2,0,2,1,'#936430'));
}
const reeds = p('M0 10V5H2V7H4V3H6V6H8V1H10V7H12V5H14V3H16V6H14V9H12V10Z','#23855c') +
  r(5,5,1,4,'#c8f26c')+r(9,2,1,5,'#c8f26c');
const riverRock = p('M0 5H2V2H5V0H12V2H14V4H16V10H14V12H2V11H0Z','#234254') +
  p('M1 5H3V3H6V1H11V3H13V4H15V9H13V11H3V10H1Z','#598a9e') +
  p('M1 5H3V3H6V1H11V3H12V6H10V8H5V9H1Z','#91c3cb') +
  p('M2 6H4V4H7V2H10V3H8V5H6V6Z','#e8fcff')+r(12,8,2,1,'#c0edef');
const creek = new Map([
  ['tree',svg(36,44,cane(7,12,30),cane(23,9,33),cane(15,0,43),
    at(20,15,leaf),at(12,23,leaf),at(24,26,leaf),at(11,5,leaf),
    p('M16 11H13V9H9V7H5V4H10V5H13V7H16ZM9 25H5V22H0V18H4V19H7V21H9Z',pine),
    r(9,6,3,1,'#8adb61'),r(2,20,4,1,'#8adb61'),at(0,34,reeds),at(20,34,reeds))],
  ['stump',svg(36,16,cane(7,7,8),cane(22,4,11),cane(14,1,15),at(2,6,reeds),at(20,6,reeds))],
  ['wood',svg(24,24,cane(3,4,18),cane(15,3,18),cane(9,1,22),
    r(2,10,20,6,ink),r(3,11,18,4,'#cf4431'),r(4,11,15,1,'#ff9f4f'),r(10,10,4,6,honey),at(12,1,leaf))],
  ['rock',svg(40,30,at(22,3,reeds),stamp(8,1,1.55,riverRock),stamp(0,13,1.25,riverRock),
    stamp(20,12,1.25,riverRock),at(12,18,riverRock),at(24,20,reeds),r(28,21,4,3,cream),r(29,20,2,5,honey))],
  ['rubble',svg(36,14,at(2,2,reeds),stamp(0,7,.55,riverRock),stamp(8,2,.95,riverRock),
    stamp(21,6,.65,riverRock),r(32,11,3,2,'#92c4de'))],
  ['stone',svg(24,24,at(4,2,riverRock),stamp(0,11,.86,riverRock),stamp(11,13,.8,riverRock))],
]);

const crown = p('M0 5H2V2H5V0H12V2H15V5H17V11H14V14H5V13H2V11H0Z','#79243b') +
  p('M1 5H3V3H6V1H11V3H14V5H16V10H11V12H6V11H3V9H1Z','#dc3d27') +
  p('M1 5H3V3H6V1H11V3H12V5H8V7H5V9H2V7H1Z','#ff8527') +
  r(4,3,5,2,'#ffd65a')+r(10,7,3,2,'#ff6725');
const mapleLeaf = p('M1 1H4V0H6V2H9V5H7V7H2V5H0V2H2Z','#dc3422')+r(4,2,2,4,'#ffae25');
const sandstone = p('M0 5H2V2H4V0H12V2H15V5H16V12H0Z','#663444') +
  p('M1 5H3V3H5V1H11V3H14V6H15V11H1Z','#b74a37') +
  p('M1 5H3V3H5V1H11V3H13V5H10V6H1ZM1 8H8V7H14V9H10V10H1Z','#f68b46') +
  r(4,3,6,1,'#ffe38b')+r(2,5,4,1,'#ffbb61')+r(9,7,4,1,'#ffd374');
const maple = new Map([
  ['tree',svg(36,44,at(0,28,roots),
    p('M13 34V30H10V27H7V21H11V24H14V19H20V27H23V24H27V20H30V27H26V30H22V34Z',ink),
    p('M15 33V28H12V26H16V21H19V30H22V32H20V34Z',oak),r(16,24,2,8,honey),
    at(0,14,crown),at(19,14,crown),at(3,6,crown),at(15,5,crown),at(9,0,crown),at(10,13,crown),at(24,36,mapleLeaf))],
  ['stump',svg(36,16,roots,r(10,0,16,8,ink),r(11,1,14,6,'#e16e3e'),
    r(12,2,11,4,'#ffc377'),r(15,3,6,2,'#ba5145'),at(20,1,mapleLeaf))],
  ['wood',svg(24,24,r(2,5,20,17,ink),r(3,6,18,15,'#aa3842'),r(4,7,4,13,'#ee6b35'),
    r(12,7,6,12,'#cf452c'),r(2,10,19,3,honey),at(2,2,log),at(9,2,log),at(14,14,mapleLeaf))],
  ['rock',svg(40,30,stamp(2,0,2,sandstone),stamp(18,13,1.35,sandstone),at(0,17,sandstone),at(8,21,mapleLeaf))],
  ['rubble',svg(36,14,stamp(1,5,.7,sandstone),at(11,1,sandstone),at(25,7,mapleLeaf))],
  ['stone',svg(24,24,at(3,2,sandstone),stamp(0,12,.8,sandstone),stamp(10,10,.85,sandstone))],
]);

export function homesteadArt(id,place='pine') {
  const variant = place==='creek' ? creek : place==='maple' ? maple : null;
  return variant?.get(id) || props.get(id) || '';
}

const panorama = (...parts) => `<svg viewBox="0 0 480 240" width="100%" height="100%" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">${parts.join('')}</svg>`;
function sky(id,top,mid,low) {
  return `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".58" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs>` +
    r(0,0,480,162,`url(#${id})`);
}
function sun(x,y,size) {
  const disc='M-9 -20H9V-17H14V-14H17V-9H20V9H17V14H14V17H9V20H-9V17H-14V14H-17V9H-20V-9H-17V-14H-14V-17H-9Z';
  return stamp(x,y,size,stamp(0,0,1.6,p(disc,'#fff5aa22'))+stamp(0,0,1.2,p(disc,'#fff7ae55'))+p(disc,'#fff9c4'));
}
const cloud = p('M0 12H9V8H17V4H22V1H37V4H42V8H54V12H62V15H0Z M13 18H42V20H13Z','#fffbe6c7');
const birds = p('M0 2H5V4H8V2H11V0H15V2H12V4H9V6H6V4H0ZM22 9H26V11H28V9H31V7H34V10H30V12H26V11H22Z','#423a5d');

function creekArt() {
  const bridge=at(118,127,
    repeat(6,i=>r(i*27+5,16,5,29,'#723834')+r(i*27+6,15,1,27,'#ffad60')+
      r(i*27,44,16,2,'#83e3d9')+r(i*27+4,47,8,1,'#e8ffff'))+
    p('M0 24H12V20H28V16H45V12H107V16H124V20H140V24H152V32H137V28H120V24H104V20H48V24H32V28H14V32H0Z',ink)+
    repeat(11,i=>{
      const x=6+i*14, y=Math.max(0,Math.abs(i-5)-2)*4;
      return r(x,y,3,18,'#aa4730')+r(x-1,y,5,3,'#ffe198')+
        r(x-6,y+12,14,3,'#fac163')+r(x-6,y+15,14,3,'#b55c35')+r(x-6,y+4,14,2,'#993d30');
    }));
  const bambooBank=repeat(7,i=>{
    const x=i*12,y=51+(i*43)%71+i*9;
    return r(x,y,7,215-y,'#176f62')+r(x+1,y,2,215-y,'#62bd67')+
      repeat(4,j=>r(x-1,y+j*21,9,3,'#207359'))+
      stamp(x+2,y-11,1.8,leaf)+stamp(x+3,y+25,1.2,leaf);
  });
  return panorama(sky('cabin-creek','#429be5','#8ee7fa','#f3ffca'),sun(121,67,.95),
    at(54,41,cloud),stamp(235,60,1.3,cloud),at(356,34,cloud),stamp(134,81,.8,cloud),at(197,56,birds),
    p('M0 97H62V80H83V104H104V119H126V114H143V95H152V87H165V94H174V113H190V128H209V117H224V106H234V90H243V81H256V92H264V114H272V118H290V98H308V77H331V95H392V72H430V100H480V162H0Z','#6bbec4'),
    p('M0 91H78V110H91V119H103V126H125V135H148V142H197V139H219V142H251V136H271V119H296V103H310V95H332V106H360V90H380V80H405V70H480V168H0Z','#359987'),
    p('M0 122H90V137H111V149H153V157H243V149H265V137H291V121H315V110H354V114H365V101H391V85H480V173H0Z','#226474'),
    r(0,154,480,86,'#319fae'),r(0,155,480,11,'#55d0ce'),r(0,186,480,36,'#43c1bc'),
    repeat(66,i=>r(i*113%480,157+i*41%54,3+i%17,i%4?1:2,i%3?'#85efda':'#207e9c')),
    r(321,109,28,54,'#78dbe6'),r(325,110,9,51,'#dafffb'),r(340,110,5,51,'#a9fdf9'),
    p('M308 164H316V159H324V154H332V157H347V159H357V163H369V166H308Z M317 170H346V172H317Z','#edfffd'),
    bridge,p('M0 139H71V147H100V153H128V163H91V170H52V180H0ZM263 150H278V144H303V154H288V163H265Z','#538d4b'),
    bambooBank,at(480,0,'<g transform="scale(-1 1)">'+bambooBank+'</g>'),
    p('M0 176H70V184H81V189H99V194H113V202H131V210H182V218H347V211H385V202H403V195H425V186H480V240H0Z','#24664d'),
    repeat(22,i=>stamp(i<11?i*12:337+(i-11)*13,198+i*23%11,1.5,reeds)),
    r(0,218,480,22,'#78b34e'),r(0,224,480,16,'#a4cf60'),r(0,233,480,7,'#578644'),
    repeat(64,i=>r(i*73%480,215+i*53%18,3+i%6,2,i%4?'#c4df79':'#63984b')),
    repeat(8,i=>stamp(18+i*61,220+i*11%5,.75,riverRock)));
}

function mapleArt() {
  const cliff = p('M0 87H43V97H61V111H79V117H93V109H126V118H136V137H148V145H162V157H195V169H0Z','#a0464e')+
    p('M0 87H43V97H62V101H38V93H0ZM93 109H126V118H136V122H119V114H93ZM86 127H111V130H86ZM118 139H147V143H118Z','#f58b4d')+
    p('M0 103H33V124H52V137H82V146H110V160H151V172H0Z','#72354c');
  const tree = p('M11 0H26V67H38V85H51V63H64V84H59V95H44V108H35V133H8V123H14V99H0V85H18V65H11Z','#48253c')+
    stamp(-14,0,3.7,crown)+stamp(17,25,3.7,crown)+stamp(54,33,2,crown)+stamp(-6,38,2.7,crown);
  return panorama(sky('cabin-maple','#784981','#f5825d','#ffdb7a'),sun(289,102,1.7),
    repeat(13,i=>r(93+i*101%319,45+i*17%86,16+i*7%49,i%2?2:3,'#ffd28a77')),
    at(214,69,birds),stamp(183,48,.72,birds),
    p('M0 113H91V91H121V102H139V124H152V119H164V96H187V101H198V130H213V115H239V128H256V137H280V130H319V113H331V97H343V91H362V117H384V111H480V175H0Z','#ca6554'),
    cliff,at(480,6,'<g transform="scale(-1 1)">'+cliff+'</g>'),
    r(0,157,480,83,'#72314a'),
    p('M133 160H151V148H189V153H201V146H213V140H225V145H247V151H259V147H283V141H300V139H314V152H335V166H133Z','#e9733f'),
    p('M267 150H309V154H286V158H251V163H287V168H308V177H269V181H231V189H302V202H190V183H206V178H235V174H278V170H232V165H219V158H261V154H267Z','#ffba57'),
    r(273,151,23,2,cream),r(241,165,35,2,'#ffdc79'),r(233,179,25,2,'#ffdc79'),
    at(0,67,tree),at(480,56,'<g transform="scale(-1 1)">'+tree+'</g>'),
    p('M0 166H73V184H124V197H182V202H237V208H281V199H334V190H382V183H435V164H480V240H0Z','#522d44'),
    '<g opacity=".57">'+repeat(20,i=>stamp(i<10?i*18:283+(i-10)*21,176+i*11%21,1.1+i%4*.25,crown))+'</g>',
    r(0,211,480,29,'#963d35'),r(0,219,480,21,'#db612c'),r(0,230,480,10,'#f69839'),
    repeat(72,i=>r(i*113%480,213+i*17%24,2+i%6,2,i%3?'#ef852a':'#ffcc51')),
    repeat(17,i=>stamp(i*91%474,80+i*97%154,.48+i%3*.16,mapleLeaf)));
}
// A temporary clearing for the existing playfield. Keep the same coordinates,
// door, collision map and custom wallpaper throughout the excursion.
export function woodlandArt(place='pine') {
  if (place==='creek') return creekArt();
  if (place==='maple') return mapleArt();
  const parts=[];
  const scatter=(n,draw)=>{ for (let i=0;i<n;i++) parts.push(draw(i)); };
  const row=(y,w,h,fill)=>r(0,y,w,h,fill);
  parts.push('<defs><linearGradient id="cabin-evening" x2="0" y2="1"><stop stop-color="#131836"/><stop offset=".58" stop-color="#484883"/><stop offset=".86" stop-color="#a36898"/><stop offset="1" stop-color="#ffc694"/></linearGradient></defs>',
    row(0,480,153,'url(#cabin-evening)'));
  scatter(72,i=>r((i*139)%479,8+(i*i*13+5*i)%106,i%9?1:2,1,i%4?'#c7c2ec':'#ffdfa1'));
  scatter(8,i=>at(48+i*57,28+(17*i)%58,r(-2,0,5,1,cream)+r(0,-2,1,5,cream)));
  parts.push(at(357,63,p('M-6 -14H3V-12H-1V-9H-4V-5H-6V1H-4V5H0V7H6V5H10V2H12V7H10V10H7V12H3V14H-6V12H-10V9H-13V5H-15V-5H-13V-9H-10V-12H-6Z','#fff3ba')));
  for (const [x,y] of [[49,76],[128,105],[306,96],[377,83]]) {
    parts.push(at(x,y,p('M0 6H12V3H21V0H34V3H42V5H54V7H0Z M13 10H35V11H13Z','#c8acdc46')));
  }
  // Stair-stepped ridges and a lake with narrow strips of reflected light.
  for (const [base,amp,fill] of [[115,14,'#655281'],[127,12,'#414473'],[142,8,'#2a395d']]) {
    scatter(120,i=>{
      const y=base+Math.round(amp*(.64*Math.sin(i*.16+base)+.32*Math.sin(i*.38+base)+.12*Math.cos(i*1.1)));
      return r(i*4,y,4,154-y,fill);
    });
  }
  parts.push(row(151,480,40,'#59699e'),row(153,480,2,'#b28aaf'));
  scatter(70,i=>r((i*163)%480,155+(i*7)%29,3+i%20,1,i%2?'#a887ae':'#454e82'));
  const fir=(x,y,size,c,d)=>`<g transform="translate(${x} ${y}) scale(${size})">`+
    r(-2,-21,4,21,c)+p('M-1 -49H1V-44H3V-39H5V-35H7V-32H4V-29H7V-26H9V-23H11V-20H6V-17H9V-14H12V-11H15V-8H-15V-11H-12V-14H-9V-17H-6V-20H-11V-23H-9V-26H-7V-29H-4V-32H-7V-35H-5V-39H-3V-44H-1Z',c)+
    p('M2 -38H5V-35H7V-33H2ZM5 -26H9V-23H11V-21H5ZM4 -14H12V-11H15V-9H4Z',d)+'</g>';
  scatter(51,i=>fir(i*10,153,.2+(i*31%16)*.025,'#293959','#364c68'));
  for (const side of [0,1]) {
    scatter(12,i=>fir(side ? 480-i*14:i*14,184,1.9-i*.12+(i*7%5)*.12,'#1b354e','#245168'));
    scatter(5,i=>fir(side ? 480-i*17:i*17,207,3.5-i*.44+(i%2)*.5,'#102636','#1a414d'));
  }
  parts.push(row(183,480,57,'#143446'));
  scatter(97,i=>r(i*5,174+(i*19)%12,6,14,i%3?'#17414a':'#1d4952'));
  scatter(44,i=>r((i*103)%480,160+(i*i+13*i)%52,1+(i%2),1+(i%2),i%2?'#ffd286':'#9adebd'));
  parts.push(row(225,480,15,'#215448'),row(231,480,9,'#326853'),row(238,480,2,'#609158'));
  scatter(90,i=>r((i*143)%480,222+(i*17)%15,1+i%3,4,i%2?'#36765a':'#579462'));
  return panorama(...parts);
}
