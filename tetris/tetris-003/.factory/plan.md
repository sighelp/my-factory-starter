# Terminal Tetris plan

- [ ] Implement the game rules: tetromino spawning, movement and rotation, gravity, collision and locking, line clearing, scoring, and game over. Add tests for the core rules.
  - [x] Add a regression test verifying that a blocked soft drop locks the piece without awarding points. All 11 core tests passed locally (commit `cb6de92`).
  - [ ] Resolve validator access: the previous validator could not read `/workspaces/my-factory-starter/tetris/spec.md` or run `npm test`; its code review found no defects.
    - [x] Read the original seed and include it below so the validator can review the requirements from inside the target.
    - [x] Rerun `npm test` in the target: all 11 core tests passed, including the blocked soft-drop regression.
    - [ ] Factory: allow the validator to read the seed and run `npm test`, then rerun independent validation. The doer cannot change validator permissions from the target.
- [ ] Build the interactive terminal interface and wire up `npm start`. Show the board, borders, score, controls, and game-over message within 24 rows; handle quitting and restore terminal settings on exit.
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
