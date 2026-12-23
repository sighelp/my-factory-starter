'use strict';

const { emitKeypressEvents } = require('node:readline');
const Game = require('./game');

const MOVEMENT = 'Left/Right/Down: move';
const CONTROLS = `${MOVEMENT}  Up: rotate  Space: drop  Q: quit`;
const GAME_OVER = 'Game over! Q: quit';

function main() {
  const { stdin, stdout } = process;
  const game = new Game();
  const wasRaw = stdin.isRaw;
  let stopped = false;
  let playable;
  let gravity;

  function render() {
    const board = game.view();
    const columns = stdout.columns || Infinity;
    const rows = stdout.rows || Infinity;
    const minColumns = board[0].length + 2;
    const minRows = board.length + 4;
    playable = columns >= minColumns && rows >= minRows;
    const fit = (...options) => options.find(text => text.length <= columns)
      ?? options.at(-1).slice(0, columns);

    if (!playable) {
      const status = game.over ? 'Game over!' : 'Paused';
      const message = fit(`${status} - need ${minColumns}x${minRows}; Q: quit`,
        `${status} ${minColumns}x${minRows} Q`, status);
      stdout.write(`\x1b[H\x1b[J${message}`);
      return;
    }

    const wide = columns >= board[0].length * 2 + 2;
    const innerWidth = board[0].length * (wide ? 2 : 1);
    // Printable ASCII keeps one cell per character even in CJK width modes.
    const border = (label = '') => `+${label.padEnd(innerWidth, '-')}+`;
    const filled = wide ? '[]' : '#';
    const empty = wide ? '  ' : ' ';
    let header = fit(`Terminal Tetris  |  Score: ${game.score}`, `Score: ${game.score}`, `S:${game.score}`);
    let top = border();
    let bottom = border();
    let footer = CONTROLS;

    // Narrow terminals share the existing border rows with the key legend.
    if (game.over) {
      footer = GAME_OVER;
      if (columns < GAME_OVER.length) {
        bottom = border('Q: quit');
        footer = 'Game over!';
      }
    } else if (columns < CONTROLS.length) {
      top = border(wide ? 'Up: rotate  Q: quit' : 'Up: rotate');
      bottom = border(wide ? 'Space: drop' : 'Space:drop');
      footer = fit(MOVEMENT, 'Arrows: move');
      if (!wide) {
        const score = game.score;
        header = fit(`Score: ${score}  Q: quit`, `S:${score} Q:quit`, `${score} Q:quit`,
          `${score.toExponential(0).replace('e+', 'e')} Q:quit`);
      }
    }

    const frame = [
      header,
      top,
      ...board.map(row => `|${row.map(cell => cell ? filled : empty).join('')}|`),
      bottom,
      footer,
    ];
    // Clear each row before writing. CR cancels pending wrap at the right margin.
    stdout.write(stdout.isTTY
      ? `\x1b[H${frame.map(line => `\x1b[K${line}`).join('\r\n')}`
      : `${frame.join('\n')}\n`);
    if (game.over) clearInterval(gravity);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(gravity);
    stdin.off('keypress', onKey);
    stdin.off('end', stop);
    stdin.pause();
    if (stdin.isTTY) stdin.setRawMode(wasRaw);
    // A piped stdin can remain open after the player quits.
    stdin.unref?.();
    if (stdout.isTTY) {
      stdout.off('resize', render);
      stdout.write('\x1b[?25h\x1b[?1049l');
    }
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }

  function onKey(_, key) {
    if (key.name === 'q' || (key.ctrl && key.name === 'c')) return stop();
    if (game.over || !playable) return;
    switch (key.name) {
      case 'left': game.move(-1, 0); break;
      case 'right': game.move(1, 0); break;
      case 'down': game.step(); break;
      case 'up': game.rotate(); break;
      case 'space': game.drop(); break;
      default: return;
    }
    render();
  }

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  stdin.on('end', stop);
  emitKeypressEvents(stdin);
  stdin.on('keypress', onKey);
  if (stdin.isTTY) stdin.setRawMode(true);
  if (stdout.isTTY) {
    stdout.write('\x1b[?1049h\x1b[?25l');
    stdout.on('resize', render);
  }
  render();
  gravity = setInterval(() => {
    if (!playable) return;
    game.step();
    render();
  }, 500);
  stdin.resume();
}

main();
