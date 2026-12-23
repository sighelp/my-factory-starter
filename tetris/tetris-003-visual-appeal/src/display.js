import { cells, HEIGHT, landingPiece, WIDTH } from './tetris.js';

const PANEL = 22;
export const FRAME_WIDTH = WIDTH * 2 + 2 + 2 + PANEL + 2;
export const FRAME_HEIGHT = HEIGHT + 4;

// Piece colors in the ANSI 256-color palette; letters remain distinct without color.
const palette = { I: 51, J: 69, L: 215, O: 227, S: 120, T: 177, Z: 204 };
const blank = (width) => ' '.repeat(width);

export function render(state, { color = true, paused = false } = {}) {
  const ink = (style, text) => color ? `\x1b[${style}m${text}\x1b[0m` : text;
  const border = (text) => ink('38;5;67', text);
  const accent = (text) => ink('1;38;5;87', text);
  const block = (type) => ink(`1;38;5;16;48;5;${palette[type]}`, `${type} `);
  const mode = state.gameOver ? 'GAME OVER' : paused ? 'PAUSED' : 'PLAYING';
  const panelRow = (text) => border('│') + text + border('│');
  const rule = border(`├${'─'.repeat(PANEL)}┤`);
  const heading = (text) => panelRow(accent(`  ${text.padEnd(PANEL - 2)}`));
  const stat = (label, value) => {
    const number = String(value);
    const shown = number.length <= 14 ? number : `…${number.slice(-13)}`;
    return panelRow(`  ${label.padEnd(5)}${ink('1', shown.padStart(14))} `);
  };
  const key = (keys, meaning) => panelRow(`  ${ink('1', keys.padEnd(8))}${meaning.padEnd(PANEL - 10)}`);
  const preview = Array.from({ length: 2 }, () => Array(4).fill('  '));
  if (!state.gameOver && state.queue.length) {
    const type = state.queue[0];
    const shape = cells({ type, x: 0, y: 0, rotation: 0 });
    const top = Math.min(...shape.map(([, y]) => y));
    for (const [x, y] of shape) preview[y - top][x] = block(type);
  }
  const sidebar = [
    heading('SESSION'),
    stat('Score', state.score),
    stat('Lines', state.lines),
    stat('Level', state.level),
    rule,
    heading('NEXT PIECE'),
    ...preview.map((row) => panelRow(`  ${row.join('')}${blank(PANEL - 10)}`)),
    panelRow(blank(PANEL)),
    rule,
    heading('CONTROLS'),
    key('← / →', 'Move'),
    key('↓', 'Soft drop'),
    key('↑ / X', 'Rotate CW'),
    key('Z', 'Rotate CCW'),
    key('Space', 'Hard drop'),
    key('P', 'Pause'),
    key('Q / Esc', 'Quit'),
    rule,
    heading(mode),
  ];

  const positions = (piece) => new Set(cells(piece).map(([x, y]) => y * WIDTH + x));
  const active = positions(state.active);
  const ghost = positions(landingPiece(state));
  const empty = ink('38;5;242', '· ');
  const shadow = ink('38;5;249', '░░');
  const board = state.board.map((row, y) => {
    const tiles = row.map((type, x) => {
      const position = y * WIDTH + x;
      if (active.has(position)) return block(state.active.type);
      if (type) return block(type);
      return ghost.has(position) ? shadow : empty;
    });
    return `${border('│')}${tiles.join('')}${border('│')}  ${sidebar[y]}`;
  });
  const corners = (left, right) => border(`${left}${'─'.repeat(WIDTH * 2)}${right}  ${left}${'─'.repeat(PANEL)}${right}`);
  const title = `${accent('▦  T E T R I S'.padEnd(WIDTH * 2 + 4))}${'TERMINAL ARCADE'.padEnd(PANEL + 2)}`;
  const message = state.gameOver ? 'GAME OVER  ·  R Play again  /  Q Quit'
    : paused ? 'PAUSED  ·  P Resume  /  Q Quit'
      : 'PLAYING  ·  Shaded cells show the landing spot';
  const footer = ink(state.gameOver ? '1;38;5;204' : '1;38;5;87', message.padEnd(FRAME_WIDTH));
  return [title, corners('┌', '┐'), ...board, corners('└', '┘'), footer];
}
