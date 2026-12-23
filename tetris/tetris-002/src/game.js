'use strict';

const WIDTH = 10;
const HEIGHT = 20;
const SHAPES = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
  [[1, 1, 0], [0, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const emptyRow = () => Array(WIDTH).fill(0);

class Game {
  constructor(random = Math.random) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.random = random;
    this.bag = [];
    this.spawn();
  }

  spawn() {
    // Shuffle one of each tetromino before dealing the next seven pieces.
    if (this.bag.length === 0) {
      this.bag = [...SHAPES].reverse();
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const shape = this.bag.pop();
    this.piece = { shape, x: Math.floor((WIDTH - shape[0].length) / 2), y: 0 };
    this.over = !this.fits(this.piece);
  }

  fits({ shape, x, y }) {
    return shape.every((row, dy) => row.every((cell, dx) => {
      if (!cell) return true;
      const col = x + dx;
      const line = y + dy;
      return col >= 0 && col < WIDTH && line >= 0 && line < HEIGHT && !this.board[line][col];
    }));
  }

  move(dx, dy) {
    if (this.over) return false;
    const next = { ...this.piece, x: this.piece.x + dx, y: this.piece.y + dy };
    if (!this.fits(next)) return false;
    this.piece = next;
    return true;
  }

  rotate() {
    if (this.over) return false;
    const { shape, x } = this.piece;
    const rotated = shape[0].map((_, col) => shape.map(row => row[col]).reverse());
    // Try short horizontal kicks when the rotated piece hits a wall or stack.
    for (const offset of [0, -1, 1, -2, 2]) {
      const next = { ...this.piece, x: x + offset, shape: rotated };
      if (this.fits(next)) {
        this.piece = next;
        return true;
      }
    }
    return false;
  }

  step() {
    if (!this.over && !this.move(0, 1)) this.#lock();
  }

  #lock() {
    const { shape, x, y } = this.piece;
    shape.forEach((row, dy) => row.forEach((cell, dx) => {
      if (cell) this.board[y + dy][x + dx] = cell;
    }));
    this.board = this.board.filter(row => !row.every(Boolean));
    const cleared = HEIGHT - this.board.length;
    for (let i = 0; i < cleared; i++) this.board.unshift(emptyRow());
    this.score += LINE_SCORES[cleared];
    this.spawn();
  }

  drop() {
    if (this.over) return;
    while (this.move(0, 1)) continue;
    this.#lock();
  }

  view() {
    const board = this.board.map(row => [...row]);
    if (!this.over) {
      const { shape, x, y } = this.piece;
      shape.forEach((row, dy) => row.forEach((cell, dx) => {
        if (cell) board[y + dy][x + dx] = cell;
      }));
    }
    return board;
  }
}

module.exports = Game;
