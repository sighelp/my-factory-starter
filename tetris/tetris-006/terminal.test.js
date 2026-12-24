'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Game, WIDTH } = require('./game');
const { frame } = require('./terminal');

const newGame = () => new Game({ random: () => 0.999 });

function checkLayout(rows) {
  assert.equal(rows.length, 24);
  assert.ok(rows.every(row => /^[ -~]{1,80}$/.test(row)), 'no embedded line breaks or wrapping at 80 columns');
  assert.equal(rows[1], '+--------------------+');
  assert.equal(rows[22], rows[1]);
  assert.ok(rows.slice(2, 22).every(row => row.length === WIDTH * 2 + 2 && row.startsWith('|') && row.endsWith('|')));
  assert.match(rows[23], /Left\/Right.*Up.*Down.*Space.*Q quit/);
}

test('play frame fits in 24 rows and overlays the active piece without changing the board', () => {
  const game = newGame();
  game.board[19][0] = 'T';
  const rows = frame(game);
  checkLayout(rows);
  assert.equal(rows[0], 'Score: 0  Lines: 0');
  assert.equal(rows[3], '|      [][][][]      |');
  assert.match(rows[21], /^\|##/);
  assert.equal(game.board[1][3], null);
});

test('game over stays in the same 24 rows with the final score, stack and quit control', () => {
  const game = newGame();
  game.board[0][3] = 'Z';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  const rows = frame(game);
  checkLayout(rows);
  assert.equal(rows[0], 'Score: 36  Lines: 0  GAME OVER');
  assert.equal(rows[21], '|      ########      |');
  assert.ok(rows.every(row => !row.includes('[]')));
});
