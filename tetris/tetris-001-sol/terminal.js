'use strict';

const readline = require('node:readline');
const { Tetris, WIDTH, HEIGHT } = require('./engine');

const CONTROLS = '←/→ Move  ↓ Soft  ↑/Z Rotate  Space Drop  R Reset  Q Quit';
const GAME_OVER = 'GAME OVER  R Restart  Q Quit';
const DISPLAY_ROWS = HEIGHT + 4;
const DISPLAY_COLUMNS = CONTROLS.length;

function frame(game) {
  const board = game.board.map(row => [...row]);
  for (const { x, y, type } of game.activeCells()) {
    if (y >= 0) board[y][x] = type;
  }

  const border = `+${'-'.repeat(WIDTH * 2)}+`;
  return [
    `TETRIS  Score ${game.score}  Lines ${game.lines}  Lv ${game.level}  Next ${game.nextType}`,
    border,
    ...board.map(row => `|${row.map(cell => cell ? cell.repeat(2) : ' .').join('')}|`),
    border,
    game.gameOver ? GAME_OVER : CONTROLS,
  ];
}

function run() {
  const input = process.stdin;
  const output = process.stdout;
  if (!input.isTTY || !output.isTTY) {
    process.stderr.write('Tetris needs an interactive terminal.\n');
    process.exitCode = 1;
    return;
  }

  const game = new Tetris();
  const wasRaw = input.isRaw;
  const signals = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
  const handlers = {};
  let stopped = false;
  let timer;

  function render() {
    let rows = frame(game);
    const columns = Math.max(DISPLAY_COLUMNS, rows[0].length);
    if (output.rows < DISPLAY_ROWS || output.columns < columns) {
      rows = [`Resize to ${columns}x${DISPLAY_ROWS} (Q quits)`.slice(0, output.columns)];
    }
    // No trailing newline: printing one on the last row would scroll the board.
    output.write(`\x1b[H${rows.map(row => `\x1b[2K${row}`).join('\r\n')}\x1b[J`);
  }

  function scheduleGravity() {
    clearTimeout(timer);
    if (!game.gameOver) {
      timer = setTimeout(() => {
        game.tick();
        render();
        scheduleGravity();
      }, game.gravityMs);
    }
  }

  function stop(code = process.exitCode) {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    input.off('keypress', onKey);
    output.off('resize', render);
    for (const [signal, handler] of Object.entries(handlers)) process.off(signal, handler);
    process.off('exit', stop);
    input.setRawMode(wasRaw);
    input.pause();
    output.write('\x1b[?1049l\x1b[?25h');
    process.exitCode = code;
  }

  function onKey(_text, key = {}) {
    if (key.ctrl && key.name === 'c') return stop(130);
    if (key.name === 'q' || key.name === 'escape') return stop();
    if (key.name === 'r') {
      game.reset();
      scheduleGravity();
    } else {
      if (game.gameOver) return;
      switch (key.name) {
        case 'left': game.moveLeft(); break;
        case 'right': game.moveRight(); break;
        case 'up': game.rotate(); break;
        case 'z': game.rotate(false); break;
        case 'down':
          if (!game.softDrop()) scheduleGravity();
          break;
        case 'space':
          game.hardDrop();
          scheduleGravity();
          break;
        default: return;
      }
    }
    render();
  }

  process.once('exit', stop);
  for (const [signal, code] of Object.entries(signals)) {
    handlers[signal] = () => stop(code);
    process.once(signal, handlers[signal]);
  }
  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  input.on('keypress', onKey);
  output.on('resize', render);
  output.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  input.resume();
  render();
  scheduleGravity();
}

if (require.main === module) run();
module.exports = { frame };
