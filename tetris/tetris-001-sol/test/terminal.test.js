'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Tetris, WIDTH } = require('../engine');
const { frame } = require('../terminal');

test('the play screen fits in 24 rows with score, board and controls', () => {
  const game = new Tetris({ random: () => 0 });
  const rows = frame(game);
  assert.equal(rows.length, 24);
  assert.match(rows[0], /Score 0.*Next Z/);
  const border = `+${'-'.repeat(WIDTH * 2)}+`;
  assert.equal(rows[1], border);
  assert.equal(rows[22], border);
  for (const row of rows.slice(2, 22)) assert.equal(row.length, WIDTH * 2 + 2);
  assert.match(rows[2], /IIIIIIII/);
  assert.match(rows[23], /Space Drop.*Q Quit/);
});

test('game over uses the controls row rather than adding another row', () => {
  const game = new Tetris({ random: () => 0 });
  while (game.moveLeft()) {}
  game.board[0][4] = 'O';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  const rows = frame(game);
  assert.equal(rows.length, 24);
  assert.match(rows[0], /Score 38/);
  assert.match(rows[2], /OO/);
  assert.match(rows[23], /GAME OVER.*R Restart.*Q Quit/);
});
