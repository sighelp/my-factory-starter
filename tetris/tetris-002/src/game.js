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

class Game {
  constructor() {
    this.board = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(0));
    this.score = 0;
    this.spawn();
  }

  spawn() {
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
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
    if (this.over) return;
    const { shape } = this.piece;
    const rotated = shape[0].map((_, col) => shape.map(row => row[col]).reverse());
    const next = { ...this.piece, shape: rotated };
    if (this.fits(next)) this.piece = next;
  }

  step() {
    if (this.over || this.move(0, 1)) return;
    const { shape, x, y } = this.piece;
    shape.forEach((row, dy) => row.forEach((cell, dx) => {
      if (cell) this.board[y + dy][x + dx] = cell;
    }));
    this.board = this.board.filter(row => !row.every(Boolean));
    const cleared = HEIGHT - this.board.length;
    for (let i = 0; i < cleared; i++) this.board.unshift(Array(WIDTH).fill(0));
    this.score += [0, 100, 300, 500, 800][cleared];
    this.spawn();
  }

  drop() {
    while (this.move(0, 1)) continue;
    this.step();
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
