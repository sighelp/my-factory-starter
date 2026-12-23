'use strict';

const MOVEMENT = 'Left/Right/Down: move';
const CONTROLS = `${MOVEMENT}  Up: rotate  Space: drop  Q: quit`;
const GAME_OVER = 'Game over! Q: quit';

function layout(game, columns = Infinity, rows = Infinity) {
  const board = game.view();
  const width = board[0].length;
  const minColumns = width + 2;
  const minRows = board.length + 4;
  const fit = (...options) => options.find(text => text.length <= columns)
    ?? options.at(-1).slice(0, columns);

  if (columns < minColumns || rows < minRows) {
    const size = `${minColumns}x${minRows}`;
    const message = game.over
      ? fit(GAME_OVER, 'Game over!')
      : fit(`Paused - need ${size}; Q: quit`, `Paused ${size} Q`, `Need ${size}`, size);
    return { playable: false, lines: [message] };
  }

  const wide = columns >= width * 2 + 2;
  const innerWidth = width * (wide ? 2 : 1);
  // Printable ASCII keeps one cell per character even in CJK width modes.
  const border = (label = '') => `+${label.padEnd(innerWidth, '-')}+`;
  const filled = wide ? '[]' : '#';
  const empty = wide ? '  ' : ' ';
  const score = game.score;
  let header = fit(`Terminal Tetris  |  Score: ${score}`, `Score: ${score}`, `S:${score}`);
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
      header = fit(`Score: ${score}  Q: quit`, `S:${score} Q:quit`, `${score} Q:quit`,
        `${score.toExponential(0).replace('e+', 'e')} Q:quit`);
    }
  }

  return {
    playable: true,
    lines: [
      header,
      top,
      ...board.map(row => `|${row.map(cell => cell ? filled : empty).join('')}|`),
      bottom,
      footer,
    ],
  };
}

module.exports = layout;
