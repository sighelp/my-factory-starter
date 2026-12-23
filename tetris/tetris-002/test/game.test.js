'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Game = require('../src/game');

// A random value near 1 leaves the bag in its original order: I, O, T, …
const orderedGame = () => new Game(() => 0.999);

function countCells(board) {
  return board.flat().filter(Boolean).length;
}

test('each bag spawns all seven tetrominoes centered at the top', () => {
  const game = new Game(() => 0);
  for (let round = 0; round < 2; round++) {
    const seen = new Set();
    for (let i = 0; i < 7; i++) {
      const { shape, x, y } = game.piece;
      assert.equal(countCells(shape), 4);
      assert.equal(x, Math.floor((10 - shape[0].length) / 2));
      assert.equal(y, 0);
      assert.equal(game.over, false);
      seen.add(JSON.stringify(shape));
      game.spawn();
    }
    assert.equal(seen.size, 7);
  }
});

test('movement stops at walls and the stack; gravity locks on contact', () => {
  const game = orderedGame();
  assert.equal(game.move(0, -1), false);
  for (let i = 0; i < 3; i++) assert.equal(game.move(-1, 0), true);
  assert.equal(game.move(-1, 0), false);
  for (let i = 0; i < 6; i++) assert.equal(game.move(1, 0), true);
  assert.equal(game.move(1, 0), false);
  game.step();
  assert.equal(game.piece.y, 1);
  assert.equal(countCells(game.board), 0);

  game.board[1][5] = 1;
  game.board[2][6] = 1;
  assert.equal(game.move(-1, 0), false);
  game.step();
  assert.deepEqual(game.board[1].slice(5), [1, 1, 1, 1, 1]);
  assert.deepEqual(game.piece.shape, [[1, 1], [1, 1]]);
  assert.equal(game.piece.y, 0);
  assert.equal(game.score, 0);
});

test('rotation turns clockwise, kicks away from the wall, and respects the floor', () => {
  const game = orderedGame();
  game.spawn();
  game.spawn();
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.piece.shape, [[1, 0], [1, 1], [1, 0]]);
  while (game.move(1, 0)) continue;
  assert.equal(game.piece.x, 8);
  assert.equal(game.rotate(), true);
  assert.equal(game.piece.x, 7);
  assert.deepEqual(game.piece.shape, [[1, 1, 1], [0, 1, 0]]);
  while (game.move(0, 1)) continue;
  const grounded = game.piece;
  assert.equal(game.rotate(), false);
  assert.equal(game.piece, grounded);
});

for (const [lines, points] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
  test(`hard drop clears ${lines} line(s) and awards ${points} points`, () => {
    const game = orderedGame();
    assert.equal(game.rotate(), true);
    const { x } = game.piece;
    for (let y = 20 - lines; y < 20; y++) {
      game.board[y].fill(1);
      game.board[y][x] = 0;
    }
    game.board[14][0] = 1;

    game.drop();

    assert.equal(game.score, points);
    assert.equal(game.board.length, 20);
    assert.equal(game.board[14 + lines][0], 1);
    assert.equal(countCells(game.board), 5 - lines);
    for (let y = 16 + lines; y < 20; y++) assert.equal(game.board[y][x], 1);
    assert.equal(game.piece.y, 0);
    assert.equal(game.over, false);
  });
}

test('view overlays the falling piece without changing the board', () => {
  const game = orderedGame();
  const view = game.view();
  assert.equal(countCells(view), 4);
  assert.equal(countCells(game.board), 0);
  view[19][0] = 1;
  assert.equal(game.board[19][0], 0);
});

test('a blocked spawn ends play without overlaying or locking the new piece', () => {
  const game = orderedGame();
  for (let i = 0; i < 3; i++) assert.equal(game.move(-1, 0), true);
  game.board[0][4] = 1;
  game.drop();
  assert.equal(game.over, true);
  assert.equal(countCells(game.board), 5);
  assert.deepEqual(game.view(), game.board);
  const before = game.view();
  assert.equal(game.move(-1, 0), false);
  assert.equal(game.rotate(), false);
  game.step();
  game.drop();
  assert.deepEqual(game.view(), before);
  assert.equal(game.score, 0);
});
