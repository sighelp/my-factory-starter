const readline = require('node:readline');
const { stdin, stdout } = process;
const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;
const GRAVITY_MS = 500;
const LINE_CLEAR_POINTS = [0, 100, 300, 500, 800];
const TETROMINOES = [
  ['####'],         // I
  ['#..', '###'],   // J
  ['..#', '###'],   // L
  ['##', '##'],     // O
  ['.##', '##.'],   // S
  ['.#.', '###'],   // T
  ['##.', '.##'],   // Z
];

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('Tetris needs an interactive terminal.');
  process.exitCode = 1;
} else {
  start();
}

function spawnPiece(bag) {
  if (bag.length === 0) {
    bag.push(...TETROMINOES);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }

  const shape = bag.pop();
  return { shape, x: Math.floor((BOARD_WIDTH - shape[0].length) / 2), y: 0 };
}

function canPlace(board, { shape, x, y }) {
  return shape.every((row, dy) => [...row].every((cell, dx) => {
    if (cell !== '#') return true;
    const col = x + dx;
    const line = y + dy;
    return col >= 0 && col < BOARD_WIDTH && line >= 0 && line < BOARD_HEIGHT &&
      board[line][col] === ' ';
  }));
}

function rotateClockwise(shape) {
  return [...shape[0]].map((_, x) => shape.map(row => row[x]).reverse().join(''));
}

function clearFullRows(board) {
  let writeRow = board.length - 1;
  for (let y = writeRow; y >= 0; y--) {
    if (board[y].includes(' ')) board[writeRow--] = board[y];
  }
  const cleared = writeRow + 1;
  while (writeRow >= 0) board[writeRow--] = Array(BOARD_WIDTH).fill(' ');
  return cleared;
}

function start() {
  const wasRaw = stdin.isRaw;
  const board = Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(' '));
  const bag = [];
  let activePiece = spawnPiece(bag);
  let score = 0;

  function quit(code) {
    clearInterval(gravity);
    stdin.off('keypress', onKeypress);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write('\x1b[?1049l');
    process.exitCode = code;
  }

  function redraw() {
    stdout.write('\x1b[H' + renderFrame(board, activePiece, score) + '\x1b[K');
  }

  function stepDown(hardDrop = false) {
    if (!activePiece) return;
    let next = { ...activePiece, y: activePiece.y + 1 };
    while (canPlace(board, next)) {
      activePiece = next;
      if (!hardDrop) return redraw();
      next = { ...activePiece, y: activePiece.y + 1 };
    }
    const { shape, x, y } = activePiece;
    shape.forEach((row, dy) => {
      [...row].forEach((cell, dx) => {
        if (cell === '#') board[y + dy][x + dx] = cell;
      });
    });
    score += LINE_CLEAR_POINTS[clearFullRows(board)];
    const spawned = spawnPiece(bag);
    activePiece = canPlace(board, spawned) ? spawned : null;
    if (!activePiece) clearInterval(gravity);
    redraw();
  }

  function onKeypress(_text, key) {
    if (key.ctrl && key.name === 'c') quit(130);
    else if (!key.ctrl && key.name === 'q') quit(0);
    else if (!key.ctrl && key.name === 'down') stepDown();
    else if (!key.ctrl && key.name === 'space') stepDown(true);
    else if (activePiece && !key.ctrl && ['left', 'right', 'up'].includes(key.name)) {
      const next = key.name === 'up'
        ? { ...activePiece, shape: rotateClockwise(activePiece.shape) }
        : { ...activePiece, x: activePiece.x + (key.name === 'left' ? -1 : 1) };
      if (canPlace(board, next)) {
        activePiece = next;
        redraw();
      }
    }
  }

  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKeypress);
  process.once('SIGINT', () => quit(130));
  process.once('SIGTERM', () => quit(143));
  stdout.write('\x1b[?1049h\x1b[2J');
  redraw();
  const gravity = setInterval(stepDown, GRAVITY_MS);
  stdin.resume();
}

function renderFrame(board, piece, score) {
  const border = '+' + '-'.repeat(BOARD_WIDTH) + '+';
  const rows = board.map((row, y) => {
    const pieceRow = piece?.shape[y - piece.y];
    const cells = row.map((cell, x) => pieceRow?.[x - piece.x] === '#' ? '#' : cell);
    return '|' + cells.join('') + '|';
  });
  return [
    piece ? `Tetris  Score: ${score}` : `Tetris  Final score: ${score}`,
    border,
    ...rows,
    border,
    piece ? 'Left/Right: Move  Up: Rotate  Down: Soft drop  Space: Hard drop  Q: Quit' : 'Game over!  Q: Quit',
  ].join('\r\n');
}
