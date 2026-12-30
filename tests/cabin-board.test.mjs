import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, playMove, chooseMove } from '../cortico-world-nether-cabin/web/cabin-board.js';

function replay(kind,indices) {
  const board=createBoard(kind);
  for (const index of indices) assert.ok(playMove(board,index), 'move '+index+' at ply '+board.ply);
  return board;
}

function unchanged(board,move) {
  const before=structuredClone(board);
  assert.equal(move(),false);
  assert.deepEqual(board,before);
}

test('a move must match the game, cell, seat and current ply',()=>{
  for (const invalid of ['chess','constructor',null,[],0]) assert.throws(()=>createBoard(invalid),RangeError);
  for (const kind of ['gomoku','four']) {
    const board=createBoard(kind);
    const length=kind==='gomoku' ? 121 : 42;
    assert.deepEqual(board.cells,Array(length).fill(0));
    assert.deepEqual([board.turn,board.ply,board.last,board.winner,board.line],[1,0,-1,0,[]]);
    for (const i of [-1,length,0.5,NaN,'2',null,undefined]) unchanged(board,()=>playMove(board,i));
    unchanged(board,()=>playMove(board,0,2));
    assert.ok(playMove(board,0,1,0));
    assert.equal(board.last,kind==='gomoku' ? 0 : 35);
    assert.ok(playMove(board,1,2,1));
    unchanged(board,()=>playMove(board,2,1,0));
    unchanged(board,()=>playMove(board,2,1,3));
    if (kind==='gomoku') unchanged(board,()=>playMove(board,0));
  }
});

test('freestyle Gomoku recognizes both diagonals, rows, columns and overlines without edge wrap',()=>{
  for (const step of [1,11,12,10]) {
    const line=Array.from({length:5},(_,n)=>6+n*step);
    const board=replay('gomoku',line.flatMap((i,k)=>k===4 ? [i] : [i,99+2*k]));
    assert.equal(board.winner,1);
    assert.deepEqual(board.line,step===10 ? line.toReversed() : line);
    assert.equal(board.ply,9);
    assert.equal(chooseMove(board),-1);
    unchanged(board,()=>playMove(board,9));
  }
  const long=replay('gomoku',[0,99,1,101,2,103,4,105,5,107,3]);
  assert.equal(long.winner,1);
  assert.ok(long.line.includes(3));
  const split=replay('gomoku',[9,99,10,101,11,103,12,105,13]);
  assert.equal(split.winner,0);
});

test('four discs land in the lowest open row and all four winning directions end the game',()=>{
  const full=replay('four',[35,0,7,0,21,0]);
  assert.equal(full.last,0);
  unchanged(full,()=>playMove(full,35));
  const diagonal=[0,1,1,2,3,2,2,3,4,3,3];
  for (const [moves,line] of [
    [[0,0,1,1,2,2,3],[35,36,37,38]],
    [[0,1,0,1,0,1,0],[14,21,28,35]],
    [diagonal,[35,29,23,17]],
    [diagonal.map(n=>6-n),[17,25,33,41]],
  ]) {
    const board=replay('four',moves);
    assert.equal(board.winner,1);
    assert.deepEqual(board.line,line);
    unchanged(board,()=>playMove(board,4));
  }
});

test('a full board without a line is a draw',()=>{
  // Pair stripes, alternating on each row, prevent four in every direction.
  const column=c=>Array(6).fill(c);
  const board=replay('four',[...column(0),...column(1),...column(4),5,
    ...column(2),...column(3),...column(6),...Array(5).fill(5)]);
  assert.equal(board.ply,42);
  assert.equal(board.winner,-1);
  assert.deepEqual(board.line,[]);
  assert.equal(chooseMove(board),-1);
  unchanged(board,()=>playMove(board,0));
});

test('autoplay finishes before blocking, defends an immediate loss and avoids supporting a rival win',()=>{
  for (const [kind,moves,expected] of [
    ['gomoku',[0,11,1,12,2,13,3,14],4],
    ['gomoku',[0,11,1,12,2,13,3],4],
    ['gomoku',[0,11,1,12,3,13,4],2],
    ['four',[0,1,0,1,0,1],14],
    ['four',[0,1,0,1,0],14],
    ['four',[0,6,1,6,2],38],
  ]) {
    const board=replay(kind,moves), before=structuredClone(board);
    for (const n of [0,.5,.999]) assert.equal(chooseMove(board,()=>n),expected);
    assert.deepEqual(board,before);
  }
  const trap=replay('four',[0,0,6,1,5,1,2,2]);
  for (const n of [0,.5,.999]) assert.notEqual(chooseMove(trap,()=>n),38);
  assert.ok(playMove(trap,38));
  assert.equal(chooseMove(trap),31);
  assert.ok(playMove(trap,31));
  assert.equal(trap.winner,2);
});

test('both seats play varied complete games with a bounded number of moves',t=>{
  for (const kind of ['gomoku','four']) {
    let seed=42,total=0;
    const roll=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const starts=new Set(), winners=new Set();
    const start=performance.now();
    for (let g=0;g<40;g++) {
      const b=createBoard(kind);
      while (!b.winner) {
        assert.ok(b.ply<b.cells.length);
        assert.equal(b.turn,b.ply%2+1);
        const index=chooseMove(b,roll);
        assert.ok(playMove(b,index));
        assert.equal(b.last,index);
        if (b.ply===1) starts.add(index);
      }
      total+=b.ply;
      winners.add(b.winner);
      if (b.winner===-1) assert.equal(b.ply,b.cells.length);
      else {
        assert.equal(b.line.length,kind==='gomoku' ? 5 : 4);
        assert.ok(b.line.includes(b.last));
        assert.ok(b.line.every(i=>b.cells[i]===b.winner));
      }
    }
    t.diagnostic(kind+': 40 games, '+total+' plies in '+Math.round(performance.now()-start)+' ms');
    assert.ok(starts.size>1);
    assert.ok(winners.has(1) && winners.has(2));
  }
});
