'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { test } = require('node:test');

const python = process.platform === 'win32' ? null : spawnSync('python3', ['--version']);
const skip = !python || python.error?.code === 'ENOENT' ? 'requires a POSIX PTY and Python 3' : false;

for (const [columns, exit] of [[12, 'q'], [22, 'q'], [30, 'q'], [32, 'q'], [40, 'ctrl-c'], [55, 'q'], [80, 'q']]) {
  test(`npm start fits a ${columns}×24 PTY and restores it on ${exit}`, { skip }, () => {
    const npm = process.env.npm_execpath;
    const run = spawnSync('python3', [resolve(__dirname, 'terminal_pty.py'), columns, exit,
      ...(npm ? [process.execPath, npm] : ['npm']), 'start'], {
      cwd: resolve(__dirname, '..'),
      encoding: 'utf8',
      timeout: 12000,
    });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr);
  });
}
