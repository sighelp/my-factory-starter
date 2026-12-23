export const WIDTH = 10;
export const HEIGHT = 20;
export const PIECES = Object.freeze(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);

const initialCells = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
};

const shapes = Object.fromEntries(PIECES.map((type) => {
  const rotations = [initialCells[type]];
  for (let i = 1; i < 4; i++) {
    const edge = type === 'I' ? 3 : 2;
    rotations.push(type === 'O' ? rotations[0] : rotations[i - 1].map(([x, y]) => [edge - y, x]));
  }
  return [type, rotations];
}));

// Super Rotation System offsets, with positive y pointing upward in the tables.
const kicks = {
  '01': [[-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[1, 0], [1, -1], [0, 2], [1, 2]],
  '21': [[-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '03': [[1, 0], [1, 1], [0, -2], [1, -2]],
};
const iKicks = {
  '01': [[-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[2, 0], [-1, 0], [2, 1], [-1, -2]],
  '32': [[-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[1, 0], [-2, 0], [1, -2], [-2, 1]],
  '03': [[-1, 0], [2, 0], [-1, 2], [2, -1]],
};

const linePoints = [0, 100, 300, 500, 800];
const emptyRow = () => Array(WIDTH).fill(null);

export function cells(piece) {
  if (!piece) return [];
  return shapes[piece.type][piece.rotation].map(([x, y]) => [x + piece.x, y + piece.y]);
}

function fits(board, piece) {
  return cells(piece).every(([x, y]) =>
    x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || board[y][x] === null));
}

function shuffledBag(random) {
  const bag = [...PIECES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function spawn(state, random) {
  const [type, ...queue] = state.queue;
  const active = { type, x: 3, y: 0, rotation: 0 };
  if (!fits(state.board, active)) return { ...state, active: null, gameOver: true };
  return { ...state, active, queue: queue.length ? queue : shuffledBag(random) };
}

export function createGame(random = Math.random) {
  return spawn({
    board: Array.from({ length: HEIGHT }, emptyRow),
    queue: shuffledBag(random),
    score: 0,
    lines: 0,
    level: 1,
    gameOver: false,
  }, random);
}

export function gravityMs(level) {
  return Math.max(80, Math.round(800 * 0.8 ** (level - 1)));
}

function lock(state, piece, random) {
  const occupied = cells(piece);
  if (occupied.some(([, y]) => y < 0)) return { ...state, active: null, gameOver: true };

  const board = state.board.map((row) => [...row]);
  for (const [x, y] of occupied) board[y][x] = piece.type;
  const remaining = board.filter((row) => row.includes(null));
  const cleared = HEIGHT - remaining.length;
  const lines = state.lines + cleared;
  return spawn({
    ...state,
    board: [...Array.from({ length: cleared }, emptyRow), ...remaining],
    score: state.score + linePoints[cleared] * state.level,
    lines,
    level: Math.floor(lines / 10) + 1,
  }, random);
}

function rotate(state, direction) {
  const { active, board } = state;
  if (active.type === 'O') return state;
  const rotation = (active.rotation + direction + 4) % 4;
  const offsets = (active.type === 'I' ? iKicks : kicks)[`${active.rotation}${rotation}`];
  for (const [dx, dy] of [[0, 0], ...offsets]) {
    const candidate = { ...active, rotation, x: active.x + dx, y: active.y - dy };
    if (fits(board, candidate)) return { ...state, active: candidate };
  }
  return state;
}

// Share the collision rules between hard drop and its on-screen preview.
export function landingPiece(state) {
  if (!state.active) return null;
  const landing = { ...state.active };
  while (fits(state.board, { ...landing, y: landing.y + 1 })) landing.y++;
  return landing;
}

// Apply one input or gravity tick without mutating the previous state.
export function step(state, action, random = Math.random) {
  if (state.gameOver) return state;
  const { active, board } = state;
  switch (action) {
    case 'left':
    case 'right': {
      const next = { ...active, x: active.x + (action === 'left' ? -1 : 1) };
      return fits(board, next) ? { ...state, active: next } : state;
    }
    case 'rotateCW': return rotate(state, 1);
    case 'rotateCCW': return rotate(state, -1);
    case 'tick':
    case 'softDrop': {
      const next = { ...active, y: active.y + 1 };
      if (!fits(board, next)) return lock(state, active, random);
      return { ...state, active: next, score: state.score + (action === 'softDrop' ? 1 : 0) };
    }
    case 'hardDrop': {
      const landing = landingPiece(state);
      return lock({ ...state, score: state.score + 2 * (landing.y - active.y) }, landing, random);
    }
    default: return state;
  }
}
