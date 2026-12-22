# Terminal Tetris

From this directory, run `npm start` in an interactive terminal at least **70 columns by 24 rows**. No dependencies need to be installed. If the terminal becomes too small, the game pauses until it fits again.

| Key | Action |
| --- | --- |
| Left / Right | Move the falling piece |
| Up | Rotate clockwise |
| Down | Soft drop one row |
| Space | Hard drop and lock the piece |
| R | Restart after game over |
| Q or Ctrl+C | Quit |

Fill horizontal lines to clear them and earn points. Pieces fall faster every ten lines. The game ends when a new piece cannot enter the board.

Run `npm test` to check the game rules and the 24-row display.
