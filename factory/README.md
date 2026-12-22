# Factory

A small Go program that asks a coding agent to make a plan or implement one task,
commits the target's changes, and optionally repeats until the agent reports
completion. The agent reads the seed and maintains the plan; the factory reads
the agent's JSON result.

Run these commands from the repository root:

```sh
# One pass: write a plan, or implement the next task.
bin/factory --seed tetris/spec.md --target tetris/tetris-001

# Keep making passes until the agent reports completion.
bin/factory --seed tetris/spec.md --target tetris/tetris-001 --all

# Choose a model for every pass in a fresh target.
bin/factory --seed tetris/spec.md --target tetris/tetris-001-luna \
  --model openai-codex/gpt-6-luna --all
```

Both `--seed` and `--target` are required. Paths are relative to the caller's
working directory, or may be absolute. Each target keeps its plan in
`.factory/plan.md`. Reusing a target resumes its plan; a new target starts fresh.

The default agent is Pi, invoked in print mode with an ephemeral session and
automatic context-file and skill loading disabled. Pi uses its existing login
and model settings. To choose another agent, pass `--agent <executable>`.
A custom executable receives the prompt as its only argument, runs inside the
target, and must write its answer to standard output. Executable paths are
resolved from the caller's working directory; bare names are found on `PATH`.
When `--model <provider/model>` is supplied, the factory passes `--model` and
that value before the prompt on every pass. Custom executables using this option
must support that flag. Omitting it keeps the agent's configured model.

The last line of the answer that parses as JSON must be an object such as:

```json
{"complete": false, "task": "set up the project"}
```

`complete` must be a boolean. Set it to `true` when the plan is finished.
An agent failure or unreadable result stops the factory without making a commit
for that pass. A successful pass commits changed target files, including the
plan, while preserving staged and unstaged changes outside the target. Completion
is reported only after the final plan changes have been committed.

From `factory/`, run the automated acceptance suite:

```sh
go test -v ./...
```

It runs `spec/features/`, excluding `@real-agent`. Each example creates and
removes an isolated copy of the factory and a test Git repository. Test agents
live under `steps/`, receive the same prompts as real agents, and log their calls
and inputs outside the target. The suite uses no live model calls.

The `factory` launcher builds the Go executable in the ignored `.build/` folder.
The `../bin/factory` symlink is the public entry point.
