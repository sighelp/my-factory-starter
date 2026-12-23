'use strict';

const WIDTH = 10;
const HEIGHT = 20;
const SHAPES = {
  I: ['....', 'IIII', '....', '....'],
  J: ['J..', 'JJJ', '...'],
  L: ['..L', 'LLL', '...'],
  O: ['OO', 'OO'],
  S: ['.SS', 'SS.', '...'],
  T: ['.T.', 'TTT', '...'],
  Z: ['ZZ.', '.ZZ', '...'],
};
const LINE_POINTS = [0, 100, 300, 500, 800];
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];

function emptyRow() {
  return Array(WIDTH).fill(null);
}

function* cells({ shape, x, y }) {
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape[row].length; col++) {
      if (shape[row][col] !== '.') yield [x + col, y + row];
    }
  }
}

class Game {
  constructor(random = Math.random) {
    this.random = random;
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.bag = [];
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.spawn();
  }

  get level() {
    return 1 + Math.floor(this.lines / 10);
  }

  get gravityMs() {
    return Math.max(100, 800 - (this.level - 1) * 70);
  }

  spawn() {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const type = this.bag.pop();
    const shape = SHAPES[type];
    const piece = { type, shape, x: Math.floor((WIDTH - shape.length) / 2), y: type === 'I' ? -1 : 0 };
    if (this.fits(piece)) {
      this.active = piece;
    } else {
      this.active = null;
      this.gameOver = true;
    }
  }

  fits(piece) {
    for (const [x, y] of cells(piece)) {
      if (x < 0 || x >= WIDTH || y >= HEIGHT || (y >= 0 && this.board[y][x])) return false;
    }
    return true;
  }

  move(dx) {
    if (!this.active || (dx !== -1 && dx !== 1)) return false;
    return this.tryPiece({ ...this.active, x: this.active.x + dx });
  }

  rotate(direction = 1) {
    if (!this.active || (direction !== -1 && direction !== 1)) return false;
    if (this.active.type === 'O') return true;
    const { shape, x, y } = this.active;
    const n = shape.length;
    const rotated = shape.map((_, row) => shape.map((_, col) => (
      direction === 1 ? shape[n - 1 - col][row] : shape[col][n - 1 - row]
    )).join(''));
    return KICKS.some(([dx, dy]) => this.tryPiece({ ...this.active, shape: rotated, x: x + dx, y: y + dy }));
  }

  tryPiece(piece) {
    if (!this.fits(piece)) return false;
    this.active = piece;
    return true;
  }

  // The terminal driver calls tick at the current gravity interval.
  tick() {
    return this.descend(0);
  }

  softDrop() {
    return this.descend(1);
  }

  descend(points) {
    if (!this.active) return false;
    if (this.tryPiece({ ...this.active, y: this.active.y + 1 })) {
      this.score += points;
      return true;
    }
    this.lock();
    return false;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this.tryPiece({ ...this.active, y: this.active.y + 1 })) distance++;
    this.score += distance * 2;
    this.lock();
    return distance;
  }

  lock() {
    const occupied = [...cells(this.active)];
    if (occupied.some(([, y]) => y < 0)) {
      this.active = null;
      this.gameOver = true;
      return;
    }
    for (const [x, y] of occupied) this.board[y][x] = this.active.type;
    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    if (cleared > 0) {
      this.score += LINE_POINTS[cleared] * this.level;
      this.lines += cleared;
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
    }
    this.spawn();
  }

  // Return a renderable snapshot without adding the active piece to the settled board.
  visibleBoard() {
    const snapshot = this.board.map(row => [...row]);
    if (this.active) {
      for (const [x, y] of cells(this.active)) {
        if (y >= 0) snapshot[y][x] = this.active.type;
      }
    }
    return snapshot;
  }
}

module.exports = { Game, WIDTH, HEIGHT };
