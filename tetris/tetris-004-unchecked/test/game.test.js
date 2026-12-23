'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Game, WIDTH, HEIGHT } = require('../game');

const newGame = () => new Game(() => 0.999);

test('each bag spawns all seven pieces and the visible board is a snapshot', () => {
  const game = newGame();
  for (let bag = 0; bag < 2; bag++) {
    const pieces = [];
    for (let i = 0; i < 7; i++) {
      pieces.push(game.active.type);
      game.spawn();
    }
    assert.equal(pieces.sort().join(''), 'IJLOSTZ');
  }
  const snapshot = game.visibleBoard();
  assert.equal(snapshot.length, HEIGHT);
  assert.ok(snapshot.every(row => row.length === WIDTH));
  assert.equal(snapshot.flat().filter(Boolean).length, 4);
  assert.ok(game.board.flat().every(cell => cell === null));
});

test('movement respects walls and blocks, and rotation can kick off a wall', () => {
  const game = newGame();
  assert.equal(game.active.type, 'Z');
  assert.ok(game.rotate());
  assert.deepEqual(game.active.shape, ['..Z', '.ZZ', '.Z.']);
  while (game.move(-1)) {}
  assert.equal(game.active.x, -1);
  assert.ok(game.rotate(-1));
  assert.equal(game.active.x, 0);
  assert.deepEqual(game.active.shape, ['ZZ.', '.ZZ', '...']);
  game.board[0][2] = 'O';
  assert.equal(game.move(1), false);
  assert.equal(game.active.x, 0);
});

test('gravity and drops descend, score, lock, and spawn the next piece', () => {
  const game = newGame();
  assert.ok(game.tick());
  assert.equal(game.active.y, 1);
  assert.equal(game.score, 0);
  assert.ok(game.softDrop());
  assert.equal(game.active.y, 2);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), HEIGHT - 4);
  assert.equal(game.score, 1 + (HEIGHT - 4) * 2);
  assert.equal(game.active.type, 'T');
  assert.deepEqual(game.board[HEIGHT - 1].slice(4, 6), ['Z', 'Z']);

  while (game.tick()) {}
  assert.equal(game.score, 1 + (HEIGHT - 4) * 2);
  assert.equal(game.active.type, 'S');
  assert.equal(game.board.flat().filter(Boolean).length, 8);
});

test('four cleared rows shift the stack down, score, and advance the level', () => {
  const game = newGame();
  game.lines = 8;
  game.active = { type: 'I', shape: ['..I.', '..I.', '..I.', '..I.'], x: 2, y: HEIGHT - 4 };
  for (const row of game.board.slice(-4)) {
    row.fill('J');
    row[4] = null;
  }
  game.board[HEIGHT - 5][0] = 'O';
  assert.equal(game.hardDrop(), 0);
  assert.equal(game.lines, 12);
  assert.equal(game.score, 800);
  assert.equal(game.level, 2);
  assert.equal(game.gravityMs, 730);
  assert.equal(game.board.flat().filter(Boolean).length, 1);
  assert.equal(game.board[HEIGHT - 1][0], 'O');
});

test('a blocked spawn ends play and later inputs leave the board unchanged', () => {
  const game = newGame();
  game.board[1][3] = 'O';
  game.spawn();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const before = game.visibleBoard();
  assert.equal(game.tick(), false);
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.hardDrop(), 0);
  assert.deepEqual(game.visibleBoard(), before);
});
