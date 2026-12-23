import { HEIGHT, WIDTH, pieceCells } from './game.js';

const controls = 'Left/Right Move | Up Turn | Down Soft drop | Space Hard drop | Q Quit';
const border = `+${'-'.repeat(WIDTH * 2)}+`;
export const DISPLAY_ROWS = HEIGHT + 4;
export const DISPLAY_COLUMNS = controls.length;

export function render(game) {
  const cells = game.board.map((row) => row.slice());
  if (game.active) {
    for (const [x, y] of pieceCells(game.active)) cells[y][x] = game.active.type;
  }
  const score = `Score: ${game.score}  Lines: ${game.lines}${game.gameOver ? '  |  Game over!' : ''}`;
  return [
    border,
    ...cells.map((row) => `|${row.map((cell) => cell === null ? '  ' : '[]').join('')}|`),
    border,
    score,
    controls,
  ];
}
