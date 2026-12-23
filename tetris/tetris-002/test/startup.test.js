'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { test } = require('node:test');

function startGame(t) {
  const npmCli = process.env.npm_execpath;
  const child = spawn(npmCli ? process.execPath : 'npm', npmCli ? [npmCli, 'start'] : ['start'], {
    cwd: resolve(__dirname, '..'),
  });
  t.after(() => child.stdin.destroy());
  return child;
}

test('npm start launches a live game that quits on Q', { timeout: 10000 }, async t => {
  const child = startGame(t);

  const footer = 'Left/Right/Down: move  Up: rotate  Space: drop  Q: quit\n';
  let output = '';
  let errors = '';
  let quitSent = false;
  child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
  child.stdout.setEncoding('utf8').on('data', chunk => {
    output += chunk;
    if (!quitSent && output.split(footer).length >= 3) {
      quitSent = true;
      child.stdin.write('q');
    }
  });

  const [code, signal] = await once(child, 'close');
  assert.equal(signal, null);
  assert.equal(code, 0, errors);
  assert.ok(quitSent, 'game must stay live and render a second frame');

  const [initial, afterGravity] = output.split(footer, 2).map(frame => {
    const start = frame.indexOf('Terminal Tetris  |  Score: 0\n');
    assert.notEqual(start, -1, 'frame must include the initial score');
    return (frame.slice(start) + footer).trimEnd().split('\n');
  });
  assert.equal(initial.length, 24);
  assert.equal(afterGravity.length, 24);
  assert.match(initial[2], /\[\]/);
  assert.equal(afterGravity[2], '|                    |');
});

test('npm start handles hard drops through game over and exits on EOF', { timeout: 10000 }, async t => {
  const child = startGame(t);
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
  child.stdin.end(' '.repeat(24));

  const [code, signal] = await once(child, 'close');
  assert.equal(signal, null);
  assert.equal(code, 0, errors);
  const firstFrame = output.indexOf('Terminal Tetris  |  Score: 0\n');
  assert.notEqual(firstFrame, -1);
  const lines = output.slice(firstFrame).trimEnd().split('\n');
  assert.ok(lines.length > 24);
  assert.equal(lines.length % 24, 0);
  assert.equal(lines.at(-1), 'Game over! Q: quit');
});

test('arrow keys move and rotate the piece before Space drops it', { timeout: 5000 }, async t => {
  const child = spawn(process.execPath, ['-e', "Math.random = () => 0.99; require('./src/index')"], {
    cwd: resolve(__dirname, '..'),
  });
  t.after(() => child.stdin.destroy());
  let output = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.stdin.end('\x1b[D\x1b[C\x1b[A\x1b[B q');
  const [code, signal] = await once(child, 'close');
  assert.equal(signal, null);
  assert.equal(code, 0);

  const lines = output.trimEnd().split('\n');
  const boardRow = (frame, row) => lines[frame * 24 + row + 2];
  assert.equal(lines.length, 6 * 24);
  assert.equal(boardRow(0, 0), '|      [][][][]      |');
  assert.equal(boardRow(1, 0), '|    [][][][]        |');
  assert.equal(boardRow(2, 0), boardRow(0, 0));
  assert.equal(boardRow(3, 0), '|      []            |');
  assert.equal(boardRow(3, 3), boardRow(3, 0));
  assert.equal(boardRow(4, 0), '|                    |');
  assert.equal(boardRow(4, 4), boardRow(3, 0));
  assert.equal(boardRow(5, 19), boardRow(3, 0));
});

for (const columns of [12, 13, 14, 17, 18, 19, 20, 21, 22, 30, 40, 54, 55, 80]) {
  test(`controls and game over fit at ${columns}×24`, { timeout: 5000 }, async () => {
    const child = spawn(process.execPath, ['-e', `
      process.stdout.columns = ${columns};
      process.stdout.rows = 24;
      require('./src/index');
    `], { cwd: resolve(__dirname, '..') });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.stdin.end(' '.repeat(24) + 'q');
    const [code, signal] = await once(child, 'close');
    assert.equal(signal, null);
    assert.equal(code, 0);

    assert.ok(output.endsWith('\n'));
    const lines = output.slice(0, -1).split('\n');
    assert.ok(lines.length >= 48, 'expected startup and game-over frames');
    assert.equal(lines.length % 24, 0);
    for (const line of lines) {
      // Only printable ASCII is guaranteed to occupy one cell in both width modes.
      assert.match(line, /^[\x20-\x7e]+$/, `line contains non-single-cell characters: ${line}`);
      assert.ok(line.length <= columns, `line too wide: ${line}`);
    }

    const startup = lines.slice(0, 24).join('\n');
    assert.match(startup, columns >= 21 ? /Left\/Right\/Down: move/ : /Arrows: move/);
    assert.match(startup, /Up: rotate/);
    assert.match(startup, /Space: ?drop/);
    assert.match(startup, /Q: ?quit/);

    const gameOver = lines.slice(-24).join('\n');
    assert.match(gameOver, /Game over!/);
    assert.match(gameOver, /Q: quit/);
  });
}
