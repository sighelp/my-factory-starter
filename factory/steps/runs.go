package steps

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/cucumber/godog"
)

type runFixture struct {
	Target, Seed, Line string
}

func (w *world) sourceLine() string {
	return filepath.Join(w.source, "..", "tetris", "tetris-005", ".assembly-lines", "careful")
}

func (w *world) newTarget(game string) error {
	w.target = filepath.Join(w.repo, game)
	w.seed = filepath.Join(w.repo, "seed.md")
	if game == "Snake" {
		w.seed = filepath.Join(w.repo, "snake-seed.md")
	}
	if err := os.MkdirAll(w.target, 0755); err != nil {
		return err
	}
	return os.WriteFile(w.seed, []byte("Build a terminal game of "+game+".\n"), 0644)
}

func (w *world) addLine(name string, validated bool) error {
	previous := w.lineName
	w.lineName = name
	defer func() { w.lineName = previous }()
	roles := []string{"planner", "doer"}
	if validated {
		roles = append(roles, "validator")
	}
	for _, role := range roles {
		if err := w.machineConfig(role, "chosen-agent"); err != nil {
			return err
		}
		instructions, err := os.ReadFile(filepath.Join(w.sourceLine(), "machines", role, "AGENTS.md"))
		if err != nil {
			return err
		}
		for file, data := range map[string]string{
			"AGENTS.md": string(instructions), "auth.json": `{"test":"login"}`,
			".gitignore": "*\n!.gitignore\n!AGENTS.md\n!machine.json\n",
		} {
			if err := os.WriteFile(filepath.Join(w.machineDir(role), file), []byte(data), 0600); err != nil {
				return err
			}
		}
	}
	graph := "digraph line {\nstart -> planner\nplanner -> doer [label=\"not complete\"]\nplanner -> finish [label=\"complete\"]\ndoer -> planner\n}\n"
	if validated {
		data, err := os.ReadFile(filepath.Join(w.sourceLine(), "assembly-line.dot"))
		if err != nil {
			return err
		}
		graph = string(data)
	}
	if err := os.WriteFile(w.linePath(), []byte(graph), 0644); err != nil {
		return err
	}
	return nil
}

func (w *world) registerRuns(sc *godog.ScenarioContext) {
	sc.Step(`^a new target, with a seed describing a game of (Tetris|Snake)$`, w.newTarget)
	sc.Step(`^the target has an assembly line "([^"]*)" on which the doer's work is validated$`, func(name string) error { return w.addLine(name, true) })
	sc.Step(`^the target has an assembly line "([^"]*)" on which the doer goes straight to the planner$`, func(name string) error { return w.addLine(name, false) })
	sc.Step(`^a run named "([^"]*)", on the "([^"]*)" line, with that seed and target$`, func(name, line string) {
		w.runs[name] = runFixture{w.target, w.seed, line}
		w.runName, w.lineName = name, line
	})
	sc.Step(`^the factory runs the "([^"]*)" run$`, func(name string) error { return w.runNamed(name, false, "") })
	sc.Step(`^the factory runs the "([^"]*)" run, given only its name and target$`, func(name string) error { return w.runNamed(name, true, "") })
	sc.Step(`^the factory runs the "([^"]*)" run on the "([^"]*)" line$`, func(name, line string) error { return w.runNamed(name, false, line) })
	sc.Step(`^the "([^"]*)" run has been started$`, w.startedRun)
	sc.Step(`^the factory refuses$`, func() error {
		if w.runErr == nil {
			return fmt.Errorf("factory accepted invalid settings")
		}
		return nil
	})
	sc.Step(`^it says the "([^"]*)" run already has a line$`, func(name string) error { return w.reported(fmt.Sprintf("run %q already has a line", name)) })
	sc.Step(`^the "([^"]*)" line has been copied into the target$`, w.copyLine)
	sc.Step(`^a plan for each run with three tasks of its own, none of them done$`, func() error {
		for name := range w.runs {
			w.selectRun(name)
			w.taskPrefix = name + "-"
			if err := w.givenPlan(0); err != nil {
				return err
			}
		}
		w.taskPrefix = ""
		return nil
	})
	sc.Step(`^on the "([^"]*)" line, the doer's AGENTS.md says "([^"]*)"$`, func(line, text string) error {
		previous := w.lineName
		w.lineName = line
		defer func() { w.lineName = previous }()
		return w.machineInstructions("doer", text)
	})
	sc.Step(`^the validator has been called twice$`, func() error { return w.machineCount("validator", 2) })
	sc.Step(`^the validator was called for the "([^"]*)" run$`, func(name string) error { return w.validatorForRun(name, true) })
	sc.Step(`^the validator was not called for the "([^"]*)" run$`, func(name string) error { return w.validatorForRun(name, false) })
	sc.Step(`^the validator was pointed at the run's folder$`, func() error {
		calls, err := w.machineCalls("validator")
		if err != nil {
			return err
		}
		if len(calls) == 0 {
			return fmt.Errorf("validator not called")
		}
		for _, c := range calls {
			if !strings.Contains(c.Prompt, "Run folder: "+w.runDir()+"\n") {
				return fmt.Errorf("validator not pointed at run folder")
			}
		}
		return nil
	})
	sc.Step(`^the plan is plan.md in the "([^"]*)" line's runs folder, under tetris$`, func(line string) error {
		if w.plan() != filepath.Join(w.target, ".assembly-lines", line, "runs", "tetris", "plan.md") {
			return fmt.Errorf("wrong plan path")
		}
		_, err := os.Stat(w.plan())
		return err
	})
	sc.Step(`^the run's folder has no uncommitted changes$`, w.cleanRun)
	sc.Step(`^the run's folder has been committed in commits of its own$`, w.separateRunCommits)
	sc.Step(`^each run has its own plan$`, w.separateRunPlans)
	sc.Step(`^each target holds only its own run's work$`, w.separateRunWork)
	sc.Step(`^the validator has been taken out of the "([^"]*)" line, so the doer goes straight to the planner$`, func(line string) error { return w.addLine(line, false) })
	sc.Step(`^"([^"]*)" is misspelt "([^"]*)" throughout the "([^"]*)" line$`, func(from, to, line string) error {
		w.lineName = line
		return w.editLine(func(graph string) string { return strings.ReplaceAll(graph, from, to) })
	})
}

func (w *world) runDir() string {
	return filepath.Join(w.target, ".assembly-lines", w.lineName, "runs", w.runName)
}
func (w *world) selectRun(name string) {
	r := w.runs[name]
	w.target, w.seed, w.lineName, w.runName = r.Target, r.Seed, r.Line, name
}
func (w *world) runNamed(name string, only bool, line string) error {
	w.selectRun(name)
	w.onlyRemembered = only
	if line != "" {
		w.lineName = line
	}
	return w.run()
}
func (w *world) startedRun(name string) error {
	w.selectRun(name)
	data, err := json.Marshal(map[string]string{"line": w.lineName, "seed": w.seed})
	if err != nil {
		return err
	}
	if err := os.MkdirAll(w.runDir(), 0755); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(w.runDir(), "run.json"), data, 0644)
}
func (w *world) standaloneTarget() error {
	old := w.target
	target := filepath.Join(w.root, "standalone")
	if err := os.Rename(old, target); err != nil {
		return err
	}
	for name, r := range w.runs {
		if r.Target == old {
			r.Target = target
			w.runs[name] = r
		}
	}
	w.target = target
	return nil
}
func (w *world) copyLine(name string) error {
	for _, r := range w.runs {
		if r.Target != w.target {
			source := filepath.Join(r.Target, ".assembly-lines", name)
			dest := filepath.Join(w.target, ".assembly-lines", name)
			return filepath.WalkDir(source, func(path string, d fs.DirEntry, err error) error {
				if err != nil {
					return err
				}
				rel, _ := filepath.Rel(source, path)
				if d.IsDir() {
					if d.Name() == "runs" {
						return filepath.SkipDir
					}
					return os.MkdirAll(filepath.Join(dest, rel), 0755)
				}
				data, err := os.ReadFile(path)
				if err != nil {
					return err
				}
				return os.WriteFile(filepath.Join(dest, rel), data, 0600)
			})
		}
	}
	return fmt.Errorf("no source line %s", name)
}
func (w *world) validatorForRun(name string, want bool) error {
	w.selectRun(name)
	calls, err := w.machineCalls("validator")
	if err != nil {
		return err
	}
	if (len(calls) > 0) != want {
		return fmt.Errorf("validator called for %s = %v, want %v", name, len(calls) > 0, want)
	}
	return nil
}
func (w *world) cleanRun() error {
	rel, _ := filepath.Rel(w.target, w.runDir())
	status, err := w.git(w.target, "status", "--porcelain", "--", rel)
	if err != nil {
		return err
	}
	if status != "" {
		return fmt.Errorf("uncommitted run files: %s", status)
	}
	return nil
}
func (w *world) separateRunCommits() error {
	commits, err := w.newCommits()
	if err != nil {
		return err
	}
	prefix, _ := filepath.Rel(w.target, w.runDir())
	prefix += "/"
	found := false
	for _, commit := range commits {
		files, err := w.git(w.target, "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "--relative", commit, "--", ".")
		if err != nil {
			return err
		}
		run, other := false, false
		for _, file := range strings.Fields(files) {
			if strings.HasPrefix(file, prefix) {
				run = true
			} else {
				other = true
			}
		}
		if run && other {
			return fmt.Errorf("run record mixed with other files in %s", commit)
		}
		found = found || run
	}
	if !found {
		return fmt.Errorf("run folder was never committed")
	}
	return nil
}
func (w *world) separateRunPlans() error {
	paths := map[string]bool{}
	for name := range w.runs {
		w.selectRun(name)
		if paths[w.plan()] {
			return fmt.Errorf("runs share a plan")
		}
		paths[w.plan()] = true
		if err := w.allTasks(true); err != nil {
			return err
		}
	}
	return nil
}
func (w *world) separateRunWork() error {
	for name, r := range w.runs {
		w.selectRun(name)
		data, err := os.ReadFile(w.plan())
		if err != nil {
			return err
		}
		for _, line := range strings.Split(string(data), "\n") {
			if !strings.HasPrefix(line, "- [x] ") {
				continue
			}
			task := strings.TrimPrefix(line, "- [x] ")
			if _, err := w.git(r.Target, "cat-file", "-e", "HEAD:./"+task+".txt"); err != nil {
				return err
			}
			for other, otherRun := range w.runs {
				if otherRun.Target != r.Target {
					if _, err := os.Stat(filepath.Join(otherRun.Target, task+".txt")); err == nil {
						return fmt.Errorf("%s work leaked into %s", name, other)
					}
				}
			}
		}
	}
	return nil
}
