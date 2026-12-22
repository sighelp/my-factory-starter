'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Game, WIDTH, HEIGHT } = require('../src/engine');

// A shuffle that keeps the pieces in their original bag order.
const newGame = () => new Game({ random: () => 0.999 });

function occupied(grid) {
  return grid.flatMap((row, y) => row.flatMap((cell, x) => cell ? [[x, y]] : []));
}

test('moves within the walls and uses gravity without awarding drop points', () => {
  const game = newGame();
  while (game.move(-1)) {}
  assert.equal(game.active.x, 0);
  assert.equal(game.move(-1), false);
  while (game.move(1)) {}
  assert.equal(game.active.x, WIDTH - 4);
  assert.equal(game.move(1), false);
  assert.equal(game.tick(), true);
  assert.equal(game.active.y, 1);
  assert.equal(game.score, 0);
});

test('rotation updates occupied cells, reverses, and can kick away from a wall', () => {
  const game = newGame();
  const initial = occupied(game.getGrid());
  assert.equal(game.rotate(), true);
  assert.deepEqual(occupied(game.getGrid()), [[5, 0], [5, 1], [5, 2], [5, 3]]);
  assert.equal(game.rotate(-1), true);
  assert.deepEqual(occupied(game.getGrid()), initial);

  game.rotate();
  while (game.move(-1)) {}
  assert.equal(game.active.x, -2);
  assert.equal(game.rotate(-1), true);
  assert.deepEqual(occupied(game.getGrid()), [[0, 1], [1, 1], [2, 1], [3, 1]]);
});

test('rejects movement and rotation into the stack without changing the piece', () => {
  const game = newGame();
  for (let i = 0; i < 8; i++) game.tick();
  const before = game.active;
  const falling = game.getGrid();
  game.board = falling.map(row => row.map(cell => cell === null ? 'Z' : null));
  assert.equal(game.move(-1), false);
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.active, before);
});

test('soft and hard drops score by distance; gravity locks against the stack', () => {
  const game = newGame();
  game.board[HEIGHT - 1][3] = 'Z';
  assert.equal(game.softDrop(), true);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), HEIGHT - 4);
  assert.equal(game.score, 1 + 2 * (HEIGHT - 4));
  assert.deepEqual(game.board[HEIGHT - 2].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.active.type, 'J');

  while (game.tick()) {}
  assert.equal(game.active.type, 'L');
  assert.deepEqual(game.board[HEIGHT - 3].slice(3, 6), ['J', 'J', 'J']);
});

test('clears four lines together, shifts the stack down, and scores at the current level', () => {
  const game = newGame();
  game.lines = 9;
  game.rotate();
  for (let y = HEIGHT - 4; y < HEIGHT; y++) {
    game.board[y].fill('Z');
    game.board[y][5] = null;
  }
  game.board[HEIGHT - 5][0] = 'L';
  const distance = game.hardDrop();
  assert.equal(game.lines, 13);
  assert.equal(game.level, 2);
  assert.equal(game.score, 800 + 2 * distance);
  assert.deepEqual(occupied(game.board), [[0, HEIGHT - 1]]);
});

test('a blocked spawn ends the game and later controls leave the board unchanged', () => {
  const game = newGame();
  game.board[0][3] = 'Z';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const board = game.getGrid();
  const score = game.score;
  assert.equal(game.tick(), false);
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.softDrop(), false);
  assert.equal(game.hardDrop(), 0);
  assert.deepEqual(game.getGrid(), board);
  assert.equal(game.score, score);
});

test('deals one of each tetromino per bag and keeps render snapshots independent', () => {
  const game = newGame();
  const types = [];
  for (let i = 0; i < 7; i++) {
    types.push(game.active.type);
    game.hardDrop();
    for (const row of game.board) row.fill(null);
  }
  assert.deepEqual(types.sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  const grid = game.getGrid();
  assert.equal(occupied(grid).length, 4);
  grid[HEIGHT - 1][0] = 'Z';
  assert.deepEqual(occupied(game.board), []);
});
