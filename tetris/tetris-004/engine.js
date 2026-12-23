'use strict';

const WIDTH = 10;
const HEIGHT = 20;

// Square rotation boxes keep the pivot fixed as each piece turns.
const SHAPES = {
  I: ['....', 'IIII', '....', '....'],
  J: ['J..', 'JJJ', '...'],
  L: ['..L', 'LLL', '...'],
  O: ['OO', 'OO'],
  S: ['.SS', 'SS.', '...'],
  T: ['.T.', 'TTT', '...'],
  Z: ['ZZ.', '.ZZ', '...'],
};

function orientations(shape) {
  const result = [];
  let matrix = shape.map(row => [...row]);
  for (let turn = 0; turn < 4; turn++) {
    result.push(matrix.flatMap((row, y) =>
      row.flatMap((cell, x) => cell === '.' ? [] : [[x, y]])));
    const previous = matrix;
    matrix = previous.map((row, y) => row.map((_, x) =>
      previous[previous.length - 1 - x][y]));
  }
  return result;
}

const PIECES = Object.fromEntries(Object.entries(SHAPES).map(([type, shape]) =>
  [type, orientations(shape)]));
const LINE_POINTS = [0, 100, 300, 500, 800];
// Try the current pivot first, then make room near walls or the floor.
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];
const emptyRow = () => Array(WIDTH).fill(null);

class Tetris {
  constructor(random = Math.random) {
    this.random = random;
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.bag = [];
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.active = null;
    this.#spawn();
  }

  // The board contains only locked blocks. Use cells() to overlay the active piece.
  cells(piece = this.active) {
    if (!piece) return [];
    return PIECES[piece.type][piece.turn].map(([x, y]) => [piece.x + x, piece.y + y]);
  }

  fits(piece) {
    return this.cells(piece).every(([x, y]) =>
      x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || this.board[y][x] === null));
  }

  #spawn() {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const type = this.bag.pop();
    const piece = {
      type,
      turn: 0,
      x: Math.floor((WIDTH - SHAPES[type].length) / 2),
      y: type === 'I' ? -1 : 0,
    };
    if (this.fits(piece)) {
      this.active = piece;
    } else {
      this.#endGame();
    }
  }

  #endGame() {
    this.active = null;
    this.gameOver = true;
  }

  #tryPosition(piece) {
    if (!this.fits(piece)) return false;
    this.active = piece;
    return true;
  }

  move(direction) {
    if (!this.active || (direction !== -1 && direction !== 1)) return false;
    return this.#tryPosition({ ...this.active, x: this.active.x + direction });
  }

  rotate(direction = 1) {
    const piece = this.active;
    if (!piece || (direction !== -1 && direction !== 1)) return false;
    if (piece.type === 'O') return true;
    const turn = (piece.turn + direction + 4) % 4;
    return KICKS.some(([dx, dy]) => this.#tryPosition({
      ...piece, turn, x: piece.x + dx, y: piece.y + dy,
    }));
  }

  // Advance gravity, or award one point for a successful player-controlled step.
  step(soft = false) {
    if (!this.active) return false;
    if (this.#tryPosition({ ...this.active, y: this.active.y + 1 })) {
      if (soft) this.score++;
      return true;
    }
    this.#lock();
    return false;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this.#tryPosition({ ...this.active, y: this.active.y + 1 })) distance++;
    this.score += distance * 2;
    this.#lock();
    return distance;
  }

  #lock() {
    const cells = this.cells();
    if (cells.some(([, y]) => y < 0)) {
      this.#endGame();
      return;
    }
    for (const [x, y] of cells) this.board[y][x] = this.active.type;
    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    if (cleared) {
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.lines += cleared;
      this.score += LINE_POINTS[cleared];
    }
    this.#spawn();
  }
}

module.exports = { Tetris, WIDTH, HEIGHT };
