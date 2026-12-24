'use strict';

const { emitKeypressEvents } = require('node:readline');
const { Game, WIDTH } = require('./game');

const CONTROLS = 'Left/Right move  Up rotate  Down drop  Space hard drop  Q quit';
const BORDER = `+${'-'.repeat(WIDTH * 2)}+`;

function frame(game) {
  const board = game.board.map(row => row.map(cell => cell ? '##' : '  '));
  for (const { x, y } of game.activeCells()) board[y][x] = '[]';
  return [
    `Score: ${game.score}  Lines: ${game.lines}${game.gameOver ? '  GAME OVER' : ''}`,
    BORDER,
    ...board.map(row => `|${row.join('')}|`),
    BORDER,
    CONTROLS,
  ];
}

function play() {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error('Tetris needs an interactive terminal.');
    process.exitCode = 1;
    return;
  }

  const game = new Game();
  const wasRaw = stdin.isRaw;
  let fits;
  let gravity;

  function draw() {
    const rows = frame(game);
    const width = Math.max(...rows.map(row => row.length));
    fits = stdout.rows >= rows.length && stdout.columns >= width;
    const visible = fits ? rows : [`Resize to ${width}x${rows.length} to play`.slice(0, stdout.columns)];
    const last = visible.pop();
    // Clear before the final row: at full width the cursor stays on its last cell.
    stdout.write(`\x1b[H${visible.map(row => `${row}\x1b[K\x1b[E`).join('')}\x1b[J${last}`);
    if (game.gameOver) clearInterval(gravity);
  }

  const signals = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };
  const signalHandlers = Object.entries(signals).map(([signal, code]) => [signal, () => quit(code)]);

  function quit(code = 0) {
    clearInterval(gravity);
    stdin.off('keypress', onKey);
    stdin.off('end', quit);
    stdout.off('resize', draw);
    for (const [signal, handler] of signalHandlers) process.off(signal, handler);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write('\x1b[?25h\x1b[?1049l');
    process.exitCode = code;
  }

  function onKey(_, key) {
    if (!key) return;
    if (key.ctrl && key.name === 'c') return quit(130);
    if (key.name === 'q') return quit();
    if (!fits || game.gameOver) return;
    switch (key.name) {
      case 'left': game.move(-1); break;
      case 'right': game.move(1); break;
      case 'up': game.rotate(); break;
      case 'down': game.softDrop(); break;
      case 'space': game.hardDrop(); break;
      default: return;
    }
    draw();
  }

  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKey);
  stdin.on('end', quit);
  stdout.on('resize', draw);
  for (const [signal, handler] of signalHandlers) process.on(signal, handler);
  stdout.write('\x1b[?1049h\x1b[?25l');
  draw();
  gravity = setInterval(() => {
    if (!fits) return;
    game.tick();
    draw();
  }, 600);
  stdin.resume();
}

if (require.main === module) play();
module.exports = { frame };
