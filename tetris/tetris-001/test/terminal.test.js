'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Game } = require('../src/engine');
const { renderFrame } = require('../src/terminal');

const newGame = () => new Game({ random: () => 0.999 });
const border = '+--------------------+';
const emptyRow = '|                    |';
const iRow = '|      [][][][]      |';

function checkLayout(frame) {
  assert.equal(frame.length, 24);
  assert.equal(frame[0], border);
  for (const row of frame.slice(1, 21)) {
    assert.match(row, /^\|(?: {2}|\[\]){10}\|$/);
  }
  assert.equal(frame[21], border);
  for (const row of frame) assert.match(row, /^[ -~]{1,70}$/);
}

test('the live frame fits in 24 rows and shows the piece, score, and controls', () => {
  const game = newGame();
  const frame = renderFrame(game);
  checkLayout(frame);
  assert.equal(frame[1], emptyRow);
  assert.equal(frame[2], iRow);
  assert.equal(frame[20], emptyRow);
  assert.equal(frame[22], 'Score: 0  Lines: 0  Level: 1');
  assert.equal(frame[23], 'Left/Right: move  Up: turn  Down: soft drop  Space: hard drop  Q: quit');

  game.hardDrop();
  const dropped = renderFrame(game);
  checkLayout(dropped);
  assert.equal(dropped[20], iRow);
  assert.equal(dropped[22], 'Score: 36  Lines: 0  Level: 1');
});

test('game over replaces the controls without adding a row', () => {
  const game = newGame();
  game.board[0][3] = 'Z'; // Block the next piece's spawn.
  game.hardDrop();
  assert.equal(game.gameOver, true);

  const frame = renderFrame(game);
  checkLayout(frame);
  assert.equal(frame[1], '|      []            |');
  assert.equal(frame[20], iRow);
  assert.equal(frame[22], 'Score: 36  Lines: 0  Level: 1');
  assert.equal(frame[23], 'GAME OVER   R: restart   Q: quit');
});
