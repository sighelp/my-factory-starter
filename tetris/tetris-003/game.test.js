import assert from 'node:assert/strict';
import test from 'node:test';
import { Game, HEIGHT, WIDTH, pieceCells } from './game.js';

// An unshuffled bag makes the sequence I, J, L, O, S, T, Z.
const newGame = () => new Game(() => 0.999);

test('each bag spawns all seven tetrominoes with four distinct cells', () => {
  const game = newGame();
  for (let bag = 0; bag < 2; bag++) {
    const types = [];
    for (let i = 0; i < 7; i++) {
      types.push(game.active.type);
      const cells = [...pieceCells(game.active)];
      assert.equal(cells.length, 4);
      assert.equal(new Set(cells.map(String)).size, 4);
      assert.ok(cells.every(([x, y]) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT));
      game.hardDrop();
      // Isolate piece generation from the pile left by previous drops.
      for (const row of game.board) row.fill(null);
    }
    assert.deepEqual(types.sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  }
});

test('movement stops at either wall and at settled cells', () => {
  const game = newGame();
  while (game.move(-1)) {}
  assert.equal(game.active.x, 0);
  while (game.move(1)) {}
  assert.equal(game.active.x, WIDTH - 4);
  game.board[1][WIDTH - 5] = 'O';
  assert.equal(game.move(-1), false);
  assert.equal(game.active.x, WIDTH - 4);
});

test('rotation turns clockwise, can kick from a wall, and rejects blocked turns', () => {
  const game = newGame();
  assert.equal(game.rotate(), true);
  assert.deepEqual([...pieceCells(game.active)], [[5, 0], [5, 1], [5, 2], [5, 3]]);
  for (let i = 0; i < 5; i++) assert.equal(game.move(-1), true);
  assert.equal(game.active.x, -2);
  assert.equal(game.rotate(), true);
  assert.equal(game.active.x, 0);
  assert.ok([...pieceCells(game.active)].every(([, y]) => y === 2));

  game.board[0].fill('J');
  const before = game.active;
  assert.equal(game.rotate(), false);
  assert.equal(game.active, before);
});

test('gravity and soft drop advance one cell; blocked gravity locks and respawns', () => {
  const game = newGame();
  game.tick();
  assert.equal(game.active.y, 1);
  assert.equal(game.score, 0);
  game.softDrop();
  assert.equal(game.active.y, 2);
  assert.equal(game.score, 1);
  game.board[4][3] = 'O';
  game.tick();
  assert.deepEqual(game.board[3].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.board[4][3], 'O');
  assert.equal(game.active.type, 'J');
  assert.equal(game.active.y, 0);
});

test('a blocked soft drop locks the piece without awarding a drop point', () => {
  const game = newGame();
  game.tick();
  game.board[3][3] = 'O';
  game.softDrop();
  assert.deepEqual(game.board[2].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.score, 0);
  assert.equal(game.active.type, 'J');
});

test('hard drop immediately locks at the floor and awards distance points', () => {
  const game = newGame();
  game.hardDrop();
  assert.deepEqual(game.board[HEIGHT - 1].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.equal(game.score, 2 * (HEIGHT - 2));
  assert.equal(game.active.type, 'J');
});

for (const [cleared, points] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
  test(`clearing ${cleared} line(s) shifts remaining rows and awards ${points} points`, () => {
    const game = newGame();
    game.rotate();
    game.board[HEIGHT - 5][0] = 'T';
    for (let y = HEIGHT - cleared; y < HEIGHT; y++) {
      game.board[y].fill('S');
      game.board[y][5] = null;
    }
    game.hardDrop();
    assert.equal(game.lines, cleared);
    assert.equal(game.score, points + 2 * (HEIGHT - 4));
    assert.equal(game.board.length, HEIGHT);
    assert.equal(game.board[HEIGHT - 5 + cleared][0], 'T');
    assert.ok(game.board.slice(0, cleared).every((row) => row.every((cell) => cell === null)));
  });
}

test('a blocked spawn ends the game and further inputs do nothing', () => {
  const game = newGame();
  game.board[0][3] = 'Z'; // Blocks the next J, not the current I.
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const board = game.board.map((row) => row.slice());
  const score = game.score;
  game.tick();
  game.softDrop();
  game.hardDrop();
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.board, board);
  assert.equal(game.score, score);
});
