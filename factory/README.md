# Factory

A small Go program that coordinates three coding-agent machines:

- The **planner** writes the plan from the seed and marks tasks done after their
  work is validated and committed.
- The **doer** implements the next unfinished task. On a retry it records the
  validator's findings as subtasks, fixes them, and continues the same task.
- The **validator** reviews only the current task's changed work and reports a
  verdict and findings, without editing the plan or code.

The factory never reads the plan's contents. The machines read the files; the
factory reads their JSON results and handles Git.

## Validation lens

The default lens for Homework 2 is **usability**: controls, feedback, and the
display should make the current task usable and satisfy the seed. Override it
with `--lens <text>`, for example `--lens testability` or
`--lens internationalisation`.

Validation is scoped to the current planned task and regressions in existing
behavior. Later unfinished tasks and optional improvements are not blockers.
The validator uses the seed and declared supported environments; a review lens
does not introduce new mandatory wording, terminal sizes, platforms, or locales.

## Run

Run from the repository root:

```sh
# One pass: write a plan, or implement and validate the next task.
bin/factory --seed tetris/spec.md --target tetris/tetris-002

# Continue until the planner reports completion.
bin/factory --seed tetris/spec.md --target tetris/tetris-002 --all

# Choose a model, lens, and attempt limit.
bin/factory --seed tetris/spec.md --target tetris/tetris-002 \
  --model openai-codex/gpt-6.2-sol --lens usability --max-attempts 3 --all
```

Both `--seed` and `--target` are required. Paths are relative to the caller's
working directory, or may be absolute. Each target keeps its own plan in
`.factory/plan.md`. A fresh target starts fresh; an existing target resumes its
plan. Keep completed generations in their original targets for comparison.

A pass without a plan only asks the planner to create and commit one. Otherwise,
the planner reports whether any work remains, then the doer and validator make
attempts until validation is satisfied. The default limit is three attempts per
pass. A rejected verdict goes back to the doer, with instructions to record its
findings as subtasks and address them. Exhausting the limit stops with an error
and leaves the work uncommitted and its task unfinished.

After an accepted attempt, the factory commits the work. The planner then marks
the task done, and the factory commits that plan update before stopping or
continuing. Plan-only commits do not represent extra tasks. Staging and committing
are scoped to the selected target, preserving unrelated staged and unstaged
changes. The validator receives the current changed-file list, excluding plan
state, and is instructed to inspect those files and diffs rather than recheck
earlier committed tasks.

## Harnesses and results

All machines use Pi by default, in print mode with ephemeral sessions and
automatic context-file and skill loading disabled. `--agent <executable>` chooses
a default harness for all machines. Override individual machines with
`--planner-agent`, `--doer-agent`, or `--validator-agent`.

Each custom executable runs in the target and receives the prompt as its last
argument. The prompt starts with `Machine: planner`, `Machine: doer`, or
`Machine: validator`. A supplied `--model` is forwarded before the prompt on every
machine call; custom executables using this option must support that flag.
Without it, the harness keeps its configured model. Paths to executables are
resolved from the caller's working directory; bare names are found on `PATH`.

The last line of each answer that parses as JSON is its result. The planner must
return a boolean `complete`, the doer describes its work in `task`, and the
validator must return a boolean `satisfied` and an array of string `findings`:

```json
{"complete": false}
{"task": "set up the project"}
{"satisfied": false, "findings": ["Document the quit key in the display."]}
```

An empty `findings` array is valid. An unreadable result or a failed harness stops
the run. Unvalidated work is not committed; accepted work already committed before
a later planner error stays in history. The CLI prints each machine's result and
prints `factory stopped` once the planner reports completion.

## Checks

From `factory/`, run:

```sh
go test -v ./...
go vet ./...
```

The Gherkin runner reads `spec/features/` and excludes `@real-agent` by default.
Each example creates and removes an isolated copy of the factory and a test Git
repository. Machine doubles live under `steps/`, with their call logs, prompts,
and state outside the target. They simulate planning, work, accepted and rejected
validation, and retries without making live model calls. The planner double also
checks that the work is committed before checking its task off. Model-selection
tests check forwarding to Pi and custom harnesses.

The `factory` launcher builds the Go executable in the ignored `.build/` folder.
The `../bin/factory` symlink is the public entry point.
