#!/usr/bin/env node
'use strict';

const readline = require('node:readline');
const WIDTH = 10;
const HEIGHT = 18;
const SHAPES = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
  [[1, 1, 0], [0, 1, 1]],
];
const COLORS = ['\x1b[96m', '\x1b[93m', '\x1b[95m', '\x1b[94m', '\x1b[91m', '\x1b[92m', '\x1b[31m'];
const RESET = '\x1b[0m';
const board = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));
let score = 0;
let lines = 0;
let piece;
let ended = false;
let paused = false;

function spawn() {
  const type = Math.floor(Math.random() * SHAPES.length);
  piece = { shape: SHAPES[type].map(row => row.slice()), color: COLORS[type], x: Math.floor((WIDTH - SHAPES[type][0].length) / 2), y: 0 };
  if (collides(piece.x, piece.y, piece.shape)) ended = true;
}
function collides(x, y, shape) {
  return shape.some((row, dy) => row.some((cell, dx) => cell && (x + dx < 0 || x + dx >= WIDTH || y + dy >= HEIGHT || (y + dy >= 0 && board[y + dy][x + dx]))));
}
function lock() {
  piece.shape.forEach((row, dy) => row.forEach((cell, dx) => {
    if (cell && piece.y + dy >= 0) board[piece.y + dy][piece.x + dx] = piece.color;
  }));
  let cleared = 0;
  for (let y = HEIGHT - 1; y >= 0; y--) {
    if (board[y].every(Boolean)) { board.splice(y, 1); board.unshift(Array(WIDTH).fill(null)); cleared++; y++; }
  }
  if (cleared) { lines += cleared; score += [0, 100, 300, 500, 800][cleared] * Math.ceil(lines / 10); }
  spawn();
}
function rotate(shape) {
  return shape[0].map((_, x) => shape.map(row => row[x]).reverse());
}
function move(dx, dy) {
  if (!collides(piece.x + dx, piece.y + dy, piece.shape)) { piece.x += dx; piece.y += dy; return true; }
  if (dy > 0) lock();
  return false;
}
function draw() {
  const view = board.map(row => row.map(cell => cell ? `${cell}[]${RESET}` : '  '));
  if (piece && !ended) piece.shape.forEach((row, dy) => row.forEach((cell, dx) => {
    const y = piece.y + dy, x = piece.x + dx;
    if (cell && y >= 0 && y < HEIGHT) view[y][x] = `${piece.color}[]${RESET}`;
  }));
  const output = ['\x1b[H\x1b[2J', ` TETRIS   Score: ${score}   Lines: ${lines}${paused ? '   PAUSED' : ''}`, `┌${'──'.repeat(WIDTH)}┐`];
  for (const row of view) output.push(`│${row.join('')}│`);
  output.push(`└${'──'.repeat(WIDTH)}┘`);
  output.push(' ←/→ move  ↓ soft drop  ↑ rotate  Space hard drop');
  output.push(' P pause  Q quit');
  if (ended) output.push(' GAME OVER — press R to restart or Q to quit');
  process.stdout.write(output.join('\n'));
}
function restart() {
  for (const row of board) row.fill(null);
  score = 0; lines = 0; ended = false; paused = false; spawn(); draw();
}

readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdout.write('\x1b[?25l');
spawn(); draw();
process.stdin.on('keypress', (_text, key) => {
  if (key.ctrl && key.name === 'c') quit();
  if (key.name === 'q') quit();
  if (ended) { if (key.name === 'r') restart(); return; }
  if (key.name === 'p') { paused = !paused; draw(); return; }
  if (paused) return;
  if (key.name === 'left') move(-1, 0);
  else if (key.name === 'right') move(1, 0);
  else if (key.name === 'down') { if (move(0, 1)) score += 1; }
  else if (key.name === 'up') {
    const turned = rotate(piece.shape);
    for (const offset of [0, -1, 1, -2, 2]) if (!collides(piece.x + offset, piece.y, turned)) { piece.shape = turned; piece.x += offset; break; }
  } else if (key.name === 'space') { let dropped = 0; while (move(0, 1)) dropped++; score += dropped * 2; }
  draw();
});
const timer = setInterval(() => { if (!paused && !ended) { move(0, 1); draw(); } }, 650);
function quit() {
  clearInterval(timer);
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.stdout.write('\x1b[?25h\n');
  process.exit(0);
}
process.on('exit', () => process.stdout.write('\x1b[?25h'));
