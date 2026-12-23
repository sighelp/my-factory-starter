'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Game = require('../src/game');
const layout = require('../src/render');

test('layout replaces the board with a bounded message below the minimum size', () => {
  const game = new Game();
  for (const [columns, rows] of [[11, 24], [40, 23], [12, 1], [1, 1]]) {
    const frame = layout(game, columns, rows);
    assert.equal(frame.playable, false);
    assert.equal(frame.lines.length, 1);
    assert.ok(frame.lines[0].length <= columns);
  }
  assert.match(layout(game, 11, 24).lines[0], /12x24/);
  assert.match(layout(game, 40, 23).lines[0], /Paused.*12x24.*Q: quit/);
  assert.equal(layout(game, 12, 24).lines.length, 24);

  while (!game.over) game.drop();
  assert.match(layout(game, 12, 23).lines[0], /Game over!/);
  assert.match(layout(game, 12, 24).lines.at(-1), /Game over!/);
});
