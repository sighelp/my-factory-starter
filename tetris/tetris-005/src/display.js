const { WIDTH, HEIGHT } = require('./game');

const BORDER = `+${'-'.repeat(WIDTH * 2)}+`;
const CONTROLS = 'Left/Right move  Up rotate  Down drop  Space hard drop  Q quit';
const MIN_COLUMNS = CONTROLS.length;
const MIN_ROWS = HEIGHT + 4;
const COLORS = { I: 96, J: 94, L: 33, O: 93, S: 92, T: 95, Z: 91 };

function renderGame(game, { color = false } = {}) {
  const board = game.board.map(row => [...row]);
  for (const [x, y] of game.getActiveCells()) {
    if (y >= 0) board[y][x] = game.active.type;
  }
  const cell = type => {
    if (!type) return '  ';
    return color ? `\x1b[${COLORS[type]}m[]\x1b[0m` : type.repeat(2);
  };
  const stats = `Score: ${game.score}  Lines: ${game.lines}  Level: ${game.level}`;

  return [
    BORDER,
    ...board.map(row => `|${row.map(cell).join('')}|`),
    BORDER,
    game.gameOver ? `GAME OVER  ${stats}` : stats,
    game.gameOver ? 'R restart  Q quit' : CONTROLS,
  ];
}

module.exports = { renderGame, MIN_COLUMNS, MIN_ROWS };
