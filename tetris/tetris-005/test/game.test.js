const assert = require('node:assert/strict');
const test = require('node:test');
const { Game, WIDTH, HEIGHT } = require('../src/game');

const iFirst = () => new Game({ random: () => 0 });

function occupied(board) {
  return board.flatMap((row, y) => row.flatMap((cell, x) => cell ? [[x, y, cell]] : []));
}

test('starts with an empty 10 by 20 board and spawns one of each piece per bag', () => {
  const game = iFirst();
  assert.equal(game.board.length, 20);
  assert.ok(game.board.every(row => row.length === 10));
  assert.deepEqual(occupied(game.board), []);
  assert.equal(game.score, 0);
  assert.equal(game.level, 1);
  for (let bag = 0; bag < 2; bag++) {
    const types = [];
    for (let i = 0; i < 7; i++) {
      types.push(game.active.type);
      const cells = game.getActiveCells();
      assert.equal(new Set(cells.map(cell => cell.join(','))).size, 4);
      assert.ok(cells.every(([x, y]) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT));
      game.hardDrop();
      for (const row of game.board) row.fill(null);
    }
    assert.equal(types.sort().join(''), 'IJLOSTZ');
  }
});

test('movement stops at a wall or a settled cell without changing the piece', () => {
  const game = iFirst();
  while (game.move(-1)) { /* move to the wall */ }
  assert.equal(game.active.x, 0);
  assert.equal(game.move(-1), false);
  game.board[1][4] = 'J';
  assert.equal(game.move(1), false);
  assert.equal(game.active.x, 0);
  game.board[1][4] = null;
  assert.equal(game.move(1), true);
  assert.equal(game.active.x, 1);
});

test('rotation uses a wall kick when needed and rejects blocked rotations', () => {
  const game = iFirst();
  assert.equal(game.rotate(), true);
  while (game.move(-1)) { /* move to the wall */ }
  assert.ok(game.active.x < 0);
  assert.equal(game.rotate(-1), true);
  assert.deepEqual(game.getActiveCells(), [[0, 1], [1, 1], [2, 1], [3, 1]]);

  game.board[0].fill('J');
  const before = { ...game.active };
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.active, before);
});

test('gravity steps one row and locks a landed piece on the next tick', () => {
  const game = iFirst();
  assert.equal(game.tick(), true);
  assert.equal(game.active.y, 1);
  assert.deepEqual(occupied(game.board), []);
  game.board[3][3] = 'J';
  assert.equal(game.tick(), false);
  assert.deepEqual(occupied(game.board), [[3, 2, 'I'], [4, 2, 'I'], [5, 2, 'I'], [6, 2, 'I'], [3, 3, 'J']]);
  assert.notEqual(game.active.type, 'I');
  assert.equal(game.active.y, 0);
  assert.equal(game.score, 0);
});

test('soft and hard drops award points only for rows traveled', () => {
  const game = iFirst();
  assert.equal(game.softDrop(), true);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), 17);
  assert.equal(game.score, 35);
  assert.deepEqual(occupied(game.board), [[3, 19, 'I'], [4, 19, 'I'], [5, 19, 'I'], [6, 19, 'I']]);

  const blocked = iFirst();
  blocked.board[2][3] = 'J';
  assert.equal(blocked.softDrop(), false);
  assert.equal(blocked.score, 0);
});

test('clearing a row shifts settled cells down and counts toward the next level', () => {
  const game = iFirst();
  game.lines = 9;
  game.board[HEIGHT - 1].fill('J');
  game.board[HEIGHT - 1].fill(null, 3, 7);
  game.board[HEIGHT - 2][0] = 'L';
  const distance = game.hardDrop();
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.score, distance * 2 + 100);
  assert.deepEqual(occupied(game.board), [[0, HEIGHT - 1, 'L']]);
});

test('four rows can clear together and their award scales with the level', () => {
  const game = iFirst();
  game.lines = 10;
  assert.equal(game.rotate(), true);
  for (const row of game.board.slice(-4)) {
    row.fill('J');
    row[5] = null;
  }
  const distance = game.hardDrop();
  assert.equal(game.lines, 14);
  assert.equal(game.score, distance * 2 + 1600);
  assert.equal(game.board.length, HEIGHT);
  assert.deepEqual(occupied(game.board), []);
});

test('locking a piece partly above the board ends the game without placing it', () => {
  const game = iFirst();
  game.board[3].fill('J', 3, 8);
  const before = structuredClone(game.board);
  assert.equal(game.rotate(), true);
  assert.ok(game.getActiveCells().some(([, y]) => y < 0));
  assert.equal(game.tick(), false);
  assert.equal(game.gameOver, true);
  assert.deepEqual(game.board, before);
});

test('a blocked spawn ends the game and subsequent inputs do nothing', () => {
  const game = iFirst();
  game.board[0][4] = 'J';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  assert.deepEqual(game.getActiveCells(), []);
  const before = structuredClone(game.board);
  const score = game.score;
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.tick(), false);
  assert.equal(game.softDrop(), false);
  assert.equal(game.hardDrop(), 0);
  assert.deepEqual(game.board, before);
  assert.equal(game.score, score);
});
