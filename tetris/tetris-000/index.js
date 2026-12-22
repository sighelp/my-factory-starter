const readline = require('node:readline');
const { stdin, stdout } = process;
const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('Tetris needs an interactive terminal.');
  process.exitCode = 1;
} else {
  start();
}

function start() {
  const wasRaw = stdin.isRaw;

  function quit(code) {
    stdin.off('keypress', onKeypress);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write('\x1b[?1049l');
    process.exitCode = code;
  }

  function onKeypress(_text, key) {
    if (key.ctrl && key.name === 'c') quit(130);
    else if (!key.ctrl && key.name === 'q') quit(0);
  }

  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKeypress);
  process.once('SIGINT', () => quit(130));
  process.once('SIGTERM', () => quit(143));
  stdout.write('\x1b[?1049h\x1b[2J\x1b[H' + renderFrame());
  stdin.resume();
}

function renderFrame() {
  const border = '+' + '-'.repeat(BOARD_WIDTH) + '+';
  const emptyRow = '|' + ' '.repeat(BOARD_WIDTH) + '|';
  return [
    'Tetris  Score: 0',
    border,
    ...Array(BOARD_HEIGHT).fill(emptyRow),
    border,
    'Q: Quit',
  ].join('\r\n');
}
