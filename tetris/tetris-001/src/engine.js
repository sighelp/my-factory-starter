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
// Try the original position first, then nearby positions at walls and floors.
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];

const emptyRow = () => Array(WIDTH).fill(null);

function* occupiedCells(piece) {
  for (let row = 0; row < piece.shape.length; row++) {
    for (let col = 0; col < piece.shape[row].length; col++) {
      if (piece.shape[row][col] !== '.') yield [piece.x + col, piece.y + row];
    }
  }
}

function rotateShape(shape, direction) {
  const size = shape.length;
  return shape.map((row, y) => Array.from(row, (_, x) => (
    direction === 1 ? shape[size - 1 - x][y] : shape[x][size - 1 - y]
  )).join(''));
}

class Game {
  constructor({ random = Math.random } = {}) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.active = null;
    this.random = random;
    this.bag = [];
    this.spawn();
  }

  get level() {
    return 1 + Math.floor(this.lines / 10);
  }

  spawn() {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const type = this.bag.shift();
    const shape = [...SHAPES[type]];
    const piece = { type, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    if (this.collides(piece)) {
      this.endGame();
    } else {
      this.active = piece;
    }
  }

  collides(piece) {
    for (const [x, y] of occupiedCells(piece)) {
      if (x < 0 || x >= WIDTH || y >= HEIGHT || (y >= 0 && this.board[y][x] !== null)) {
        return true;
      }
    }
    return false;
  }

  tryPlace(piece) {
    if (this.collides(piece)) return false;
    this.active = piece;
    return true;
  }

  move(direction) {
    if (this.gameOver || (direction !== -1 && direction !== 1)) return false;
    return this.tryPlace({ ...this.active, x: this.active.x + direction });
  }

  rotate(direction = 1) {
    if (this.gameOver || (direction !== -1 && direction !== 1)) return false;
    if (this.active.type === 'O') return true;
    const { x, y } = this.active;
    const shape = rotateShape(this.active.shape, direction);
    return KICKS.some(([dx, dy]) => this.tryPlace({ ...this.active, shape, x: x + dx, y: y + dy }));
  }

  tick() {
    return this.stepDown(0);
  }

  softDrop() {
    return this.stepDown(1);
  }

  stepDown(points) {
    if (this.gameOver) return false;
    if (this.tryPlace({ ...this.active, y: this.active.y + 1 })) {
      this.score += points;
      return true;
    }
    this.lock();
    return false;
  }

  hardDrop() {
    if (this.gameOver) return 0;
    let distance = 0;
    while (this.tryPlace({ ...this.active, y: this.active.y + 1 })) distance++;
    this.score += distance * 2;
    this.lock();
    return distance;
  }

  lock() {
    const cells = [...occupiedCells(this.active)];
    if (cells.some(([, y]) => y < 0)) {
      this.endGame();
      return;
    }
    for (const [x, y] of cells) this.board[y][x] = this.active.type;
    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    if (cleared) {
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.score += LINE_POINTS[cleared] * this.level;
      this.lines += cleared;
    }
    this.spawn();
  }

  endGame() {
    this.gameOver = true;
    this.active = null;
  }

  // Return a rendering snapshot without mixing the falling piece into the stack.
  getGrid() {
    const grid = this.board.map(row => [...row]);
    if (this.active) {
      for (const [x, y] of occupiedCells(this.active)) {
        if (y >= 0) grid[y][x] = this.active.type;
      }
    }
    return grid;
  }
}

module.exports = { Game, WIDTH, HEIGHT };
