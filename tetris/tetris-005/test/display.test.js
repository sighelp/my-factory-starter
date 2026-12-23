const assert = require('node:assert/strict');
const test = require('node:test');
const { Game, WIDTH, HEIGHT } = require('../src/game');
const { renderGame, MIN_COLUMNS, MIN_ROWS } = require('../src/display');

const newGame = () => new Game({ random: () => 0 });
const plain = line => line.replace(/\x1b\[\d+m/g, '');

function assertLayout(frame) {
  assert.equal(frame.length, MIN_ROWS);
  assert.equal(frame.length, 24);
  assert.ok(frame.every(line => plain(line).length <= MIN_COLUMNS && !/[\r\n]/.test(line)));
  const border = `+${'-'.repeat(WIDTH * 2)}+`;
  assert.equal(frame[0], border);
  assert.equal(frame[HEIGHT + 1], border);
  for (const row of frame.slice(1, HEIGHT + 1).map(plain)) {
    assert.equal(row.length, border.length);
    assert.ok(row.startsWith('|') && row.endsWith('|'));
  }
}

test('gameplay fits in 24 rows with borders, score, controls and both kinds of tiles', () => {
  const game = newGame();
  game.hardDrop();
  const frame = renderGame(game);
  assertLayout(frame);
  assertLayout(renderGame(game, { color: true }));
  assert.match(frame[HEIGHT], /IIIIIIII/);
  assert.match(frame.slice(1, 3).join(''), new RegExp(game.active.type.repeat(4)));
  assert.match(frame[22], /Score: 36  Lines: 0  Level: 1/);
  assert.match(frame[23], /Left\/Right.*Up.*Down.*Space.*Q quit/);
  assert.equal(game.board[0].every(cell => cell === null), true);
});

test('game over preserves the final board and score without adding rows', () => {
  const game = newGame();
  game.board[0][4] = 'J';
  game.hardDrop();
  const frame = renderGame(game);
  assertLayout(frame);
  assert.match(frame[1], /JJ/);
  assert.match(frame[HEIGHT], /IIIIIIII/);
  assert.match(frame[22], /GAME OVER.*Score: 36/);
  assert.match(frame[23], /R restart.*Q quit/);
});

test('pieces kicked above the board do not overwrite the border', () => {
  const game = newGame();
  game.board[3].fill('J', 3, 8);
  assert.equal(game.rotate(), true);
  assert.ok(game.getActiveCells().some(([, y]) => y < 0));
  assertLayout(renderGame(game));
});
