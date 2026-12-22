const readline = require('node:readline');
const { stdin, stdout } = process;
const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;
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

function start() {
  const wasRaw = stdin.isRaw;
  const bag = [];
  const activePiece = spawnPiece(bag);

  function quit(code) {
    stdin.off('keypress', onKeypress);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write('\x1b[?1049l');
    process.exitCode = code;
  }

  function onKeypress(_text, key) {
    if (key.ctrl && key.name === 'c') quit(130);
    else if (!key.ctrl && key.name === 'q') quit(0);
  }

  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKeypress);
  process.once('SIGINT', () => quit(130));
  process.once('SIGTERM', () => quit(143));
  stdout.write('\x1b[?1049h\x1b[2J\x1b[H' + renderFrame(activePiece));
  stdin.resume();
}

function renderFrame(piece) {
  const border = '+' + '-'.repeat(BOARD_WIDTH) + '+';
  const rows = Array.from({ length: BOARD_HEIGHT }, (_, y) => {
    const pieceRow = piece.shape[y - piece.y];
    const cells = Array.from({ length: BOARD_WIDTH }, (_, x) =>
      pieceRow?.[x - piece.x] === '#' ? '#' : ' '
    );
    return '|' + cells.join('') + '|';
  });
  return [
    'Tetris  Score: 0',
    border,
    ...rows,
    border,
    'Q: Quit',
  ].join('\r\n');
}
