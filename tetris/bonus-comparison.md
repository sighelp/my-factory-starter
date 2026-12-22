# Homework 1 bonus: two models, one Tetris seed

Both builds completed through `bin/factory`, using the unchanged `tetris/spec.md`
and fresh targets. Each generated its own plan and game. The factory made three
passes and three target-scoped commits per build.

| Observation | GPT-6 Luna | GPT-6.2 Sol |
| --- | --- | --- |
| Pi model | `openai-codex/gpt-6-luna` | `openai-codex/gpt-6.2-sol` |
| Target | `tetris/tetris-001-luna` | `tetris/tetris-001-sol` |
| Elapsed build time | 90.76 seconds (1m 31s) | 157.20 seconds (2m 37s) |
| Board | 10 columns × 18 rows | 10 columns × 20 rows |
| Display | Colored blocks; score and lines | Lettered blocks; score, lines, level, next piece |
| Additional controls | Pause; restart after game over | Counterclockwise rotation; reset during play |
| Game source | One file, 97 lines | Engine and terminal files, 290 lines total |
| Generated automated tests | None | Nine passing engine and frame tests |
| Ordinary play frame | 24 emitted rows, including an initial blank row | 24 emitted rows |
| Game-over frame | 25 emitted rows, including an initial blank row; scrolls once | 24 emitted rows; replaces the controls row |
| Terminal handling | Clears the current terminal | Uses and restores the alternate screen |
| Q and Ctrl+C | Both exit and restore terminal settings | Both exit and restore terminal settings |

Luna finished about 66 seconds sooner. Sol spent more work on separating the
engine from the interface and generating tests. Its engine uses seven-piece
bags, a next-piece preview, and increasing gravity speed; Luna selects pieces
independently and keeps a fixed gravity interval.

## What I checked

Both games started with `npm start` in an 80-column, 24-row pseudo-terminal.
Left movement visibly changed the display. I exercised the other arrow keys and
repeated hard drops until game over, then checked Q and Ctrl+C in separate
sessions. Both restored the terminal's original settings and exited without
being killed. Sol returns exit code 130 for Ctrl+C; Luna returns zero.

Luna's initial blank row matters when interpreting the row count: its game-over
frame emits 25 rows, but the leading blank row scrolls away and the 24 rows of
game content remain visible. This is a scrolling quirk rather than evidence of
missing game content. Sol avoids that scroll and keeps its complete frame at
24 rows throughout.

I also checked Luna's engine in isolation without changing its source: seven
shapes, wall collisions, pause/gravity, line clearing, row shifting, simultaneous
clear scoring, blocked spawn, and restart behaved as expected. Sol's own
`npm test` passed all nine tests, including four-line clears, blocked spawn,
rotation, and the play/game-over frame dimensions.

My preference is **Sol**: the steady 24-row display, full-height board, and saved
tests are useful gains for about one extra minute in this run. Luna is a compact,
colorful result with a pause control. These are single builds with random game
sequences, not a general ranking of the models. Times include planning, agent
work and its checks, process startup, and Git commits; account costs were not
measured.

The [official GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna)
and [official GPT-6.2 Sol model page](https://developers.openai.com/api/docs/models/gpt-6.2-sol)
describe the models. The timings and game observations here come from these
local builds, not those model descriptions.

## Reproduce and play

From the repository root, the commands used were:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-001-luna --model openai-codex/gpt-6-luna --all
bin/factory --seed tetris/spec.md --target tetris/tetris-001-sol --model openai-codex/gpt-6.2-sol --all
```

Those targets are now complete; running the same commands resumes their completed
plans. Use a new target name to conduct another independent build.

```sh
npm --prefix tetris/tetris-001-luna start
npm --prefix tetris/tetris-001-sol start
```

Use the arrows to move and rotate, Space to hard drop, and Q to quit. The controls
are shown in each game. The seed, reference `tetris-000`, and the two existing
reference-machine model settings were preserved. `tetris/tetris-001` was not
created or modified; neither bonus target takes its place for later homework.

The factory's 30 non-real-agent examples (270 steps), its three model-selection
test cases, and `go vet ./...` passed. The tagged `@real-agent` acceptance
examples were not run; the two bonus builds were real Pi calls through the
public factory CLI. No generated game code was edited during this comparison.
