'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Tetris, WIDTH, HEIGHT } = require('../engine');

const makeGame = () => new Tetris({ random: () => 0 });

function coordinates(game) {
  return game.activeCells().map(({ x, y }) => `${x},${y}`).sort();
}

test('draws each tetromino once per bag and spawns the previewed piece', () => {
  const game = makeGame();
  for (let bag = 0; bag < 2; bag++) {
    const seen = [];
    for (let i = 0; i < 7; i++) {
      seen.push(game.active.type);
      const next = game.nextType;
      game.hardDrop();
      assert.equal(game.active.type, next);
      // Keep the board empty to isolate generation across both bags.
      game.board.forEach(row => row.fill(null));
    }
    assert.deepEqual(seen.sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  }
});

test('horizontal movement stops at walls and locked cells', () => {
  const game = makeGame();
  while (game.moveLeft()) {}
  assert.deepEqual(coordinates(game), ['0,0', '1,0', '2,0', '3,0']);
  game.board[0][4] = 'T';
  assert.equal(game.moveRight(), false);
  game.board[0][4] = null;
  assert.equal(game.moveRight(), true);
});

test('rotates both ways and kicks a vertical I away from the right wall', () => {
  const game = makeGame();
  const original = coordinates(game);
  assert.equal(game.rotate(), true);
  assert.equal(game.rotate(false), true);
  assert.deepEqual(coordinates(game), original);
  assert.equal(game.rotate(), true);
  while (game.moveRight()) {}
  assert.equal(game.rotate(false), true);
  assert.deepEqual(coordinates(game), ['6,0', '7,0', '8,0', '9,0']);
});

test('gravity and soft drop descend one row; gravity locks without drop points', () => {
  const game = makeGame();
  assert.equal(game.tick(), true);
  assert.equal(game.activeCells()[0].y, 1);
  assert.equal(game.softDrop(), true);
  assert.equal(game.activeCells()[0].y, 2);
  assert.equal(game.score, 1);
  const next = game.nextType;
  let steps = 0;
  while (game.tick()) steps++;
  assert.equal(steps, HEIGHT - 3);
  assert.deepEqual(game.board[HEIGHT - 1].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.active.type, next);
  assert.equal(game.score, 1);
});

test('hard drop clears four rows, compacts the board, and advances the level', () => {
  const game = makeGame();
  for (let y = HEIGHT - 4; y < HEIGHT; y++) game.board[y].fill('J', 0, WIDTH - 1);
  game.board[HEIGHT - 5][0] = 'S';
  game.lines = 8;
  const initialGravity = game.gravityMs;
  game.rotate();
  while (game.moveRight()) {}
  const distance = game.hardDrop();
  assert.equal(distance, HEIGHT - 3);
  assert.equal(game.lines, 12);
  assert.equal(game.score, 800 + 2 * distance);
  assert.equal(game.level, 2);
  assert.ok(game.gravityMs < initialGravity);
  assert.equal(game.board[HEIGHT - 1][0], 'S');
  assert.equal(game.board.flat().filter(Boolean).length, 1);
});

test('blocked spawn ends play and reset clears the game state', () => {
  const game = makeGame();
  while (game.moveLeft()) {}
  game.board[0][4] = 'O'; // Blocks the next piece (Z) but not the current I.
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.deepEqual(game.activeCells(), []);
  assert.equal(game.moveLeft(), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.tick(), false);
  assert.equal(game.hardDrop(), 0);
  game.reset();
  assert.equal(game.gameOver, false);
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.ok(game.board.flat().every(cell => cell === null));
  assert.equal(game.activeCells().length, 4);
});

test('locking partly above the board ends the game without writing blocks', () => {
  const game = makeGame();
  game.rotate();
  game.board[3][5] = 'O';
  assert.equal(game.tick(), false);
  assert.equal(game.gameOver, true);
  assert.deepEqual(game.board.flat().filter(Boolean), ['O']);
});
