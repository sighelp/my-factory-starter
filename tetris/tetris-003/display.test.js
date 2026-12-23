import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, HEIGHT, WIDTH } from './game.js';
import { DISPLAY_COLUMNS, DISPLAY_ROWS, render } from './display.js';

test('the frame shows the active piece, settled blocks, score, and controls in 24 rows', () => {
  const game = new Game(() => 0.999);
  game.board[HEIGHT - 1][0] = 'T';
  game.softDrop();
  const rows = render(game);

  assert.equal(DISPLAY_ROWS, 24);
  assert.equal(rows.length, DISPLAY_ROWS);
  assert.ok(rows.every((row) => row.length <= DISPLAY_COLUMNS));
  assert.equal(rows[0], `+${'-'.repeat(WIDTH * 2)}+`);
  assert.equal(rows[3], '|      [][][][]      |');
  assert.equal(rows[HEIGHT], '|[]                  |');
  assert.equal(rows[HEIGHT + 1], rows[0]);
  assert.equal(rows[22], 'Score: 1  Lines: 0');
  assert.match(rows[23], /Left\/Right.*Up.*Down.*Space.*Q Quit/);
  assert.ok(game.board[2].every((cell) => cell === null));
});

test('game over adds a message without adding a row or hiding the controls', () => {
  const game = new Game(() => 0.999);
  const controls = render(game).at(-1);
  game.board[0][3] = 'Z'; // Block the next piece (J) from spawning.
  game.hardDrop();
  assert.equal(game.gameOver, true);
  const rows = render(game);
  assert.equal(rows.length, 24);
  assert.match(rows[22], /^Score: 36  Lines: 0 .*Game over!$/);
  assert.equal(rows[23], controls);
});
