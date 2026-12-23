import assert from 'node:assert/strict';
import test from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { FRAME_HEIGHT, FRAME_WIDTH, render } from '../src/display.js';
import { createGame, step } from '../src/tetris.js';

const random = () => 0;
const plain = (frame) => frame.map(stripVTControlCharacters);

function checkFrame(frame) {
  assert.equal(FRAME_HEIGHT, 24);
  assert.equal(frame.length, 24);
  for (const row of plain(frame)) assert.equal([...row].length, FRAME_WIDTH);
  assert.match(frame.join('\n'), /Score[\s\S]*Lines[\s\S]*Level[\s\S]*CONTROLS/);
}

test('opening display fits the viewport with score, controls, next piece and landing preview', () => {
  const game = createGame(random);
  const frame = render(game);
  checkFrame(frame);
  const text = plain(frame).join('\n');
  assert.equal(text, render(game, { color: false }).join('\n'));
  assert.match(frame.join('\n'), /\x1b\[1;38;5;16;48;5;\d+m/);
  assert.match(text, /Score\s+0/);
  assert.match(text, /NEXT PIECE/);
  assert.match(text, /Space\s+Hard drop/);
  assert.match(text, /░░/);
  assert.match(text, /J J J /);
  assert.match(text, /L L L /);
});

test('pause and game over keep the same layout and show what to do next', () => {
  let game = createGame(random);
  const paused = render(game, { paused: true, color: false });
  checkFrame(paused);
  assert.match(paused.at(-1), /PAUSED.*P Resume/);

  for (let i = 0; i < 20 && !game.gameOver; i++) game = step(game, 'hardDrop', random);
  assert.equal(game.gameOver, true);
  const over = render(game, { color: false });
  checkFrame(over);
  assert.match(over.at(-1), /GAME OVER.*R Play again.*Q Quit/);
  assert.match(over.join('\n'), new RegExp(`Score\\s+${game.score}\\b`));
  assert.doesNotMatch(over.join('\n'), /░░/);
});
