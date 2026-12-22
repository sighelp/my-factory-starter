# Terminal Tetris plan

- [ ] Add a Node.js entry point and `npm start` script that open a terminal screen with a Tetris title and a working quit key.
- [ ] Render a 10-column, 20-row board with borders, an initial score of zero, and a compact controls legend; keep the full frame within 24 rows.
- [ ] Define all seven tetrominoes, shuffle them in seven-piece bags, and draw the first active piece at the top of the board.
- [ ] Wire left and right movement to terminal input and reject moves through walls or occupied cells.
- [ ] Add a rotation key and keep the current orientation when a rotation would overlap the board edges or settled blocks.
- [ ] Add timed gravity and a soft-drop key; when a piece cannot move down, lock it in place and spawn the next piece.
- [ ] Detect a blocked spawn, stop play, and display game over with the final score and quit instructions within the same 24-row frame.
- [ ] Clear full rows after locking, shift the rows above them down, and update the displayed score for single and simultaneous clears.
- [ ] Add a hard-drop key that lands and locks a piece in one action, and update the controls legend to match the implemented keys.
- [ ] Verify a full play session from `npm start` in a 24-row terminal, covering gameplay redraws, game over, and clean terminal restoration after quit or Ctrl+C.
