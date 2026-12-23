const readline = require('node:readline');
const { Game } = require('./game');
const { renderGame, MIN_COLUMNS, MIN_ROWS } = require('./display');

const { stdin, stdout } = process;

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('Tetris needs an interactive terminal. Run npm start in a terminal.');
  process.exitCode = 1;
} else {
  play(stdin, stdout);
}

function play(input, output) {
  const wasRaw = input.isRaw;
  const color = !('NO_COLOR' in process.env) && process.env.TERM !== 'dumb';
  let game = new Game();
  let timer = null;
  let closed = false;

  function hasRoom() {
    return output.columns >= MIN_COLUMNS && output.rows >= MIN_ROWS;
  }

  function update() {
    const ready = hasRoom();
    const rows = ready ? renderGame(game, { color }) : [
      `Resize to ${MIN_COLUMNS}x${MIN_ROWS} (Q quits)`.slice(0, output.columns),
    ];
    // Erase each line before writing it. No final newline: row 24 must not scroll.
    output.write(`\x1b[H\x1b[2K${rows.join('\r\n\x1b[2K')}`);
    if (!ready || game.gameOver) {
      clearTimeout(timer);
      timer = null;
    } else if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        if (hasRoom()) game.tick();
        update();
      }, Math.max(100, 800 - 65 * (game.level - 1)));
    }
  }

  function onKey(_text, key) {
    if (key.name === 'q') return quit(0);
    if (key.ctrl && key.name === 'c') return quit(130);
    if (key.ctrl || key.meta || !hasRoom()) return;

    if (game.gameOver) {
      if (key.name !== 'r') return;
      game = new Game();
    } else {
      switch (key.name) {
        case 'left': game.move(-1); break;
        case 'right': game.move(1); break;
        case 'up': game.rotate(); break;
        case 'down': game.softDrop(); break;
        case 'space': game.hardDrop(); break;
        default: return;
      }
    }
    update();
  }

  function onResize() {
    output.write('\x1b[2J');
    update();
  }

  const signals = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
  const handlers = Object.entries(signals).map(([signal, code]) => [signal, () => quit(code)]);

  function cleanup() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    input.off('keypress', onKey);
    input.pause();
    output.off('resize', onResize);
    for (const [signal, handler] of handlers) process.off(signal, handler);
    input.setRawMode(wasRaw);
    output.write('\x1b[?1049l\x1b[?25h');
  }

  function quit(code) {
    process.exitCode = code;
    cleanup();
  }

  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  process.once('exit', cleanup);
  for (const [signal, handler] of handlers) process.once(signal, handler);
  output.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  input.on('keypress', onKey);
  output.on('resize', onResize);
  input.resume();
  update();
}
