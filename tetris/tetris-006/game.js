'use strict';

const WIDTH = 10;
const HEIGHT = 20;
const SHAPES = Object.fromEntries(Object.entries({
  I: ['....', 'IIII', '....', '....'],
  J: ['J..', 'JJJ', '...'],
  L: ['..L', 'LLL', '...'],
  O: ['OO', 'OO'],
  S: ['.SS', 'SS.', '...'],
  T: ['.T.', 'TTT', '...'],
  Z: ['ZZ.', '.ZZ', '...'],
}).map(([kind, rows]) => [kind, rows.map(row => [...row])]));
const LINE_POINTS = [0, 100, 300, 500, 800];
// Try small horizontal adjustments at walls and upward adjustments at the floor.
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];

const emptyRow = () => Array(WIDTH).fill(null);

function cells({ x, y, shape }) {
  return shape.flatMap((row, dy) => row.flatMap((cell, dx) =>
    cell === '.' ? [] : [{ x: x + dx, y: y + dy, kind: cell }]));
}

class Game {
  constructor({ random = Math.random } = {}) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this._random = random;
    this._bag = [];
    this._spawn();
  }

  _spawn() {
    if (!this._bag.length) {
      this._bag = Object.keys(SHAPES);
      for (let i = this._bag.length - 1; i > 0; i--) {
        const j = Math.floor(this._random() * (i + 1));
        [this._bag[i], this._bag[j]] = [this._bag[j], this._bag[i]];
      }
    }
    const kind = this._bag.shift();
    const shape = SHAPES[kind];
    const piece = { kind, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    this.active = this._fits(piece) ? piece : null;
    this.gameOver = this.active === null;
  }

  activeCells() {
    return this.active ? cells(this.active) : [];
  }

  _fits(piece) {
    return cells(piece).every(({ x, y }) =>
      x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && this.board[y][x] === null);
  }

  _tryMove(dx, dy) {
    const piece = { ...this.active, x: this.active.x + dx, y: this.active.y + dy };
    if (!this._fits(piece)) return false;
    this.active = piece;
    return true;
  }

  move(direction) {
    return !!this.active && (direction === -1 || direction === 1) && this._tryMove(direction, 0);
  }

  rotate() {
    if (!this.active) return false;
    const { kind, shape, x, y } = this.active;
    if (kind === 'O') return true;
    const rotated = shape.map((row, dy) => row.map((_, dx) => shape[shape.length - 1 - dx][dy]));
    for (const [dx, dy] of KICKS) {
      const piece = { kind, shape: rotated, x: x + dx, y: y + dy };
      if (this._fits(piece)) {
        this.active = piece;
        return true;
      }
    }
    return false;
  }

  // Advance one gravity interval. The terminal driver controls the interval.
  tick() {
    return this._stepDown(0);
  }

  softDrop() {
    return this._stepDown(1);
  }

  _stepDown(points) {
    if (!this.active) return false;
    if (!this._tryMove(0, 1)) {
      this._lock();
      return false;
    }
    this.score += points;
    return true;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this._tryMove(0, 1)) distance++;
    this.score += distance * 2;
    this._lock();
    return distance;
  }

  _lock() {
    for (const { x, y, kind } of this.activeCells()) this.board[y][x] = kind;
    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    if (cleared) {
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.lines += cleared;
      this.score += LINE_POINTS[cleared];
    }
    this._spawn();
  }
}

module.exports = { Game, WIDTH, HEIGHT };
