export const WIDTH = 10;
export const HEIGHT = 20;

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

const emptyRow = () => Array(WIDTH).fill(null);

// Yield only occupied cells in board coordinates, for collision and rendering.
export function* pieceCells({ x, y, shape }) {
  for (const [row, line] of shape.entries()) {
    for (let col = 0; col < line.length; col++) {
      if (line[col] !== '.') yield [x + col, y + row];
    }
  }
}

export class Game {
  constructor(random = Math.random) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.active = null;
    this.#random = random;
    this.#spawn();
  }

  #random;
  #bag = [];

  #spawn() {
    if (this.#bag.length === 0) {
      this.#bag = Object.keys(SHAPES);
      for (let i = this.#bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.#random() * (i + 1));
        [this.#bag[i], this.#bag[j]] = [this.#bag[j], this.#bag[i]];
      }
    }
    const type = this.#bag.shift();
    const shape = SHAPES[type];
    const piece = { type, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    if (this.#fits(piece)) {
      this.active = piece;
    } else {
      this.active = null;
      this.gameOver = true;
    }
  }

  #fits(piece) {
    for (const [x, y] of pieceCells(piece)) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || this.board[y][x] !== null) {
        return false;
      }
    }
    return true;
  }

  #tryPiece(piece) {
    if (!this.#fits(piece)) return false;
    this.active = piece;
    return true;
  }

  move(dx) {
    if (!this.active || (dx !== -1 && dx !== 1)) return false;
    return this.#tryPiece({ ...this.active, x: this.active.x + dx });
  }

  rotate() {
    if (!this.active || this.active.type === 'O') return false;
    const { shape, x } = this.active;
    const rotated = shape.map((_, row) =>
      shape.map((_, col) => shape[shape.length - 1 - col][row]).join(''),
    );
    // Try simple horizontal kicks so pieces can rotate next to a wall.
    for (const offset of [0, -1, 1, -2, 2]) {
      if (this.#tryPiece({ ...this.active, x: x + offset, shape: rotated })) return true;
    }
    return false;
  }

  #stepDown() {
    return this.#tryPiece({ ...this.active, y: this.active.y + 1 });
  }

  #lock() {
    for (const [x, y] of pieceCells(this.active)) this.board[y][x] = this.active.type;
    const remaining = this.board.filter((row) => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    if (cleared > 0) this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
    this.lines += cleared;
    this.score += LINE_POINTS[cleared];
    this.#spawn();
  }

  // The terminal drives gravity by calling tick on a timer.
  tick() {
    if (this.active && !this.#stepDown()) this.#lock();
  }

  softDrop() {
    if (!this.active) return;
    if (this.#stepDown()) this.score += 1;
    else this.#lock();
  }

  hardDrop() {
    if (!this.active) return;
    while (this.#stepDown()) this.score += 2;
    this.#lock();
  }
}
