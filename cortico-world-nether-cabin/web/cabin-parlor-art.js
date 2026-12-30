// Local pixel furniture. Every sprite shares a 120 × 100 baseline, including the previews.
const ink='#321f31', bark='#66323a', oak='#a44c31', amber='#e48742', gold='#ffc354', cream='#fff1bc';
const r=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const p=(d,c)=>`<path d="${d}" fill="${c}"/>`;
const group=(css,art)=>`<g class="${css}">${art}</g>`;
const at=(x,y,art)=>`<g transform="translate(${x} ${y})">${art}</g>`;
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const frame=art=>`<svg xmlns="http://www.w3.org/2000/svg" class="cabin-parlor-art" viewBox="0 0 120 100" width="100%" height="100%" aria-hidden="true" shape-rendering="crispEdges">${art}</svg>`;

// Clip the moving scenery using a nested viewport. Repeated TVs need no shared document IDs.
const pine=p('M5 0H7V4H9V7H11V9H9V11H11V13H13V16H8V19H5V16H0V13H2V11H4V9H2V7H4V4H5Z','currentColor');
const forest=(xs,top,color)=>`<g color="${color}">${xs.map((x,i)=>at(x,top+(i%3)*3,pine)).join('')}</g>`;
const sunset=r(0,0,70,26,'#b75da0')+r(0,7,70,14,'#fa806f')+r(0,16,70,10,'#ffae58')+
  p('M38 23V16H40V12H43V10H50V12H53V16H55V23Z','#fff6a8')+
  group('parlor-cloud',p('M1 10H5V8H10V6H17V8H21V10H27V12H1ZM40 4H43V2H53V4H59V6H40Z','#ffd0ac'))+
  p('M0 14H7V16H14V19H18V21H35V24H0ZM53 21H58V18H62V15H70V24H53Z','#7d497b')+
  r(0,24,70,18,'#5669ae')+r(0,24,70,3,'#f08088')+r(0,27,70,4,'#bb6297')+
  p('M37 24H56V26H37ZM41 28H52V30H41ZM38 33H48V34H38ZM46 37H54V38H46Z','#ffe886')+
  group('parlor-shimmer',p('M3 26H16V27H3ZM7 36H23V38H7ZM31 39H43V40H31ZM53 31H66V33H53Z','#ffbb91'))+
  group('parlor-boat',p('M21 14H23V30H32V32H30V34H15V32H13V30H21Z','#312248')+
    p('M20 17V28H13V26H15V23H17V20H19V17ZM24 20H26V23H28V26H30V28H24Z',cream)+r(23,14,5,2,'#dd3951'));

const firefly=(x,y)=>at(x,y,p('M1-1H3V1H5V3H3V5H1V3H-1V1H1Z','#61d794')+r(1,1,2,2,'#fff783'));
const grove=r(0,0,70,42,'#283272')+r(0,10,70,24,'#286092')+r(0,17,70,20,'#278b97')+
  p('M32 6H35V4H41V6H44V14H41V16H35V14H32Z','#fff6bd')+
  forest([6,15,24,36,45,53],13,'#1a586f')+r(0,31,70,11,'#123349')+
  p('M29 29H42V31H37V33H44V35H38V37H46V42H20V39H29V37H33V35H27V33H32V31H29Z','#4daca2')+
  forest([-6,3,12,47,56,64],17,'#162846')+
  group('parlor-flies',firefly(13,10)+firefly(29,24)+firefly(49,31)+firefly(59,17))+
  group('parlor-flies parlor-late',firefly(7,32)+firefly(20,35)+firefly(44,20)+firefly(52,6));

const carriage=r(0,1,15,10,'#9a293e')+r(0,0,15,2,'#ffdcc3')+r(0,8,15,1,gold)+
  repeat(3,i=>r(2+i*4,3,3,4,cream))+r(2,11,3,2,ink)+r(10,11,3,2,ink);
const train=r(0,0,70,42,'#353981')+r(0,12,70,22,'#6877bd')+
  p('M0 18H8V14H12V10H16V7H20V11H24V15H29V17H36V14H42V9H48V5H52V8H56V12H60V15H70V26H0Z','#a2c9e6')+
  p('M12 10H16V7H20V11H24V14H18V12H14V15H10V14H12ZM42 9H48V5H52V8H56V12H50V10H48V13H42Z','#fcfafe')+
  forest([-2,9,18,37,46,60],14,'#303961')+r(0,33,70,9,'#ccecff')+r(0,34,70,2,'#646eac')+
  group('parlor-train',at(-6,20,carriage)+at(10,20,carriage)+at(26,20,carriage)+
    p('M41 31V24H45V20H43V18H50V20H48V24H52V28H55V31Z',ink)+r(52,25,3,3,cream)+r(44,31,6,2,ink)+
    group('parlor-steam',r(40,13,6,3,'#fff')+r(34,10,7,3,'#dee6ff')+r(28,7,5,2,'#dee6ff')))+
  group('parlor-snow',repeat(24,i=>r((i*19+7)%69,(i*13)%46-8,1+i%2,2,'#fff')));

const dial=p('M3 0H9V2H11V10H9V12H3V10H1V2H3Z',ink)+r(3,2,6,8,amber)+r(2,3,8,5,gold)+
  r(3,2,4,2,cream)+r(4,6,3,2,bark)+r(6,4,2,2,bark);
const antenna=p('M50 19H56V16H52V13H48V10H44V7H40V4H46V7H50V10H54V13H58V16H62V13H66V10H70V7H74V4H80V7H76V10H72V13H68V16H64V19H70V24H50Z',ink)+
  r(38,1,6,6,ink)+r(39,2,4,3,'#9eb0c4')+r(76,1,6,6,ink)+r(77,2,4,3,'#9eb0c4')+r(53,20,14,2,amber);
const cabinet=r(7,73,106,21,ink)+r(12,92,11,8,ink)+r(97,92,11,8,ink)+r(14,94,7,4,oak)+r(99,94,7,4,oak)+
  r(4,77,112,6,ink)+r(6,78,108,3,amber)+r(6,78,108,1,gold)+r(9,83,102,9,oak)+r(14,83,44,8,ink)+
  r(17,84,6,7,'#e1564a')+r(24,85,5,6,'#87c69d')+r(30,83,5,8,gold)+r(36,86,8,5,'#658eba')+
  r(62,83,45,8,bark)+r(63,84,43,6,'#bf6841')+r(80,85,10,3,bark)+r(80,85,10,2,gold);
function tv(screen) {
  return frame(cabinet+antenna+
    p('M13 21H107V24H111V73H108V78H12V73H9V24H13Z',ink)+
    p('M15 23H105V26H109V71H105V75H15V71H11V26H15Z',oak)+
    r(13,26,94,45,amber)+r(15,23,90,3,gold)+r(16,24,44,1,cream)+r(14,27,78,45,bark)+
    r(16,28,74,44,ink)+`<svg x="18" y="29" width="70" height="42" overflow="hidden">${screen}</svg>`+
    p('M18 29H23V31H20V34H18ZM83 29H88V34H86V31H83ZM18 66H20V69H23V71H18ZM86 66H88V71H83V69H86Z',ink)+
    r(93,27,13,45,bark)+at(93,29,dial)+at(93,42,dial)+repeat(4,i=>r(95,56+3*i,9,2,ink))+r(95,69,4,2,'#c5fa81'));
}

// Only the label and its glints rotate, in the same projection as the vinyl.
const deck=p('M15 30H104V35H107V43H110V51H113V59H116V88H109V93H103V100H91V93H29V100H17V93H11V88H4V59H7V51H10V43H13V35H15Z',ink)+
  p('M18 33H102V37H105V46H108V54H111V60H9V54H12V46H15V37H18Z',amber)+
  r(19,33,82,2,gold)+r(7,60,106,27,oak)+r(7,60,106,3,gold)+r(11,64,98,3,bark)+r(12,87,96,3,bark)+
  r(19,93,8,5,oak)+r(93,93,8,5,oak)+r(12,68,54,17,ink)+repeat(12,i=>r(14+i*4,69,2,14,'#be6845'))+
  r(70,68,21,14,bark)+r(72,70,17,10,ink)+group('parlor-level',repeat(4,i=>r(73+i*4,76-i*2,3,3+i*2,'#8aedab')))+
  at(95,69,dial)+r(15,54,8,4,ink)+r(16,54,6,2,'#ff5d4f')+r(26,55,5,2,cream);
const disc=p('M-12-32H12V-30H19V-27H23V-23H28V-18H31V-11H34V11H31V18H28V23H23V27H19V30H12V32H-12V30H-19V27H-23V23H-28V18H-31V11H-34V-11H-31V-18H-28V-23H-23V-27H-19V-30H-12Z',ink)+
  p('M-11-28H11V-26H19V-22H23V-18H27V-10H30V10H27V18H23V22H19V26H11V28H-11V26H-19V22H-23V18H-27V10H-30V-10H-27V-18H-23V-22H-19V-26H-11Z','#282744')+
  p('M-28-8V-14H-26V-19H-22V-23H-18V-26H-12L-6-11L-12-4ZM12 4L28 8V14H26V19H22V23H18V26H12L6 11Z','#645b80')+
  p('M-26-11V-14H-24V-17H-22L-11-9L-12-7ZM12 7L26 11V14H24V17H22L11 9Z','#b9accb');
const arm=p('M89 27H99V30H102V39H99V42H93V48H89V52H85V56H70V46H81V44H85V40H88V38H86V30H89Z',ink)+
  r(89,30,10,9,amber)+r(91,30,6,7,gold)+r(91,30,3,3,cream)+
  p('M91 34H96V39H92V44H88V48H84V52H78V48H82V45H86V41H90V37H91Z','#ffd98b')+r(72,48,9,6,'#b4e6ee')+r(72,48,3,4,'#fff');
function note(x,y,delay,color) {
  return at(x,y,group('parlor-note '+delay,p('M4 0H12V6H8V13H6V15H0V8H4Z',ink)+
    p('M5 1H11V5H7V12H5V14H1V9H5Z',color)+r(2,10,2,1,cream)));
}
function record(label) {
  const spin=group('parlor-spin',p('M-5-11H5V-9H9V-5H11V5H9V9H5V11H-5V9H-9V5H-11V-5H-9V-9H-5Z',label)+
    r(-3,-9,7,3,cream)+r(-3,6,4,2,ink)+r(-2,-2,4,4,cream)+r(-19,-14,4,3,'#eee8ff')+r(18,12,4,3,'#eee8ff'));
  return frame(deck+at(52,39,`<g transform="scale(1 .64)">${disc+spin}</g>`)+arm+
    note(14,13,'',gold)+note(60,4,'parlor-late',label)+note(92,10,'parlor-beat','#85efe0'));
}

const table=p('M6 56H114V61H119V76H112V95H101V79H97V100H84V80H36V100H23V79H19V95H8V76H1V61H6Z',ink)+
  r(4,63,112,10,oak)+r(7,58,106,10,'#f3a14e')+r(4,63,112,3,gold)+r(9,69,80,2,amber)+r(94,69,17,2,amber)+
  r(11,76,5,16,bark)+r(104,76,5,16,bark)+r(26,76,7,21,oak)+r(87,76,7,21,oak)+
  r(26,78,3,13,amber)+r(87,78,3,13,amber)+r(26,95,7,2,gold)+r(87,95,7,2,gold);
function bowl(x,color,glint) {
  return at(x,43,p('M3 5H16V7H19V16H16V20H3V16H0V7H3Z',ink)+
    r(2,8,15,7,bark)+r(4,15,11,3,oak)+r(2,10,15,2,amber)+r(3,11,6,1,gold)+
    repeat(3,i=>r(2+i*5,6,4,3,color)+r(3+i*5,6,2,1,glint))+
    repeat(2,i=>r(4+i*6,2,6,4,ink)+r(5+i*6,3,4,3,color)+r(6+i*6,3,2,1,glint)));
}
const maple=r(21,4,78,62,ink)+r(23,6,74,58,oak)+r(23,6,74,55,'#ffc968')+r(24,7,72,2,'#ffe799')+
  group('parlor-grid',repeat(11,i=>r(30+6*i,9,1,51,'#a76534')+r(30,9+i*5,61,1,'#a76534')))+
  repeat(4,i=>r(i%2?77:41,i<2?18:48,3,3,bark))+r(59,33,3,3,bark);
const rack=r(22,2,76,63,ink)+r(24,4,72,57,'#247fa2')+r(26,5,68,2,'#70e3e4')+
  r(24,60,72,3,'#184565')+r(22,57,4,8,ink)+r(94,57,4,8,ink);
const examples={
  gomoku:[[47,1],[48,2],[58,1],[59,1],[60,2],[69,2],[70,1],[71,1],[72,2],[81,2],[83,1]],
  four:[[16,1],[22,2],[23,2],[25,1],[29,1],[30,2],[31,1],[32,2],[33,1],[35,1],[36,2],[37,1],[38,2],[39,2],[40,1],[41,2]],
};
function stone(four,side) {
  if (four) return r(-3,-3,6,7,ink)+r(-4,-2,8,5,ink)+
    (side?r(-2,-3,4,6,side===1?'#ff504d':gold)+r(-3,-2,6,4,side===1?'#ff504d':gold)+r(-2,-2,3,1,cream):'');
  if (!side) return '';
  const c=side===1?'#19172b':'#fffdf7';
  return r(-1,-2,3,5,c)+r(-2,-1,5,3,c)+r(-1,2,3,1,side===1?ink:'#d2ac8e')+r(-1,-1,2,1,side===1?'#7a7899':'#fff');
}
export function chipPosition(kind,index) {
  const four=kind==='four', cols=four?7:11;
  return {x:30+(index%cols)*(four?10:6),y:(four?11:9)+Math.floor(index/cols)*(four?9:5)};
}
function chess(kind,board,firstRight) {
  const four=kind==='four', cols=four?7:11, rows=four?6:11;
  const preview=!board && new Map(examples[kind]);
  const chips=repeat(cols*rows,i=>{
    const value=preview ? preview.get(i) : board.cells?.[i];
    const side=value===1 || value===2 ? value : 0;
    if (!four && !side) return '';
    const {x,y}=chipPosition(kind,i);
    const unit=four?9:5;
    let chip=stone(four,side);
    if (side && Array.isArray(board?.line) && board.line.includes(i)) {
      const edge=four?-4:-2;
      chip+=r(edge,edge,unit,1,'#71ffac')+r(edge,edge+unit-1,unit,1,'#71ffac')+
        r(edge,edge,1,unit,'#71ffac')+r(edge+unit-1,edge,1,unit,'#71ffac');
    }
    if (side && i===board?.last) chip=group('parlor-drop',chip+r(-1,-1,3,3,four?'#301e4a':'#f23b4a'));
    return at(x,y,chip);
  });
  return frame(table+(four?rack:maple)+chips+bowl(firstRight?99:2,four?'#ff504d':'#28233b',four?cream:'#9189ae')+
    bowl(firstRight?2:99,four?gold:'#fff6e0','#fff'));
}

const tvs=[sunset,grove,train].map(tv);
const records=['#ff5961','#61dac2','#bc82ff'].map(record);
const cart=(edge,art)=>frame(r(6,10,108,79,ink)+r(10,6,100,87,ink)+
  r(10,10,100,77,edge)+r(14,12,92,4,cream)+r(14,19,92,55,ink)+r(14,77,92,9,ink)+
  r(19,79,32,3,edge)+r(88,79,5,5,gold)+r(97,79,5,5,'#f86751')+at(17,22,art));
const lantern=(x,y,col)=>at(x,y,r(-2,-3,4,23,bark)+r(-5,0,10,14,col)+r(-7,3,14,8,col)+r(-2,1,4,12,cream));
const carts=new Map([
  ['snowball',cart('#7eaeff',r(0,0,86,49,'#4465b3')+r(0,25,86,24,'#9bdaf7')+
    p('M0 36H9V31H26V37H62V32H76V29H86V49H0Z','#d9f6ff')+
    r(10,12,32,3,cream)+r(18,21,29,3,'#94dbff')+
    p('M45 5H61V10H67V16H71V27H66V33H60V37H44V33H38V27H34V16H39V10H45Z',ink)+
    r(45,8,15,26,'#b9dfff')+r(37,16,31,11,'#b9dfff')+r(41,12,23,18,'#fff')+r(47,8,12,5,'#fff')+firefly(75,5)+firefly(8,24))],
  ['fishing',cart('#40c5cb',r(0,0,86,49,'#193f69')+r(0,18,86,31,'#187f99')+r(0,34,86,15,'#1daaaa')+
    r(57,0,2,24,cream)+r(57,12,2,9,'#eb5656')+r(51,22,8,3,cream)+
    p('M14 14H19V18H26V22H32V16H37V13H49V16H55V21H60V31H54V36H33V32H26V36H20V40H14Z',ink)+
    r(17,21,9,12,'#ff8755')+r(24,24,10,5,gold)+r(32,19,22,14,gold)+r(38,16,10,4,gold)+r(37,26,8,5,'#ff8755')+r(47,21,4,5,ink)+firefly(9,6)+firefly(69,28))],
  ['bakery',cart('#fa9264',r(0,0,86,49,'#ffcb84')+repeat(9,i=>r(i*10,0,6,9,'#f5615d'))+
    r(0,35,86,14,'#e97963')+r(21,18,44,24,ink)+r(24,21,38,18,'#ffa138')+r(24,29,38,5,'#ed4661')+
    r(22,20,42,5,cream)+r(27,17,32,5,cream)+r(36,9,14,10,'#e33e51')+r(41,6,6,6,'#459848')+
    r(17,39,52,4,cream)+firefly(11,25)+firefly(70,17))],
  ['paint',cart('#b685f0',r(0,0,86,49,'#442569')+r(0,17,86,32,'#724698')+r(0,32,86,17,'#412164')+
    repeat(10,i=>r(2+i%5*17,25+Math.floor(i/5)*12,14,9,[gold,'#77f5d4','#fe786e'][i%3]))+
    p('M39 4H47V10H51V14H60V20H55V25H51V33H46V29H40V33H35V25H31V20H26V14H35V10H39Z',cream)+
    r(36,16,14,10,gold)+r(38,16,3,6,ink)+r(46,16,3,6,ink)+firefly(9,6)+firefly(68,10))],
  ['shuffle',cart('#ebbe67',r(0,0,86,49,'#472a51')+r(0,29,86,20,'#814175')+r(21,6,44,37,ink)+
    r(24,9,38,31,'#a65373')+r(28,6,31,37,'#a65373')+
    p('M35 12H51V15H55V23H51V26H46V30H40V23H45V20H49V17H37V21H31V15H35Z',gold)+r(40,34,6,5,cream)+
    firefly(9,9)+firefly(69,28)+firefly(12,35)+firefly(71,8))],
  ['volley',cart('#f98454',r(0,0,86,49,'#b96ca2')+r(0,15,86,34,'#ff9774')+r(0,31,86,18,'#ffc47a')+
    r(0,41,86,8,'#914865')+r(54,25,5,19,ink)+r(53,24,7,4,cream)+r(54,30,5,5,'#f84441')+
    at(28,19,p('M-5-14H5V-11H10V-6H14V6H10V11H5V14H-5V11H-10V6H-14V-6H-10V-11H-5Z',ink)+
      r(-6,-10,12,21,gold)+r(-10,-6,21,13,gold)+p('M-10-4H-3V-9H2V-3H8V4H2V1H-6V3H-10Z','#e35045')+r(-5,-8,4,4,cream)))],
  ['bridge',cart('#52cabb',r(0,0,86,49,'#242958')+r(0,16,86,33,'#405689')+r(0,31,86,18,'#3a9197')+
    r(0,26,86,4,bark)+r(0,45,86,4,bark)+lantern(25,8,gold)+lantern(60,27,'#76fadd')+
    firefly(68,5)+firefly(49,10)+firefly(10,35)+firefly(38,34))],
  ['berries',cart('#9bc754',r(0,0,86,49,'#75d7ca')+r(0,24,86,25,'#bce16c')+r(0,36,86,13,'#679542')+
    p('M27 15H59V29H54V35H49V41H37V35H32V29H27Z',ink)+
    p('M30 17H56V27H51V33H46V38H40V33H35V27H30Z','#f54b54')+r(35,10,17,8,'#27843d')+r(40,5,6,9,'#36713a')+
    r(35,20,3,4,cream)+r(42,27,3,4,gold)+r(49,22,3,4,cream)+firefly(67,15)+firefly(15,25))],
]);
export function parlorArt(kind,board=null,variant=0,firstRight=false) {
  const index=variant===1 || variant===2 ? variant : 0;
  if (kind==='tv') return tvs[index];
  if (kind==='record') return records[index];
  if (kind==='gomoku' || kind==='four') return chess(kind,board,firstRight);
  return carts.get(kind) || '';
}
