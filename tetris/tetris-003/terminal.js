import { emitKeypressEvents } from 'node:readline';
import { Game } from './game.js';
import { DISPLAY_COLUMNS, DISPLAY_ROWS, render } from './display.js';

const { stdin, stdout } = process;
const GRAVITY_MS = 500;

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('Tetris needs an interactive terminal. Run npm start in a terminal.');
  process.exitCode = 1;
} else {
  play();
}

function play() {
  const game = new Game();
  const wasRaw = stdin.isRaw;
  const signals = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
  let timer;
  let inAlternateScreen = false;

  const fits = () => stdout.rows >= DISPLAY_ROWS && stdout.columns >= DISPLAY_COLUMNS;
  function draw() {
    const frame = fits()
      ? render(game).join('\r\n')
      : `Resize to ${DISPLAY_COLUMNS}x${DISPLAY_ROWS} (Q quits)`.slice(0, stdout.columns);
    // No trailing newline: the controls occupy the last row of a 24-row terminal.
    stdout.write(`\x1b[H\x1b[J${frame}`);
    if (game.gameOver) clearInterval(timer);
  }

  function onKey(_text, key) {
    if (!key) return;
    if (key.ctrl && key.name === 'c') return stop(130);
    if (key.name === 'q') return stop(0);
    if (!fits() || game.gameOver) return;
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

  function restore() {
    if (stdin.isRaw !== wasRaw) stdin.setRawMode(wasRaw);
    if (inAlternateScreen) {
      inAlternateScreen = false;
      stdout.write('\x1b[?1049l\x1b[?25h');
    }
  }

  const handlers = Object.entries(signals).map(([signal, code]) => [signal, () => stop(code)]);
  function stop(code = 0) {
    clearInterval(timer);
    stdin.off('keypress', onKey);
    stdin.off('end', stop);
    stdin.pause();
    stdout.off('resize', draw);
    for (const [signal, handler] of handlers) process.off(signal, handler);
    restore();
    process.exitCode = code;
  }

  process.once('exit', restore);
  for (const [signal, handler] of handlers) process.on(signal, handler);
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  inAlternateScreen = true;
  stdout.write('\x1b[?1049h\x1b[?25l');
  stdin.on('keypress', onKey);
  stdin.once('end', stop);
  stdout.on('resize', draw);
  stdin.resume();
  timer = setInterval(() => {
    if (!fits()) return;
    game.tick();
    draw();
  }, GRAVITY_MS);
  draw();
}
