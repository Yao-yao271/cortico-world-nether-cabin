// Local games use flat, row-major cell indices. Both seats share one turn counter.
const axes = [[1,0],[0,1],[1,1],[1,-1]];

function rules(cols,rows,need) {
  const lines = [];
  for (let i=0;i<cols*rows;i++) {
    for (const [dx,dy] of axes) {
      const x=i%cols+dx*(need-1), y=Math.floor(i/cols)+dy*(need-1);
      if (x<0 || x>=cols || y<0 || y>=rows) continue;
      lines.push(Array.from({length:need},(_,n)=>i+n*(dx+dy*cols)));
    }
  }
  return {cols,rows,need,lines};
}

const games = {gomoku:rules(11,11,5),four:rules(7,6,4)};

export function createBoard(kind='gomoku') {
  if (typeof kind!=='string' || !Object.hasOwn(games,kind)) throw new RangeError('Unknown cabin game');
  const {cols,rows}=games[kind];
  return {kind,cols,rows,cells:Array(cols*rows).fill(0),turn:1,ply:0,last:-1,winner:0,line:[]};
}

export function playMove(board,index,side=board.turn,expectedPly=board.ply) {
  const {kind,cols,cells}=board;
  if (board.winner || side!==board.turn || expectedPly!==board.ply ||
      !Number.isInteger(index) || index<0 || index>=cells.length) return false;
  if (kind==='four') {
    index%=cols;
    while (index+cols<cells.length && !cells[index+cols]) index+=cols;
  }
  if (cells[index]) return false;
  cells[index]=side;
  board.ply++;
  board.last=index;
  // A long run in freestyle Gomoku also contains a winning five.
  const line=games[kind].lines.find(path=>path.includes(index) && path.every(i=>cells[i]===side));
  if (line) {
    board.winner=side;
    board.line=line.slice();
  } else if (board.ply===cells.length) board.winner=-1;
  else board.turn=3-side;
  return true;
}

// Score open lines for each seat without changing the shared board. An immediate
// finish or block always outranks all positional weights, including random ties.
export function chooseMove(board,random=Math.random) {
  if (board.winner) return -1;
  const {kind,cols,rows,cells,turn}=board;
  const {lines,need}=games[kind];
  const gravity=kind==='four';
  const own=Array(cells.length).fill(0), rival=Array(cells.length).fill(0);
  for (const path of lines) {
    let mine=0, theirs=0;
    for (const i of path) {
      if (cells[i]===turn) mine++;
      else if (cells[i]) theirs++;
    }
    if ((!mine && !theirs) || (mine && theirs)) continue;
    const count=mine || theirs, scores=mine ? own : rival;
    const weight=count===need-1 ? Infinity : (gravity ? 6 : 3)**(count-1);
    for (const i of path) if (!cells[i]) scores[i]+=weight;
  }

  let pick=-1, bestRank=-1, bestScore=-1;
  // First seat pushes its own lines. The second leans more towards disruption.
  const defense=turn===1 ? .6 : .75;
  for (let i=0;i<cells.length;i++) {
    if (cells[i] || (gravity && i+cols<cells.length && !cells[i+cols])) continue;
    // Avoid supporting a winning disc immediately above our own.
    const rank=own[i]===Infinity ? 3 : rival[i]===Infinity ? 2 :
      gravity && rival[i-cols]===Infinity ? 0 : 1;
    if (rank<bestRank) continue;
    const dx=Math.abs(i%cols-(cols-1)/2);
    const dy=gravity ? 0 : Math.abs(Math.floor(i/cols)-(rows-1)/2);
    const score=rank>=2 ? random() : (own[i]+defense*rival[i]+3/(3+dx+dy))*(1+.8*random());
    if (rank>bestRank || score>bestScore) {
      pick=i;
      bestScore=score;
      bestRank=rank;
    }
  }
  return pick;
}
