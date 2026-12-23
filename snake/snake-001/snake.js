'use strict';

const readline = require('node:readline');
const { stdin, stdout } = process;

const WIDTH = 32;
const HEIGHT = 20;
const TICK_MS = 125;
const CONTROLS = 'Arrows/WASD: move | R: restart | Q: quit';
const DIRECTIONS = {
  up: [0, -1], w: [0, -1],
  down: [0, 1], s: [0, 1],
  left: [-1, 0], a: [-1, 0],
  right: [1, 0], d: [1, 0],
};

const cell = (x, y) => y * WIDTH + x;
let snake, direction, nextDirection, food, score, status;

function placeFood() {
  const occupied = new Set(snake);
  const free = [];
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    if (!occupied.has(i)) free.push(i);
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

function reset() {
  const head = cell(WIDTH >> 1, HEIGHT >> 1);
  snake = [head, head - 1, head - 2];
  direction = DIRECTIONS.right;
  nextDirection = null;
  food = placeFood();
  score = 0;
  status = 'Ready';
}

function fits() {
  return stdout.rows >= HEIGHT + 4 && stdout.columns > CONTROLS.length;
}

function render() {
  let lines;
  if (!fits()) {
    lines = [`Resize to ${CONTROLS.length + 1}x${HEIGHT + 4} (Q quits)`
      .slice(0, Math.max(0, stdout.columns - 1))];
  } else {
    const board = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(' '));
    const draw = (pos, glyph) => { board[Math.floor(pos / WIDTH)][pos % WIDTH] = glyph; };
    if (food !== null) draw(food, '*');
    snake.forEach((pos, i) => draw(pos, i === 0 ? '@' : 'o'));
    const border = `+${'-'.repeat(WIDTH)}+`;
    lines = [
      `Score: ${score} | ${status}`,
      border,
      ...board.map(row => `|${row.join('')}|`),
      border,
      CONTROLS,
    ];
  }
  stdout.write(`\x1b[H${lines.join('\x1b[K\r\n')}\x1b[J`);
}

function tick() {
  if (status !== 'Playing' || !fits()) return;
  if (nextDirection) direction = nextDirection;
  nextDirection = null;
  const x = snake[0] % WIDTH + direction[0];
  const y = Math.floor(snake[0] / WIDTH) + direction[1];
  const head = cell(x, y);
  const eats = head === food;
  // The tail vacates its cell this tick unless the snake grows.
  const bodyEnd = snake.length - (eats ? 0 : 1);
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT ||
      snake.slice(0, bodyEnd).includes(head)) {
    status = 'Game over';
  } else {
    snake.unshift(head);
    if (eats) {
      score++;
      food = placeFood();
      if (food === null) status = 'You win!';
    } else {
      snake.pop();
    }
  }
  render();
}

function play() {
  function quit() {
    clearInterval(timer);
    stdin.removeListener('keypress', onKey);
    stdout.removeListener('resize', render);
    stdin.setRawMode(false);
    stdin.pause();
    stdout.write('\x1b[?25h\x1b[?1049l');
  }

  function onKey(_input, key) {
    if (!key) return;
    if (key.name === 'q' || (key.ctrl && key.name === 'c')) return quit();
    if (key.name === 'r') {
      reset();
      render();
      return;
    }
    if (!fits() || (status !== 'Ready' && status !== 'Playing')) return;
    if (!Object.hasOwn(DIRECTIONS, key.name)) return;
    const move = DIRECTIONS[key.name];
    if (nextDirection || (move[0] === -direction[0] && move[1] === -direction[1])) return;
    nextDirection = move;
    status = 'Playing';
  }

  reset();
  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKey);
  stdout.on('resize', render);
  const timer = setInterval(tick, TICK_MS);
  for (const [signal, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]]) {
    process.once(signal, () => {
      process.exitCode = code;
      quit();
    });
  }
  stdout.write('\x1b[?1049h\x1b[?25l');
  render();
}

if (stdin.isTTY && stdout.isTTY) {
  play();
} else {
  console.error('Snake needs an interactive terminal.');
  process.exitCode = 1;
}
