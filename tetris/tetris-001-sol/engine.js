'use strict';

const WIDTH = 10;
const HEIGHT = 20;

// I and O use a 4×4 and 2×2 rotation box; the rest use 3×3 boxes.
const SHAPES = {
  I: ['....', 'IIII', '....', '....'],
  J: ['J..', 'JJJ', '...'],
  L: ['..L', 'LLL', '...'],
  O: ['OO', 'OO'],
  S: ['.SS', 'SS.', '...'],
  T: ['.T.', 'TTT', '...'],
  Z: ['ZZ.', '.ZZ', '...'],
};
const TYPES = Object.keys(SHAPES);
const LINE_POINTS = [0, 100, 300, 500, 800];

function emptyRow() {
  return Array(WIDTH).fill(null);
}

function pieceCells({ type, rotation, x, y }) {
  const shape = SHAPES[type];
  const size = shape.length;
  const cells = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (shape[row][col] === '.') continue;
      let dx = col;
      let dy = row;
      for (let i = 0; i < rotation; i++) {
        [dx, dy] = [size - 1 - dy, dx];
      }
      cells.push({ x: x + dx, y: y + dy, type });
    }
  }
  return cells;
}

class Tetris {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.reset();
  }

  reset() {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.bag = [];
    this.nextType = this._draw();
    this._spawn();
  }

  get level() {
    return 1 + Math.floor(this.lines / 10);
  }

  get gravityMs() {
    return Math.max(80, Math.round(800 * 0.8 ** (this.level - 1)));
  }

  _draw() {
    if (this.bag.length === 0) {
      this.bag = [...TYPES];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  _spawn() {
    const type = this.nextType;
    this.nextType = this._draw();
    const x = Math.floor((WIDTH - SHAPES[type].length) / 2);
    const piece = { type, rotation: 0, x, y: type === 'I' ? -1 : 0 };
    this.active = this._fits(piece) ? piece : null;
    this.gameOver = this.active === null;
  }

  _fits(piece) {
    return pieceCells(piece).every(({ x, y }) => (
      x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || !this.board[y][x])
    ));
  }

  _shift(dx, dy) {
    if (!this.active) return false;
    const candidate = { ...this.active, x: this.active.x + dx, y: this.active.y + dy };
    if (!this._fits(candidate)) return false;
    this.active = candidate;
    return true;
  }

  moveLeft() {
    return this._shift(-1, 0);
  }

  moveRight() {
    return this._shift(1, 0);
  }

  rotate(clockwise = true) {
    if (!this.active || this.active.type === 'O') return false;
    const rotation = (this.active.rotation + (clockwise ? 1 : 3)) % 4;
    // Try the original position first, then kicks for nearby walls or the floor.
    const kicks = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1],
      [-1, -1], [1, -1], [0, -2]];
    for (const [dx, dy] of kicks) {
      const candidate = { ...this.active, rotation, x: this.active.x + dx, y: this.active.y + dy };
      if (this._fits(candidate)) {
        this.active = candidate;
        return true;
      }
    }
    return false;
  }

  // A gravity step descends one row, or locks on contact if descent is blocked.
  tick() {
    if (!this.active) return false;
    if (this._shift(0, 1)) return true;
    this._lock();
    return false;
  }

  softDrop() {
    const moved = this.tick();
    if (moved) this.score++;
    return moved;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this._shift(0, 1)) distance++;
    this.score += 2 * distance;
    this._lock();
    return distance;
  }

  _lock() {
    const cells = pieceCells(this.active);
    if (cells.some(({ y }) => y < 0)) {
      this.active = null;
      this.gameOver = true;
      return;
    }
    for (const { x, y, type } of cells) this.board[y][x] = type;

    const remaining = this.board.filter(row => row.some(cell => cell === null));
    const cleared = HEIGHT - remaining.length;
    if (cleared) {
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.score += LINE_POINTS[cleared] * this.level;
      this.lines += cleared;
    }
    this._spawn();
  }

  activeCells() {
    return this.active ? pieceCells(this.active) : [];
  }
}

module.exports = { Tetris, WIDTH, HEIGHT };
