'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Game, WIDTH, HEIGHT } = require('./game');

const newGame = () => new Game({ random: () => 0.999 });

test('spawns a centered piece on an empty 10×20 board', () => {
  const game = newGame();
  assert.equal(WIDTH, 10);
  assert.equal(HEIGHT, 20);
  assert.equal(game.board.length, HEIGHT);
  assert.ok(game.board.every(row => row.length === WIDTH && row.every(cell => cell === null)));
  assert.deepEqual(game.activeCells(), [3, 4, 5, 6].map(x => ({ x, y: 1, kind: 'I' })));
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.gameOver, false);
});

test('each shuffled bag supplies one of every tetromino', () => {
  const game = new Game({ random: () => 0 });
  for (let bag = 0; bag < 2; bag++) {
    const kinds = [];
    for (let i = 0; i < 7; i++) {
      kinds.push(game.active.kind);
      assert.equal(game.activeCells().length, 4);
      game.hardDrop();
      for (const row of game.board) row.fill(null);
    }
    assert.equal(kinds[0], 'J');
    assert.equal(kinds.sort().join(''), 'IJLOSTZ');
  }
});

test('horizontal movement respects both walls and locked blocks', () => {
  const game = newGame();
  for (let i = 0; i < 3; i++) assert.equal(game.move(-1), true);
  assert.equal(game.move(-1), false);
  assert.equal(game.active.x, 0);
  game.board[1][4] = 'T';
  assert.equal(game.move(1), false);
  game.board[1][4] = null;
  for (let i = 0; i < 6; i++) assert.equal(game.move(1), true);
  assert.equal(game.move(1), false);
  assert.equal(game.active.x, 6);
});

test('rotation cycles back to the original cells and kicks away from a wall', () => {
  const game = newGame();
  const original = game.activeCells();
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), [0, 1, 2, 3].map(y => ({ x: 5, y, kind: 'I' })));
  for (let i = 0; i < 3; i++) assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), original);
  game.rotate();
  for (let i = 0; i < 5; i++) assert.equal(game.move(-1), true);
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells().map(({ x }) => x), [0, 1, 2, 3]);
});

test('rotation can kick upward from the floor without locking the piece', () => {
  const game = newGame();
  for (let i = 0; i < HEIGHT - 2; i++) assert.equal(game.tick(), true);
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), [16, 17, 18, 19].map(y => ({ x: 5, y, kind: 'I' })));
  assert.ok(game.board.every(row => row.every(cell => cell === null)));
});

test('rejects rotations blocked by the stack without moving the piece', () => {
  const game = newGame();
  game.board[2].fill('Z');
  const before = game.activeCells();
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.activeCells(), before);
});

test('gravity locks at the floor and spawns the next piece', () => {
  const game = newGame();
  for (let i = 0; i < HEIGHT - 2; i++) assert.equal(game.tick(), true);
  assert.ok(game.board[HEIGHT - 1].every(cell => cell === null));
  assert.equal(game.tick(), false);
  assert.deepEqual(game.board[HEIGHT - 1].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.active.kind, 'J');
  assert.equal(game.active.y, 0);
  assert.equal(game.score, 0);
});

test('soft drop scores only on movement and locks on the stack', () => {
  const game = newGame();
  game.board[4][3] = 'Z';
  assert.equal(game.tick(), true);
  assert.equal(game.softDrop(), true);
  assert.equal(game.softDrop(), false);
  assert.equal(game.score, 1);
  assert.equal(game.board[3][3], 'I');
  assert.equal(game.board[4][3], 'Z');
  assert.equal(game.active.kind, 'J');
});

test('hard drop locks immediately, clears a row, and shifts the remaining stack', () => {
  const game = newGame();
  game.board[HEIGHT - 1].fill('Z').fill(null, 3, 7);
  game.board[HEIGHT - 2][0] = 'T';
  const distance = game.hardDrop();
  assert.equal(distance, HEIGHT - 2);
  assert.equal(game.lines, 1);
  assert.equal(game.score, 100 + 2 * distance);
  assert.equal(game.board.length, HEIGHT);
  assert.deepEqual(game.board[HEIGHT - 1], ['T', ...Array(WIDTH - 1).fill(null)]);
  assert.ok(game.board[0].every(cell => cell === null));
});

test('scores simultaneous clears as a group', () => {
  for (const [count, points] of [[2, 300], [3, 500], [4, 800]]) {
    const game = newGame();
    game.rotate();
    for (const row of game.board.slice(-count)) {
      row.fill('Z');
      row[5] = null;
    }
    const distance = game.hardDrop();
    assert.equal(distance, HEIGHT - 4);
    assert.equal(game.lines, count);
    assert.equal(game.score, points + 2 * distance);
    assert.equal(game.board.flat().filter(Boolean).length, 4 - count);
    assert.notEqual(game.board[0], game.board[1]);
  }
});

test('blocked spawn ends the game and subsequent inputs leave the board unchanged', () => {
  const game = newGame();
  game.board[0][3] = 'Z';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  assert.deepEqual(game.activeCells(), []);
  const board = game.board.map(row => [...row]);
  const { score } = game;
  assert.equal(game.tick(), false);
  assert.equal(game.softDrop(), false);
  assert.equal(game.hardDrop(), 0);
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.board, board);
  assert.equal(game.score, score);
});
