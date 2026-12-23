import assert from 'node:assert/strict';
import test from 'node:test';
import { cells, createGame, gravityMs, HEIGHT, PIECES, step, WIDTH } from '../src/tetris.js';

const random = () => 0;
const fresh = () => createGame(random);
const withPiece = (type, x, y, rotation = 0) => ({ ...fresh(), active: { type, x, y, rotation } });

function occupied(board) {
  return board.flatMap((row, y) => row.flatMap((type, x) => type ? [[x, y, type]] : []));
}

test('starts with an empty 10-by-20 field and deals all seven types per bag', () => {
  let state = fresh();
  assert.equal(state.board.length, HEIGHT);
  assert.ok(state.board.every((row) => row.length === WIDTH && row.every((cell) => cell === null)));
  assert.deepEqual([state.score, state.lines, state.level, state.gameOver], [0, 0, 1, false]);
  for (let bag = 0; bag < 2; bag++) {
    const types = [];
    for (let i = 0; i < 7; i++) {
      types.push(state.active.type);
      const preview = state.queue[0];
      state = step({ ...state, board: fresh().board }, 'hardDrop', random);
      assert.equal(state.active.type, preview);
    }
    assert.deepEqual(types.sort(), [...PIECES]);
  }
});

test('moves both ways but not through walls or locked blocks', () => {
  const state = withPiece('T', 0, 5);
  assert.equal(step(state, 'left'), state);
  const right = step(state, 'right');
  assert.equal(right.active.x, 1);
  assert.equal(state.active.x, 0);
  assert.deepEqual(step(right, 'left'), state);
  state.board[6][3] = 'O';
  assert.equal(step(state, 'right'), state);
  const atRight = withPiece('T', WIDTH - 3, 5);
  assert.equal(step(atRight, 'right'), atRight);
});

test('rotates clockwise and counterclockwise around the pivot', () => {
  const state = withPiece('T', 3, 5);
  const clockwise = step(state, 'rotateCW');
  assert.deepEqual(cells(clockwise.active), [[5, 6], [4, 5], [4, 6], [4, 7]]);
  assert.deepEqual(step(clockwise, 'rotateCCW'), state);
  const square = withPiece('O', 3, 5);
  assert.deepEqual(cells(step(square, 'rotateCW').active), cells(square.active));
});

test('rotation can kick off the floor or wall but fails when every candidate is blocked', () => {
  const floor = withPiece('T', 3, HEIGHT - 2);
  assert.deepEqual(step(floor, 'rotateCW').active, { type: 'T', x: 2, y: HEIGHT - 3, rotation: 1 });
  const wall = withPiece('I', -2, 5, 1);
  assert.deepEqual(step(wall, 'rotateCCW').active, { type: 'I', x: 0, y: 5, rotation: 0 });

  const trapped = withPiece('T', 3, 5);
  for (const row of trapped.board) row.fill('Z');
  for (const [x, y] of cells(trapped.active)) trapped.board[y][x] = null;
  assert.equal(step(trapped, 'rotateCW'), trapped);
});

test('gravity descends for free, soft drop scores per row, and contact locks', () => {
  const start = withPiece('O', 3, HEIGHT - 4);
  const falling = step(start, 'tick');
  assert.equal(falling.active.y, HEIGHT - 3);
  assert.equal(falling.score, 0);
  const landed = step(falling, 'softDrop');
  assert.equal(landed.active.y, HEIGHT - 2);
  assert.equal(landed.score, 1);
  assert.deepEqual(occupied(landed.board), []);

  const locked = step(landed, 'tick', random);
  assert.deepEqual(occupied(locked.board), [[4, 18, 'O'], [5, 18, 'O'], [4, 19, 'O'], [5, 19, 'O']]);
  assert.deepEqual(occupied(landed.board), []);
  assert.equal(locked.active.type, landed.queue[0]);
  assert.equal(locked.active.y, 0);
  assert.equal(locked.score, 1);
});

test('hard drop stops on the stack, locks immediately, and scores two per row', () => {
  const state = withPiece('O', 3, 14);
  state.board[19][4] = 'J';
  const locked = step(state, 'hardDrop', random);
  assert.deepEqual(occupied(locked.board), [[4, 17, 'O'], [5, 17, 'O'], [4, 18, 'O'], [5, 18, 'O'], [4, 19, 'J']]);
  assert.equal(locked.score, 6);
});

test('clears and scores one, two, three, or four rows and compacts the stack', () => {
  for (const [cleared, points] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
    const state = withPiece('I', 2, HEIGHT - 4, 1);
    for (let y = HEIGHT - cleared; y < HEIGHT; y++) {
      state.board[y].fill('J');
      state.board[y][4] = null;
    }
    state.board[HEIGHT - 5][0] = 'S';
    const next = step(state, 'tick', random);
    assert.equal(next.score, points);
    assert.equal(next.lines, cleared);
    assert.equal(next.board.length, HEIGHT);
    assert.deepEqual(occupied(next.board), [
      [0, HEIGHT - 5 + cleared, 'S'],
      ...Array.from({ length: 4 - cleared }, (_, i) => [4, HEIGHT - 4 + cleared + i, 'I']),
    ]);
  }
});

test('levels increase every ten lines, speed up gravity, and multiply later line scores', () => {
  const single = (stats) => {
    const state = { ...withPiece('I', 2, HEIGHT - 4, 1), ...stats };
    state.board[HEIGHT - 1].fill('Z');
    state.board[HEIGHT - 1][4] = null;
    return step(state, 'tick', random);
  };
  const first = single({ lines: 9 });
  assert.deepEqual([first.score, first.lines, first.level], [100, 10, 2]);
  assert.ok(gravityMs(2) < gravityMs(1));
  const second = single({ lines: first.lines, level: first.level, score: first.score });
  assert.deepEqual([second.score, second.lines, second.level], [300, 11, 2]);
});

test('a blocked spawn ends the game and freezes further actions', () => {
  const state = withPiece('O', 3, HEIGHT - 2);
  state.queue = ['T'];
  state.board[0][4] = 'Z';
  const over = step(state, 'tick', random);
  assert.equal(over.gameOver, true);
  assert.equal(over.active, null);
  assert.equal(over.board[19][4], 'O');
  for (const action of ['left', 'right', 'rotateCW', 'rotateCCW', 'tick', 'softDrop', 'hardDrop']) {
    assert.equal(step(over, action), over);
  }
});

test('locking partly above the field ends the game without writing outside the board', () => {
  const state = withPiece('T', 3, -1);
  state.board[1][3] = 'J';
  const over = step(state, 'tick', random);
  assert.equal(over.gameOver, true);
  assert.equal(over.active, null);
  assert.deepEqual(occupied(over.board), [[3, 1, 'J']]);
});
