# Terminal Tetris plan

- [x] Implement the game rules: tetromino spawning, movement and rotation, gravity, collision and locking, line clearing, scoring, and game over. Add tests for the core rules.
  - [x] Add a regression test verifying that a blocked soft drop locks the piece without awarding points. All 11 core tests passed locally (commit `cb6de92`).
  - [x] Verify the existing rules: all 11 core tests passed, including the blocked soft-drop regression (commit `0f7cfcf`).
- [x] Resolve validator access: the previous validator could not read `/workspaces/my-factory-starter/tetris/spec.md` or run `npm test`; its code review found no defects.
  - [x] Include the original seed below so the validator can review the requirements from inside the target.
  - [x] Verify both core test commands from the target root: `npm test` and the npm-independent equivalent `node --test game.test.js` each passed all 11 tests in the doer environment.
  - [x] Factory: rerun independent validation from the target root using the seed copy below and `npm test` (or `node --test game.test.js` if npm is unavailable). If the validator cannot run either command, grant the necessary permissions in the factory and retry. Doer-side passes do not verify validator access.
- [x] Build the interactive terminal interface and wire up `npm start`. Show the board, borders, score, controls, and game-over message within 24 rows; handle quitting and restore terminal settings on exit.
- [ ] Smoke-test `npm start` in a 24-row terminal and verify controls, scoring, and the display height during play and at game over.

## Seed copy for validator review

```text
# Tetris

Build a game of Tetris that runs in the terminal.

Start it with:

    npm start

Keep the complete game display within 24 terminal rows, including the board, score, controls, borders, and game-over messages.

You may install packages if they help you render or control the terminal display.
```
