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
const TYPES = Object.keys(SHAPES);
const LINE_POINTS = [0, 100, 300, 500, 800];
const emptyRow = () => Array(WIDTH).fill(null);

function orientations(shape) {
  const size = shape.length;
  let cells = shape.flatMap((row, y) =>
    [...row].flatMap((cell, x) => cell === '.' ? [] : [[x, y]]));
  return Array.from({ length: 4 }, () => {
    const result = cells;
    cells = cells.map(([x, y]) => [size - 1 - y, x]);
    return result;
  });
}

const ROTATIONS = Object.fromEntries(TYPES.map(type => [type, orientations(SHAPES[type])]));
// Try the unshifted rotation first, then simple wall and floor kicks.
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];

class Game {
  constructor({ random = Math.random } = {}) {
    this.#random = random;
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.#spawn();
  }

  #bag = [];
  #random;

  get level() {
    return 1 + Math.floor(this.lines / 10);
  }

  getActiveCells(piece = this.active) {
    if (!piece) return [];
    return ROTATIONS[piece.type][piece.rotation].map(([x, y]) => [x + piece.x, y + piece.y]);
  }

  #fits(piece) {
    return this.getActiveCells(piece).every(([x, y]) =>
      x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || this.board[y][x] === null));
  }

  #spawn() {
    if (!this.#bag.length) {
      this.#bag = [...TYPES];
      for (let i = this.#bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.#random() * (i + 1));
        [this.#bag[i], this.#bag[j]] = [this.#bag[j], this.#bag[i]];
      }
    }
    const type = this.#bag.pop();
    const piece = { type, rotation: 0, x: Math.floor((WIDTH - SHAPES[type].length) / 2), y: 0 };
    if (this.#fits(piece)) this.active = piece;
    else this.#end();
  }

  move(direction) {
    if (!this.active || (direction !== -1 && direction !== 1)) return false;
    return this.#tryPosition({ ...this.active, x: this.active.x + direction });
  }

  rotate(direction = 1) {
    if (!this.active || (direction !== -1 && direction !== 1)) return false;
    const { x, y, rotation, type } = this.active;
    if (type === 'O') return true;
    return KICKS.some(([dx, dy]) => this.#tryPosition({
      type, rotation: (rotation + direction + 4) % 4, x: x + dx, y: y + dy,
    }));
  }

  #tryPosition(piece) {
    if (!this.#fits(piece)) return false;
    this.active = piece;
    return true;
  }

  tick() {
    if (!this.active) return false;
    if (this.#stepDown()) return true;
    this.#lock();
    return false;
  }

  softDrop() {
    if (!this.tick()) return false;
    this.score++;
    return true;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this.#stepDown()) distance++;
    this.score += 2 * distance;
    this.#lock();
    return distance;
  }

  #stepDown() {
    return this.#tryPosition({ ...this.active, y: this.active.y + 1 });
  }

  #lock() {
    const cells = this.getActiveCells();
    if (cells.some(([, y]) => y < 0)) {
      this.#end();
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
    this.#spawn();
  }

  #end() {
    this.gameOver = true;
    this.active = null;
  }
}

module.exports = { Game, WIDTH, HEIGHT };
