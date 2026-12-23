'use strict';

const readline = require('node:readline');
const { Tetris, WIDTH } = require('./engine');

const GRAVITY_MS = 550;
const BORDER = `+${'-'.repeat(WIDTH * 2)}+`;
const CONTROLS = 'Left/Right: move  Up: turn  Down: soft drop  Space: drop  Q: quit';

function play(input, output) {
  const game = new Tetris();
  let gravity;
  let closed = false;

  function render() {
    const board = game.board.map(row => row.slice());
    for (const [x, y] of game.cells()) {
      if (y >= 0) board[y][x] = game.active.type;
    }
    const score = `Score: ${game.score}  Lines: ${game.lines}`;
    const rows = [
      game.gameOver ? `GAME OVER  ${score}` : score,
      BORDER,
      ...board.map(row => `|${row.map(cell => cell ? cell.repeat(2) : '  ').join('')}|`),
      BORDER,
      CONTROLS,
    ];
    const width = output.columns || 80;
    // Clear before painting each row, and never write a newline after row 24.
    output.write('\x1b[H' + rows.map(row => '\x1b[2K' + row.slice(0, width)).join('\r\n'));
    if (game.gameOver) clearInterval(gravity);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(gravity);
    input.off('keypress', onKey);
    input.off('end', close);
    output.off('resize', render);
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
    process.off('exit', close);
    if (input.isRaw) input.setRawMode(false);
    input.pause();
    output.write('\x1b[?25h\x1b[?1049l');
  }

  function interrupt() {
    process.exitCode = 130;
    close();
  }

  function terminate() {
    process.exitCode = 143;
    close();
  }

  function onKey(_, key) {
    if (key.ctrl && key.name === 'c') return interrupt();
    if (key.name === 'q' || (key.ctrl && key.name === 'd')) return close();
    if (game.gameOver) return;
    switch (key.name) {
      case 'left': game.move(-1); break;
      case 'right': game.move(1); break;
      case 'up': game.rotate(); break;
      case 'down': game.step(true); break;
      case 'space': game.hardDrop(); break;
      default: return;
    }
    render();
  }

  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  process.once('exit', close);
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', terminate);
  input.once('end', close);
  input.on('keypress', onKey);
  output.on('resize', render);
  output.write('\x1b[?1049h\x1b[?25l');
  input.resume();
  gravity = setInterval(() => {
    game.step();
    render();
  }, GRAVITY_MS);
  render();
}

if (process.stdin.isTTY && process.stdout.isTTY) {
  play(process.stdin, process.stdout);
} else {
  console.error('Terminal Tetris requires an interactive terminal.');
  process.exitCode = 1;
}
