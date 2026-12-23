'use strict';

const { emitKeypressEvents } = require('node:readline');
const Game = require('./game');
const layout = require('./render');

function main() {
  const { stdin, stdout } = process;
  const game = new Game();
  const wasRaw = stdin.isRaw;
  let stopped = false;
  let playable;
  let gravity;

  function render() {
    const frame = layout(game, stdout.columns || Infinity, stdout.rows || Infinity);
    playable = frame.playable;
    // Clear each row before writing. CR cancels pending wrap at the right margin.
    // A paused frame also clears the board left behind by a terminal resize.
    stdout.write(stdout.isTTY
      ? `\x1b[H${playable ? '' : '\x1b[J'}${frame.lines.map(line => `\x1b[K${line}`).join('\r\n')}`
      : `${frame.lines.join('\n')}\n`);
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
