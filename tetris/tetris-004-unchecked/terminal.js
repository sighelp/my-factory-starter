'use strict';

const readline = require('node:readline');
const { Game, WIDTH } = require('./game');

const border = `+${'-'.repeat(WIDTH * 2)}+`;
const controls = 'Left/Right: move | Up: rotate | Down: drop | Space: hard drop | Q: quit';

function draw(game, output) {
  const rows = game.visibleBoard().map(row => `|${row.map(cell => cell ? cell.repeat(2) : '  ').join('')}|`);
  const score = `Score: ${game.score} | Lines: ${game.lines} | Level: ${game.level}`;
  const status = `${game.gameOver ? 'Game over! ' : ''}${score}\x1b[K`;
  // No trailing newline: the controls occupy the last row in a 24-row terminal.
  output.write(`\x1b[H${[border, ...rows, border, status, controls].join('\r\n')}`);
}

function play(input, output) {
  const game = new Game();
  const wasRaw = input.isRaw;
  let timer;
  let stopped = false;

  function stop(code = 0) {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    input.off('keypress', onKey);
    input.setRawMode(wasRaw);
    input.pause();
    output.write('\x1b[?1049l\x1b[?25h');
    if (code) process.exitCode = code;
  }

  function scheduleGravity() {
    clearTimeout(timer);
    if (!game.gameOver) {
      timer = setTimeout(() => {
        game.tick();
        draw(game, output);
        scheduleGravity();
      }, game.gravityMs);
    }
  }

  function onKey(_text, key) {
    if (!key) return;
    if (key.ctrl && key.name === 'c') return stop(130);
    if (key.name === 'q') return stop();
    if (game.gameOver) return;

    switch (key.name) {
      case 'left': game.move(-1); break;
      case 'right': game.move(1); break;
      case 'up': game.rotate(); break;
      case 'down':
        if (!game.softDrop()) scheduleGravity();
        break;
      case 'space':
        game.hardDrop();
        scheduleGravity();
        break;
      default: return;
    }
    draw(game, output);
  }

  process.once('exit', () => stop());
  process.once('SIGINT', () => stop(130));
  process.once('SIGTERM', () => stop(143));
  process.once('SIGHUP', () => stop(129));
  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  output.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  input.on('keypress', onKey);
  input.resume();
  draw(game, output);
  scheduleGravity();
}

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  process.stderr.write('Terminal Tetris needs an interactive terminal.\n');
  process.exitCode = 1;
} else {
  play(process.stdin, process.stdout);
}
