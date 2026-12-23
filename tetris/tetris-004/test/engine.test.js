'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Tetris, WIDTH, HEIGHT } = require('../engine');

// With this RNG, the unshuffled bag starts at Z and ends at I.
const newGame = () => new Tetris(() => 0.99);

test('spawns all seven pieces before refilling the bag', () => {
  const game = newGame();
  const pieces = [];
  for (let i = 0; i < 7; i++) {
    pieces.push(game.active.type);
    assert.equal(game.cells().length, 4);
    assert.ok(game.fits(game.active));
    game.hardDrop();
    // Leave room for every spawn without changing the bag.
    game.board.forEach(row => row.fill(null));
  }
  assert.deepEqual(pieces.sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  assert.equal(game.active.type, 'Z');
});

test('movement respects walls and locked blocks; rotation can kick off a wall', () => {
  const game = newGame();
  Object.assign(game.active, { type: 'I', y: 5 });
  const horizontal = game.cells();
  assert.ok(game.rotate());
  assert.notDeepEqual(game.cells(), horizontal);
  assert.ok(game.rotate(-1));
  assert.deepEqual(game.cells(), horizontal);

  assert.ok(game.rotate());
  while (game.move(-1)) {}
  assert.equal(Math.min(...game.cells().map(([x]) => x)), 0);
  assert.ok(game.rotate(-1));
  assert.equal(Math.min(...game.cells().map(([x]) => x)), 0);
  assert.equal(game.move(-1), false);

  const before = game.cells();
  const [right, y] = before.at(-1);
  game.board[y][right + 1] = 'O';
  assert.equal(game.move(1), false);
  assert.deepEqual(game.cells(), before);
});

test('gravity, soft drop and hard drop stop at the stack and score correctly', () => {
  const game = newGame();
  game.active = { type: 'O', turn: 0, x: 4, y: HEIGHT - 6 };
  game.board[HEIGHT - 1][4] = 'J';
  assert.ok(game.step());
  assert.equal(game.active.y, HEIGHT - 5);
  assert.equal(game.score, 0);
  assert.ok(game.step(true));
  assert.equal(game.active.y, HEIGHT - 4);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), 1);
  assert.equal(game.score, 3);
  assert.deepEqual(game.board.slice(-3).map(row => row.slice(4, 6)), [
    ['O', 'O'], ['O', 'O'], ['J', null],
  ]);
  assert.equal(game.active.type, 'T');
});

test('a blocked gravity step locks, clears two lines, and shifts the stack', () => {
  const game = newGame();
  game.active = { type: 'O', turn: 0, x: 4, y: HEIGHT - 2 };
  for (const row of game.board.slice(-2)) {
    for (let x = 0; x < WIDTH; x++) {
      if (x !== 4 && x !== 5) row[x] = 'I';
    }
  }
  game.board[HEIGHT - 3][0] = 'J';
  assert.equal(game.step(), false);
  assert.equal(game.lines, 2);
  assert.equal(game.score, 300);
  assert.equal(game.active.type, 'T');
  assert.deepEqual(game.board.flat().filter(Boolean), ['J']);
  assert.equal(game.board[HEIGHT - 1][0], 'J');
});

test('a blocked spawn ends play without changing the locked board afterward', () => {
  const game = newGame();
  game.active = { type: 'O', turn: 0, x: 0, y: HEIGHT - 2 };
  game.board[0][4] = 'J'; // Blocks the next T piece.
  assert.equal(game.step(), false);
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const board = game.board.map(row => row.slice());
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.step(true), false);
  assert.equal(game.hardDrop(), 0);
  assert.deepEqual(game.board, board);
  assert.equal(game.score, 0);
});
