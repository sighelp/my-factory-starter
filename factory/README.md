# Factory

A small Go runner follows a Graphviz assembly line. The planner keeps the
plan, the doer implements one task at a time, and the validator reviews it.
When the line returns to the planner, the factory commits the work before
asking the planner to mark it done. Rejected findings return to the doer as
subtasks, up to the attempt limit.

## Homework 004: the assembly line

The line and its machines live together under
**`factory/assembly-lines/careful/`**:

```text
assembly-lines/careful/
  assembly-line.dot
  machines/
    planner/
      AGENTS.md
      machine.json
      CLAUDE.md
      config.toml
      .gitignore
    doer/
      ...
    validator/
      ...
```

`assembly-line.dot` owns the route:

```dot
digraph assembly_line {
  start -> planner
  planner -> doer       [label="not complete"]
  planner -> finish     [label="complete"]
  doer -> validator
  validator -> doer     [label="not satisfied"]
  validator -> planner  [label="satisfied"]
}
```

A label names a boolean result field; `not <field>` takes its false branch.
An unlabelled edge always runs. The factory asks each machine for the fields
on its outgoing edges, then routes on its JSON result. It does not read the
plan. Only the planner can route to `finish`.

To run without validation, replace the three edges involving the validator
with `doer -> planner`. The validator folder can stay in place: machines
absent from the graph are neither loaded nor called. No Go changes are needed.

The reader accepts named or quoted nodes, directed edge chains, comments,
optional semicolons, and attribute lists. Display attributes do not affect
routing. Use explicit labels on edges; subgraphs, ports, HTML labels, and
inherited edge labels are outside this routing subset of DOT. Invalid syntax,
missing machine instructions, ambiguous branches, and nodes with no path to
`finish` are rejected before any machine is called. Graphviz does not need to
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
  cp "$HOME/.pi/agent/auth.json" "factory/assembly-lines/careful/machines/$machine/auth.json"
  chmod 600 "factory/assembly-lines/careful/machines/$machine/auth.json"
done
git check-ignore factory/assembly-lines/careful/machines/*/auth.json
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

From the repository root, validate the line without contacting an agent:

```sh
bin/factory --check-line
```

After login setup, build a fresh target by running the whole line:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-004
npm --prefix tetris/tetris-004 start
```

`--all` and one-pass operation have been removed: the line controls when to
continue, retry, and stop. The launcher resolves the default line relative to
itself. `--line <folder>` selects a line directory containing
`assembly-line.dot` and `machines/`, replacing `--machines`.
`--max-attempts <number>` limits attempts per task; the default is three.

Both `--seed` and `--target` are required for a build. Relative seed, target,
and explicit `--line` paths resolve from the caller's working directory.
A target keeps its own plan in `.factory/plan.md`. A fresh target starts fresh;
selecting an existing one resumes it. The factory never reads the plan's contents.

Work and plan commits include only the selected target, preserving unrelated
staged and unstaged edits. A successful run also commits the planner's final
update. Exhausting the task's attempt limit leaves its work uncommitted and
its task unfinished. The factory prints each machine's result and prints
`factory stopped` on reaching `finish`.

Each answer's last line that parses as JSON is its result. The current line
asks the planner for `complete`, the doer for a work description in `task`,
and the validator for `satisfied` and a string array `findings`. Changing the
edge labels changes the requested routing fields. An unreadable result, a
missing routing field, or a routing field that is not boolean stops the run.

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

The `@real-agent` examples remain optional live-agent checks; the supplied
step definitions currently cover the default suite. To try real behavior,
use the course README's commands with your configured harnesses. Keep earlier
generations intact when building a new target. Homework 004 has no optional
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
