'use strict';

const readline = require('node:readline');
const { Game, WIDTH } = require('./engine');

const BORDER = `+${'-'.repeat(WIDTH * 2)}+`;
const CONTROLS = 'Left/Right: move  Up: turn  Down: soft drop  Space: hard drop  Q: quit';

function renderFrame(game) {
  const board = game.getGrid().map(row => `|${row.map(cell => cell ? '[]' : '  ').join('')}|`);
  return [
    BORDER,
    ...board,
    BORDER,
    `Score: ${game.score}  Lines: ${game.lines}  Level: ${game.level}`,
    game.gameOver ? 'GAME OVER   R: restart   Q: quit' : CONTROLS,
  ];
}

function run() {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error('Tetris needs an interactive terminal.');
    process.exitCode = 1;
    return;
  }

  let game = new Game();
  let timer;
  let fits;
  const wasRaw = stdin.isRaw;

  function draw() {
    const frame = renderFrame(game);
    const width = Math.max(CONTROLS.length, ...frame.map(line => line.length));
    fits = (!stdout.rows || stdout.rows >= frame.length)
      && (!stdout.columns || stdout.columns >= width);
    const lines = fits ? frame : [`Resize to ${width}x${frame.length} (Q quits)`.slice(0, stdout.columns || width)];
    // Erase each old line's suffix without printing a newline below the frame.
    stdout.write(`\x1b[H${lines.join('\x1b[K\r\n')}\x1b[J`);
  }

  function scheduleGravity() {
    clearTimeout(timer);
    if (!fits || game.gameOver) return;
    const delay = Math.max(80, 800 - (game.level - 1) * 65);
    timer = setTimeout(() => {
      game.tick();
      draw();
      scheduleGravity();
    }, delay);
  }

  function refresh() {
    draw();
    scheduleGravity();
  }

  function onKey(_, key) {
    if (!key) return;
    if (key.name === 'q' || (key.ctrl && key.name === 'c')) return stop();
    if (!fits) return;
    if (game.gameOver) {
      if (key.name === 'r') {
        game = new Game();
        refresh();
      }
      return;
    }
    switch (key.name) {
      case 'left': game.move(-1); break;
      case 'right': game.move(1); break;
      case 'up': game.rotate(); break;
      case 'down':
        if (!game.softDrop()) return refresh();
        break;
      case 'space': game.hardDrop(); return refresh();
      default: return;
    }
    draw();
  }

  function stop() {
    clearTimeout(timer);
    stdin.off('keypress', onKey);
    stdout.off('resize', refresh);
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write('\x1b[?25h\x1b[?1049l');
  }

  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKey);
  stdout.on('resize', refresh);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  stdout.write('\x1b[?1049h\x1b[?25l');
  stdin.resume();
  refresh();
}

if (require.main === module) run();

module.exports = { renderFrame };
