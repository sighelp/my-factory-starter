import { emitKeypressEvents } from 'node:readline';
import { FRAME_HEIGHT, FRAME_WIDTH, render } from './display.js';
import { createGame, gravityMs, step } from './tetris.js';

const { stdin, stdout } = process;
const actions = new Map([
  ['left', 'left'], ['right', 'right'], ['down', 'softDrop'],
  ['up', 'rotateCW'], ['x', 'rotateCW'], ['z', 'rotateCCW'], ['space', 'hardDrop'],
]);

if (stdin.isTTY && stdout.isTTY) {
  play();
} else {
  console.error('Tetris needs an interactive terminal. Run npm start in a terminal window.');
  process.exitCode = 1;
}

function play() {
  const color = !process.env.NO_COLOR && process.env.TERM !== 'dumb';
  const wasRaw = stdin.isRaw;
  let game = createGame();
  let paused = false;
  let timer;
  let closed = false;
  const fits = () => stdout.columns >= FRAME_WIDTH && stdout.rows >= FRAME_HEIGHT;

  function draw(clear = false) {
    if (!fits()) {
      const notice = `Resize to ${FRAME_WIDTH}×${FRAME_HEIGHT} or press Q to quit.`;
      stdout.write(`\x1b[2J\x1b[H${notice.slice(0, stdout.columns)}`);
      return;
    }
    const pad = ' '.repeat(Math.floor((stdout.columns - FRAME_WIDTH) / 2));
    const frame = render(game, { color, paused }).map((row) => `\x1b[2K${pad}${row}`);
    // No trailing newline: row 24 may already be the bottom of the terminal.
    stdout.write(`${clear ? '\x1b[2J' : ''}\x1b[H${frame.join('\r\n')}`);
  }

  function schedule() {
    clearTimeout(timer);
    if (game.gameOver || paused || !fits()) return;
    timer = setTimeout(() => {
      if (fits()) {
        game = step(game, 'tick');
        draw();
      }
      schedule();
    }, gravityMs(game.level));
  }

  function resize() {
    draw(true);
    schedule();
  }

  function onKey(_text, key) {
    if (closed || !key) return;
    if (key.ctrl && key.name === 'c') return close();
    if (key.ctrl || key.meta) return;
    if (key.name === 'q' || key.name === 'escape') return close();
    if (!fits()) return;

    if (key.name === 'r' && game.gameOver) {
      game = createGame();
      paused = false;
      draw();
      schedule();
    } else if (key.name === 'p' && !game.gameOver) {
      paused = !paused;
      draw();
      schedule();
    } else if (!paused && actions.has(key.name)) {
      const next = step(game, actions.get(key.name));
      if (next === game) return;
      const locked = next.board !== game.board || next.gameOver;
      game = next;
      draw();
      if (locked) schedule();
    }
  }

  const signals = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
  function onSignal(signal) {
    process.exitCode = signals[signal];
    close();
  }

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    stdin.off('keypress', onKey);
    stdin.off('end', close);
    stdout.off('resize', resize);
    for (const signal of Object.keys(signals)) process.off(signal, onSignal);
    process.off('exit', close);
    try {
      stdin.setRawMode(wasRaw);
    } finally {
      stdin.pause();
      stdout.write('\x1b[?25h\x1b[?1049l');
    }
  }

  stdin.setRawMode(true);
  process.once('exit', close);
  for (const signal of Object.keys(signals)) process.on(signal, onSignal);
  emitKeypressEvents(stdin);
  stdin.on('keypress', onKey);
  stdin.once('end', close);
  stdout.on('resize', resize);
  stdout.write('\x1b[?1049h\x1b[?25l');
  draw(true);
  schedule();
}
