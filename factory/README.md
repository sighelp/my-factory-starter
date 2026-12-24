# Factory

A small Go runner follows a Graphviz assembly line. The planner keeps the
plan, the doer implements one task at a time, and the validator reviews it.
When the line returns to the planner, the factory commits the work before
asking the planner to mark it done. Rejected findings return to the doer as
subtasks, up to the attempt limit.

## Homework 006: parallel review

A machine with several unlabelled outgoing edges starts all its branches at
once. Each branch must have exactly one unlabelled edge to the same join
machine. The join runs once after all branches finish and receives only their
named JSON results and the result-field request. It receives no seed, plan,
run-folder path, work description, or file list.

A branch error or unreadable result cancels the other branch process groups,
waits for them to stop, skips the join, and leaves product work uncommitted.
Run notes and records are still saved separately, as in homework 005. Only
the join's routing result decides whether to retry; reviewer disagreement
alone does not route the line. Only the join's combined findings go to the
doer. The retry limit still counts doer attempts.

A fresh example lives in `tetris/tetris-006/.assembly-lines/brains/`:

```dot
doer -> reviewer_1
doer -> reviewer_2
doer -> reviewer_3
reviewer_1 -> synthesiser
reviewer_2 -> synthesiser
reviewer_3 -> synthesiser
synthesiser -> doer    [label="not satisfied"]
synthesiser -> planner [label="satisfied"]
```

| Machine | Harness | Model |
| --- | --- | --- |
| Planner and doer | Pi | `openai-codex/gpt-6.2-sol` |
| Reviewer 1 | Claude Code | `claude-opus-5-6` |
| Reviewer 2 | Pi | `openai-codex/gpt-6.1-sol` |
| Reviewer 3 | Pi | `openai-codex/gpt-6.2-sol` |
| Synthesiser | Pi | `openai-codex/gpt-6.1-sol` |

The three reviewers share the visual-appeal instructions. Reviewer 1 uses a
copied, ignored Claude OAuth login; a tool-free request to Opus 5.6 succeeded.
The [official model reference](https://platform.claude.com/docs/en/models/opus-5-6/overview)
identifies the exact model ID above. The other machines retain the existing
Pi login and GPT choices. No full build has been run in this new target.

The course's three-big-brains example uses three providers. This configured
line uses Claude and OpenAI access already available here. A third provider
can be selected in any reviewer's `machine.json` with its own matching login
or API key; the factory needs no code change. Models and providers are never
hard-coded in the parallel runner.

## Runs and targets

The factory source stays in `factory/`. Assembly lines now belong to the
**target they build**, with each named run kept on its chosen line:

```text
tetris/tetris-005/
  .assembly-lines/
    careful/
      assembly-line.dot
      machines/
        planner/    AGENTS.md, machine.json, ignored login, harness settings
        doer/
        validator/
      runs/
        tetris/
          run.json
          plan.md
          ...       notes and artifacts kept by the machines
    quick/
      assembly-line.dot
      machines/
        planner/
        doer/
```

`careful` retains your GPT models and visual-appeal validator. `quick` has its
own planner and doer with the same settings and routes straight from doer to
planner, without validation. Their earlier builds and run records remain in
`tetris/tetris-005/`.

A new run saves its line and resolved seed path in `run.json`. Later
invocations need only the run name and target. A run name is unique across
all lines in that target; supplying different line or seed settings is refused.
The factory stores no run registry or plan of its own.

Each ordinary machine receives the seed, plan, and run-folder paths. Its `AGENTS.md`
keeps notes and run artifacts beside the plan. The factory commits the run's
whole folder separately from product work, including on an attempt-limit or
machine-result error. Product commits exclude all of `.assembly-lines/` and
preserve unrelated staged and unstaged edits.

A graph label names a boolean result field; `not <field>` takes its false
branch. An unlabelled edge always runs. The factory requests the fields on
each machine's outgoing edges, then routes on its JSON result. It never reads
the plan. Only the planner can route to `finish`.

The DOT reader accepts named or quoted nodes, directed edge chains, comments,
optional semicolons, and attribute lists. Use explicit labels on edges;
subgraphs, ports, HTML labels, and inherited edge labels are outside this
routing subset. Missing machines, ambiguous branches, and nodes without a
path to `finish` are refused before calling any machine. Graphviz need not
be installed.

`AGENTS.md` defines each machine's job. The live follow-up first used the
**usability** lens from homework 002, then changed only the validator's
instructions to **visual appeal**. Review remains scoped to the current task
and regressions against the seed and declared environments. The lens and role
instructions are no longer in the Go source.

`machine.json` chooses the executable and, optionally, its model:

```json
{"harness": "pi", "model": "<provider>/<model>"}
```

The current configuration selects Pi with `openai-codex/gpt-6.2-sol` for the
planner and doer, and Pi with `openai-codex/gpt-6.1-sol` for the validator. An
omitted or empty `harness` selects Pi. Bare executable names use `PATH`;
relative executable paths are resolved from that machine's folder. The
optional `provider` field accompanies a Pi model without a provider prefix.
For providers outside the built-in API-key checks, set `api_key_env` to the
name of the environment variable the harness uses. That field names a
variable; never put the key itself in the configuration.

The old `--agent`, machine-specific agent flags, `--model`, and `--lens` flags
have been replaced by the machine folders. Editing only the validator's
`AGENTS.md` changes its review lens. Editing only its `machine.json` changes
its harness or model.

The reference factory's files under `tetris/tetris-000/.assembly-lines/` belong
to the earlier reference run. This factory does not load those files.

## Login setup

Each machine needs its own login copy or a provider API key. Setup is explicit;
the factory does not read or copy credentials from your personal configuration.
For the current all-Pi configuration, after signing in to Pi yourself, run
from the repository root:

```sh
for machine in planner doer validator; do
  cp "$HOME/.pi/agent/auth.json" "tetris/tetris-005/.assembly-lines/careful/machines/$machine/auth.json"
  chmod 600 "tetris/tetris-005/.assembly-lines/careful/machines/$machine/auth.json"
done
git check-ignore tetris/tetris-005/.assembly-lines/careful/machines/*/auth.json
```

Each machine's `.gitignore` allows only authored configuration. Credentials,
sessions, logs, and caches remain ignored. Copies may expire as OAuth tokens
refresh; copy your login again if the harness reports that it cannot sign in.

Without a login file, the factory checks the variable named by `api_key_env`,
or the harness/provider's standard variable. Built-in checks cover Pi's
Anthropic, OpenAI, Google, and OpenRouter providers; Claude Code uses
`ANTHROPIC_API_KEY`, and Codex uses `CODEX_API_KEY`. A selected Pi provider must
have its own key; another provider's key does not satisfy that check. With no
provider selected, any of those four Pi keys can make a model available.
The harness checks whether credentials are valid. A machine with neither a
login file nor a matching key stops the factory before any machine is called.

## Harnesses

Each harness runs **in the target**, with configuration from its own machine
folder. Native instruction discovery is configured as described in the course:

| Harness | Configuration directory | Instruction loading |
| --- | --- | --- |
| Pi | `PI_CODING_AGENT_DIR` | `--append-system-prompt <folder>/AGENTS.md`, with `--no-context-files` |
| Claude Code | `CLAUDE_CONFIG_DIR` | `CLAUDE.md` imports `@AGENTS.md`; `--setting-sources user` |
| Codex | `CODEX_HOME` | Its own `AGENTS.md`; `project_doc_max_bytes = 0` disables project instructions |

The supplied `CLAUDE.md` and `config.toml` are ready in each folder so changing
harnesses requires no Go changes. Claude Code's login copy is
`.credentials.json`; Pi and Codex use `auth.json`. Match the login to the harness
you select. Pi and Claude Code use print mode. Codex uses `exec`, an ephemeral
session, and the workspace-write sandbox.

In this workspace a live Codex model-access check succeeded, but its shell
could not start because the host disallows the user namespaces required by
its Linux sandbox. The current GPT validator therefore uses Pi, whose shell
works here. No sandbox settings were relaxed.

The validator's retained `settings.json` allowed Claude to read the Tetris seed
outside its target and run the generated tests (`npm test`, `node --test`, and
Python terminal checks). Its first live review was blocked without these
permissions; adding them required only a machine-folder change. Pi and Codex do
not load that Claude-specific file. If switching back to Claude with other seeds
or test runners, adjust the permissions in that folder. The
[Claude Code permission guide](https://code.claude.com/docs/en/permissions)
describes these rules.

The [official Codex instruction guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
explains its configuration home and instruction discovery. The factory clears
inherited harness-directory overrides before setting the selected machine's
configuration directory.

Custom executable harnesses receive `FACTORY_MACHINE_DIR`, their own
`AGENTS.md` contents in the prompt, an optional `--model`, and the prompt as the
last argument. They must honor that configuration and avoid loading unrelated
instructions. Custom login checks use `auth.json` or `api_key_env`.
Antigravity is not supported by the course's configuration-isolation recipe.

## Run

From the repository root, check the new parallel line without contacting an agent:

```sh
bin/factory --target tetris/tetris-006 --line brains --check-line
```

After login setup, start a new named run:

```sh
bin/factory --run tetris --target tetris/tetris-006 --line brains --seed tetris/spec.md
```

Then resume it with its name and target alone:

```sh
bin/factory --run tetris --target tetris/tetris-006
```

The factory runs the whole line; `--all` is no longer used. `--max-attempts N`
limits attempts per task (default: three). `--line` now names a folder under
the target's `.assembly-lines/`, rather than an arbitrary path. Relative
seed and target paths resolve from the caller's working directory. The seed
must still exist when resuming a run.

To build another project, put its seed wherever you choose and copy a line,
including its machines and ignored login copies, into that target's
`.assembly-lines/`. Omit the line's `runs/` folder when copying. Start a new
run there with its own name, line, and seed. Each line owns its machines, so
models and instructions can differ between lines.

Earlier generations keep their homework-era plans. To resume one with this
factory, place a line in that target, move its `.factory/plan.md` into
`.assembly-lines/<line>/runs/<run>/plan.md`, and invoke a new run with the
original seed and that line. No automatic migration changes older games.

The factory prints each machine's result and `factory stopped` on reaching
`finish`. Each answer's last line that parses as JSON is its result. The
current careful line asks the planner for `complete`, the doer for a work
description in `task`, and the validator for `satisfied` and string-array
`findings`. An unreadable result or missing/non-boolean routing field stops
the invocation.

## Checks

From `factory/`:

```sh
go test -v ./...
go vet ./...
```

The Gherkin runner reads the unmodified `spec/features/` and excludes
`@real-agent` by default. Each example creates an isolated factory and Git
repository. Machine doubles live with the step definitions, outside the
factory, and simulate work and reviews with dummy logins. Configuration tests
exercise a full run with Pi, a mix of Pi/Claude Code/Codex, and custom executable
paths, checking each machine's instructions, configuration directory, and model.
They validate invocation contracts without contacting real agents.

Parallel examples use a test-controlled TCP barrier: no reviewer can finish
until all three have started. A failure test leaves sibling reviewers blocked
and verifies their processes are gone when the invocation returns. There are
no sleep-based synchronization checks. Branch reports, join isolation,
feedback, and separate run-record commits are checked by the default suite.

The `@real-agent` examples remain optional live-agent checks; the supplied
step definitions currently cover the default suite. To try real behavior,
use the course README's commands with your configured harnesses. Keep earlier
generations intact when building a new target. Homework 006 has no optional
follow-up or bonus section.

## Live follow-up results — 23 December 2026

Both builds used the same seed, Pi planner/doer with
`openai-codex/gpt-6.2-sol`, and a Claude Code validator with `sonnet`. The latter
is a model alias, not a recorded immutable model ID. After the first build's
setup fixes, only `machines/validator/AGENTS.md` changed for the second build.
These builds predate the subsequent switch to a Pi validator with
`openai-codex/gpt-6.1-sol`; they are historical Sonnet-reviewed outputs, not
GPT-validator comparison results. The current GPT validator uses a copied, Git-ignored
ChatGPT login and does not require Claude access.

| Target | Lens | Result |
| --- | --- | --- |
| [`tetris-003`](../tetris/tetris-003/.factory/plan.md) | Usability | Complete, committed, clean; 13 unit tests and an 80×24 gameplay smoke test passed. |
| [`tetris-003-visual-appeal`](../tetris/tetris-003-visual-appeal/.factory/plan.md) | Visual appeal | Complete, committed, clean; 12 unit tests and a 48×24 gameplay smoke test passed. |

Both were also launched through `npm start` in an 80×24 terminal and exited
cleanly on Q. A hash comparison confirmed the usability target was unchanged
by the second build.

The first live review was blocked from reading the seed and running tests.
Its finding explicitly reported an access problem, not a code defect. The
validator's `settings.json` fixed that without a Go change. The planner then
needed clearer instructions to close accepted work and its old findings,
rather than preserve an already-cleared blocker. Those instructions also
changed only in its machine folder. The first target's plan retains the
recovery history; all its tasks are now checked off.

The visual-appeal run received three accepted reviews with **no findings**.
Its game has a sidebar, color-capable lettered pieces, next-piece and landing
previews, pause, and restart; the usability game uses a plain board and footer.
However, display polish was already in the second planner's plan, and those
features existed before the validator accepted the first interface attempt.
There is no recorded finding connecting these visual differences to a repair
requested by the new lens. These are independent builds, so the differences
alone do not establish that changing the validator's lens caused them.

To play the two generations in separate terminals:

```sh
npm --prefix tetris/tetris-003 start
npm --prefix tetris/tetris-003-visual-appeal start
```
