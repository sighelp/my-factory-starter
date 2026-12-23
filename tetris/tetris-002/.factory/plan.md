# Terminal Tetris plan

- [x] Set up the Node.js entry point so `npm start` launches the game.
  - [x] Fix the validator finding: `npm start` currently only prints “Terminal Tetris” and exits instead of launching a game session. Verified interactive startup, gravity, input, game over, 24-row frames, and terminal restoration in a pseudo-terminal.
  - [x] Fix the validator finding: the 43-column controls line in `src/index.js` wraps on a 40-column terminal, making the startup frame 25 rows tall. Shortened the controls and verified `npm start` frames fit at 40×24 from startup through game over.
  - [x] Fix the validator finding: `src/index.js:20` has a 39-column controls line that wraps on a 32×24 terminal, making the gameplay display 25 rows tall. Verified 24-row `npm start` frames through game over at 32×24, including a footer that reaches the right margin.
  - [x] Fix the validator finding: `src/index.js:20` still wraps 32-character controls on a 30×24 terminal, scrolling the score offscreen. Adapted the header, board, and footer to the terminal width. Verified 24-row pseudo-terminal frames through game over from 12×24 to 40×24 at eight widths, pause/resume on resize, and terminal restoration on quit.
  - [x] Fix the validator finding: at widths 12–21, the controls do not explain Space or Q, and at 30 columns the rotation arrow is ambiguous. Added explicit key labels to the existing border and footer rows. Regression tests pass, and `npm start` stays within 24 rows through game over at every pseudo-terminal width from 12 to 50.
  - [x] Fix the validator finding: at 12–18 columns the rotation label is `↑Turn`, and the test accepts it instead of requiring `Up: rotate`. The top border now shows `Up: rotate`, with movement, drop, and quit still labeled; tests require the exact rotation label at every tested width.
  - [x] Fix the validator finding: at 12–14 columns ambiguous-width Unicode in the border can wrap and exceed 24 rows; the test currently only counts JavaScript characters. Frames now use printable ASCII only, and tests enforce that before counting cells. Verified startup through game over and terminal restoration in a 24-row pseudo-terminal at every width from 12 to 55.
- [x] Implement piece spawning, movement, rotation, gravity, collision, line clearing, scoring, and game over.
- [ ] Add terminal controls and rendering; keep the board, borders, score, controls, and game-over message within 24 rows at all times.
- [ ] Test gameplay, verify `npm start` and the 24-row limit during play and at game over, and confirm the terminal is restored on exit.
