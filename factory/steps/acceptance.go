package steps

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"strings"

	"github.com/cucumber/godog"
)

type snapshot struct {
	Files                map[string]string
	Index, Diff, History string
}

func (w *world) registerMore(sc *godog.ScenarioContext) {
	sc.Step(`^the chosen agent has been called$`, func() error { return w.called("chosen-agent", true) })
	sc.Step(`^pi has not been called$`, func() error { return w.called("pi", false) })
	sc.Step(`^the agent cannot be run$`, func() { w.agent = filepath.Join(w.root, "missing-agent") })
	sc.Step(`^no plan$`, w.noPlan)
	sc.Step(`^there is no plan$`, func() error { return absent(w.plan()) })
	sc.Step(`^there is a plan$`, func() error {
		if err := w.succeeded(); err != nil {
			return err
		}
		_, err := os.Stat(w.plan())
		return err
	})
	sc.Step(`^it reports that it could not run the agent$`, func() error { return w.reported("could not run the agent") })
	sc.Step(`^there are no new commits$`, w.noNewCommits)
	sc.Step(`^the plan has the tasks "([^"]*)" and "([^"]*)", and no others$`, w.exactTasks)
	sc.Step(`^a plan with three tasks, none of them done$`, func() error { return w.givenPlan(0) })
	sc.Step(`^a plan whose first task is done$`, func() error { return w.givenPlan(1) })
	sc.Step(`^a plan in which every task is done$`, func() error { return w.givenPlan(3) })
	sc.Step(`^the agent writes a file called SENTINEL$`, func() error { return w.configure("sentinel", true) })
	sc.Step(`^there is one new work commit$`, func() error { return w.workCount(1) })
	sc.Step(`^there are no new work commits$`, func() error { return w.workCount(0) })
	sc.Step(`^there are three new work commits$`, func() error { return w.workCount(3) })
	sc.Step(`^its only product file is SENTINEL$`, w.onlySentinel)
	sc.Step(`^the agent was pointed at the plan and at the seed$`, w.pointedAtFiles)
	sc.Step(`^the agent was asked for a result with the field "complete"$`, w.askedForResult)
	sc.Step(`^the agent says "([^"]*)" before its result$`, func(text string) error { return w.configure("chatter", text) })
	sc.Step(`^the factory runs to completion$`, func() error { return w.run() })
	sc.Step(`^the agent has been called once$`, w.calledOnce)
	sc.Step(`^the factory has stopped$`, func() error {
		// An invalid result is a stopped factory too; its error is checked separately.
		if !w.ran {
			return fmt.Errorf("factory has not completed an invocation")
		}
		if w.runErr != nil && !strings.Contains(w.output, "task hit its limit") && !strings.Contains(w.output, "could not read the validator's result") {
			return w.succeeded()
		}
		return nil
	})
	sc.Step(`^the plan shows the first task as done$`, func() error { return w.taskState(0, true) })
	sc.Step(`^the plan shows the other two as not done$`, func() error {
		if err := w.taskState(1, false); err != nil {
			return err
		}
		return w.taskState(2, false)
	})
	sc.Step(`^it contains the work for the first task$`, func() error { return w.committedProduct("alpha.txt") })
	sc.Step(`^it contains the work for the second task$`, func() error { return w.committedProduct("beta.txt") })
	sc.Step(`^the plan shows every task as done$`, func() error { return w.allTasks(true) })
	sc.Step(`^the plan shows every task as not done$`, func() error { return w.allTasks(false) })
	sc.Step(`^the agent answers in prose, with no result$`, func() error { return w.configure("no_result", true) })
	sc.Step(`^it reports that it could not read the agent's result$`, func() error { return w.reported("could not read the agent's result") })
	sc.Step(`^no seed is chosen$`, func() { w.seed = "" })
	sc.Step(`^the seed has been deleted$`, func() error { return os.Remove(w.seed) })
	sc.Step(`^it reports that there is no seed$`, func() error { return w.reported("no seed") })
	sc.Step(`^no agent has been called$`, func() error {
		calls, err := w.calls()
		if err != nil {
			return err
		}
		if len(calls) != 0 {
			return fmt.Errorf("agent was called %d times", len(calls))
		}
		return nil
	})
	sc.Step(`^the committed plan matches the plan on disk$`, w.committedPlan)
	sc.Step(`^the target has no uncommitted changes$`, w.cleanTarget)
	sc.Step(`^the plan still has those three tasks$`, func() error {
		entries, err := w.planTasks()
		if err != nil {
			return err
		}
		if strings.Join(entries, ",") != "alpha,beta,gamma" {
			return fmt.Errorf("tasks changed: %v", entries)
		}
		return nil
	})
	sc.Step(`^the plan is \.factory/plan\.md in the target$`, func() error {
		if err := w.succeeded(); err != nil {
			return err
		}
		_, err := os.Stat(w.plan())
		return err
	})
	sc.Step(`^there is no plan in the factory's folder$`, func() error { return absent(filepath.Join(w.repo, "factory", ".factory", "plan.md")) })
	sc.Step(`^the plan shows the first two tasks as done$`, func() error {
		if err := w.taskState(0, true); err != nil {
			return err
		}
		return w.taskState(1, true)
	})
	sc.Step(`^the agent keeps its plan in prose$`, func() error { return w.configure("prose", true) })
	sc.Step(`^the work for alpha and beta has been committed$`, func() error {
		for _, name := range []string{"alpha.txt", "beta.txt"} {
			if _, err := w.git(w.target, "cat-file", "-e", "HEAD:./"+name); err != nil {
				return err
			}
		}
		// Line configuration belongs to the target now, but is not product
		// work. A run must not stage or commit those setup changes.
		status, err := w.git(w.target, "status", "--porcelain", "--", ".", ":(exclude).assembly-lines")
		if err != nil {
			return err
		}
		if status != "" {
			return fmt.Errorf("uncommitted product work: %s", status)
		}
		return nil
	})
	sc.Step(`^the factory has staged and unstaged changes$`, w.dirtyFactory)
	sc.Step(`^no target is chosen$`, func() { w.omitTarget = true })
	sc.Step(`^it reports that a target is required$`, func() error { return w.reported("a target is required") })
	sc.Step(`^the factory's own files and unrelated uncommitted changes are as they were$`, w.unchangedUnrelated)
	sc.Step(`^the target folder does not exist$`, func() error { return os.RemoveAll(w.target) })
	sc.Step(`^the target uses the containing repository$`, w.containingRepository)
	sc.Step(`^the target is outside any Git repository$`, w.standaloneTarget)
	sc.Step(`^the target is a Git repository$`, func() error {
		if err := w.succeeded(); err != nil {
			return err
		}
		_, err := os.Stat(filepath.Join(w.target, ".git"))
		return err
	})
	sc.Step(`^the factory builds the target "([^"]*)" to completion$`, w.buildTarget)
	sc.Step(`^the factory builds the same target using its absolute path$`, func() error { w.absTarget = true; return w.run() })
	sc.Step(`^the target "([^"]*)" is unchanged$`, w.unchangedTarget)
	sc.Step(`^the targets "([^"]*)" and "([^"]*)" each have their own completed plan and committed work$`, w.separateTargets)
}

func (w *world) plan() string { return filepath.Join(w.runDir(), "plan.md") }

func absent(path string) error {
	_, err := os.Stat(path)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	return fmt.Errorf("unexpected file: %s", path)
}

func (w *world) succeeded() error {
	if w.runErr != nil {
		return fmt.Errorf("factory failed: %w\n%s", w.runErr, w.output)
	}
	return nil
}

func (w *world) reported(text string) error {
	if w.runErr == nil || !strings.Contains(strings.ToLower(w.output), text) {
		return fmt.Errorf("wanted failure containing %q, got error %v and output %q", text, w.runErr, w.output)
	}
	return nil
}

func (w *world) configure(key string, value any) error {
	w.settings[key] = value
	data, err := json.Marshal(w.settings)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(w.root, "agent-state", "settings.json"), data, 0644)
}

func (w *world) noPlan() error {
	if err := absent(w.plan()); err != nil {
		return fmt.Errorf("fixture expected no plan: %w", err)
	}
	return nil
}

func (w *world) givenPlan(done int) error {
	if err := os.MkdirAll(filepath.Dir(w.plan()), 0755); err != nil {
		return err
	}
	var plan strings.Builder
	for i, name := range []string{"alpha", "beta", "gamma"} {
		name = w.taskPrefix + name
		mark := " "
		if i < done {
			mark = "x"
			if err := os.WriteFile(filepath.Join(w.target, name+".txt"), []byte("Implemented "+name+"\n"), 0644); err != nil {
				return err
			}
		}
		fmt.Fprintf(&plan, "- [%s] %s\n", mark, name)
	}
	if err := os.WriteFile(w.plan(), []byte(plan.String()), 0644); err != nil {
		return err
	}
	if _, err := w.git(w.target, "add", "--", "."); err != nil {
		return err
	}
	_, err := w.git(w.target, "commit", "--only", "-qm", "Initial plan", "--", ".")
	return err
}

func (w *world) planTasks() ([]string, error) {
	data, err := os.ReadFile(w.plan())
	if err != nil {
		return nil, err
	}
	var tasks []string
	for _, line := range strings.Split(string(data), "\n") {
		if strings.HasPrefix(line, "- [ ] ") || strings.HasPrefix(line, "- [x] ") {
			tasks = append(tasks, line[6:])
		}
	}
	return tasks, nil
}

func (w *world) exactTasks(first, second string) error {
	if err := w.succeeded(); err != nil {
		return err
	}
	tasks, err := w.planTasks()
	if err != nil {
		return err
	}
	if !reflect.DeepEqual(tasks, []string{first, second}) {
		return fmt.Errorf("tasks = %v, want exactly %s and %s", tasks, first, second)
	}
	return nil
}

func (w *world) taskState(index int, done bool) error {
	// A task that reaches its attempt limit must leave top-level tasks undone.
	if w.runErr != nil && !strings.Contains(w.output, "task hit its limit") {
		return w.succeeded()
	}
	data, err := os.ReadFile(w.plan())
	if err != nil {
		return err
	}
	var lines []string
	for _, line := range strings.Split(string(data), "\n") {
		if strings.HasPrefix(line, "- [") {
			lines = append(lines, line)
		}
	}
	if index >= len(lines) {
		return fmt.Errorf("missing task %d in %s", index+1, data)
	}
	got := strings.HasPrefix(lines[index], "- [x] ")
	if got != done {
		return fmt.Errorf("task %d done = %v, want %v", index+1, got, done)
	}
	return nil
}

func (w *world) allTasks(done bool) error {
	tasks, err := w.planTasks()
	if err != nil {
		return err
	}
	if len(tasks) == 0 {
		return fmt.Errorf("no tasks found")
	}
	for i := range tasks {
		if err := w.taskState(i, done); err != nil {
			return err
		}
	}
	return nil
}

func (w *world) newCommits() ([]string, error) {
	revision := "HEAD"
	if w.beforeHead != "" {
		revision = w.beforeHead + "..HEAD"
	}
	text, err := w.git(w.target, "log", "--format=%H", revision, "--", ".")
	if err != nil {
		return nil, err
	}
	return strings.Fields(text), nil
}

func (w *world) noNewCommits() error {
	if w.target == "" {
		return fmt.Errorf("no target available to inspect history")
	}
	commits, err := w.newCommits()
	if err != nil {
		return err
	}
	if len(commits) != 0 {
		return fmt.Errorf("unexpected new commits: %v", commits)
	}
	return nil
}

func (w *world) workFiles() ([][]string, error) {
	commits, err := w.newCommits()
	if err != nil {
		return nil, err
	}
	var work [][]string
	for _, commit := range commits {
		text, err := w.git(w.target, "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "--relative", commit, "--", ".")
		if err != nil {
			return nil, err
		}
		var products []string
		for _, name := range strings.Split(text, "\n") {
			if name != "" && !strings.HasPrefix(name, ".assembly-lines/") {
				products = append(products, name)
			}
		}
		if len(products) > 0 {
			work = append(work, products)
		}
	}
	return work, nil
}

func (w *world) workCount(want int) error {
	if want > 0 {
		if err := w.succeeded(); err != nil {
			return err
		}
	}
	work, err := w.workFiles()
	if err != nil {
		return err
	}
	if len(work) != want {
		return fmt.Errorf("work commits = %v, want %d", work, want)
	}
	return nil
}

func (w *world) onlySentinel() error {
	work, err := w.workFiles()
	if err != nil {
		return err
	}
	if !reflect.DeepEqual(work, [][]string{{"SENTINEL"}}) {
		return fmt.Errorf("product files = %v, want only SENTINEL", work)
	}
	return nil
}

func (w *world) committedProduct(name string) error {
	work, err := w.workFiles()
	if err != nil {
		return err
	}
	if len(work) != 1 || len(work[0]) != 1 || work[0][0] != name {
		return fmt.Errorf("committed work = %v, want %s", work, name)
	}
	return nil
}

func (w *world) committedPlan() error {
	got, err := w.git(w.target, "show", "HEAD:./.assembly-lines/"+w.lineName+"/runs/"+w.runName+"/plan.md")
	if err != nil {
		return err
	}
	data, err := os.ReadFile(w.plan())
	if err != nil {
		return err
	}
	if got != strings.TrimSpace(string(data)) {
		return fmt.Errorf("committed plan differs from plan on disk")
	}
	return nil
}

func (w *world) cleanTarget() error {
	if err := w.succeeded(); err != nil {
		return err
	}
	text, err := w.git(w.target, "status", "--porcelain", "--", ".")
	if err != nil {
		return err
	}
	if text != "" {
		return fmt.Errorf("uncommitted target changes: %s", text)
	}
	return nil
}

func (w *world) pointedAtFiles() error {
	if err := w.succeeded(); err != nil {
		return err
	}
	calls, err := w.machineCalls("doer")
	if err != nil {
		return err
	}
	if len(calls) != 3 {
		return fmt.Errorf("wanted three doer calls, got %d", len(calls))
	}
	for _, c := range calls {
		if c.Cwd != w.target || !strings.Contains(c.Prompt, w.seed) || !strings.Contains(c.Prompt, w.plan()) {
			return fmt.Errorf("agent cwd or seed/plan paths are wrong: %+v", c)
		}
	}
	return nil
}

func (w *world) askedForResult() error {
	if err := w.succeeded(); err != nil {
		return err
	}
	calls, err := w.machineCalls("planner")
	if err != nil {
		return err
	}
	if len(calls) == 0 {
		return fmt.Errorf("planner was not called")
	}
	prompt := strings.ToLower(calls[0].Prompt)
	for _, word := range []string{"json", "result", `"complete"`} {
		if !strings.Contains(prompt, word) {
			return fmt.Errorf("prompt does not ask for %q: %s", word, prompt)
		}
	}
	return nil
}

func (w *world) calledOnce() error {
	if err := w.succeeded(); err != nil {
		return err
	}
	calls, err := w.calls()
	if err != nil {
		return err
	}
	if len(calls) != 1 {
		return fmt.Errorf("agent calls = %d, want 1", len(calls))
	}
	return nil
}

var unrelatedPaths = []string{"factory", "staged.txt", "unstaged.txt", "both.txt", "untracked.txt", "seed.md"}

func (w *world) captureUnrelated() (snapshot, error) {
	s := snapshot{Files: map[string]string{}}
	for _, name := range []string{"factory/main.go", "factory/go.mod", "factory/go.sum", "factory/factory", "factory/.gitignore", "staged.txt", "unstaged.txt", "both.txt", "untracked.txt", "seed.md"} {
		data, err := os.ReadFile(filepath.Join(w.repo, name))
		if err != nil {
			return s, err
		}
		s.Files[name] = string(data)
	}
	var err error
	s.Index, err = w.git(w.repo, append([]string{"diff", "--cached", "--binary", "--"}, unrelatedPaths...)...)
	if err != nil {
		return s, err
	}
	s.Diff, err = w.git(w.repo, append([]string{"diff", "--binary", "--"}, unrelatedPaths...)...)
	if err != nil {
		return s, err
	}
	s.History, err = w.git(w.repo, append([]string{"log", "--format=%H", "--"}, unrelatedPaths...)...)
	return s, err
}

func (w *world) dirtyFactory() error {
	for _, name := range []string{"staged.txt", "unstaged.txt", "both.txt"} {
		if err := os.WriteFile(filepath.Join(w.repo, name), []byte("original\n"), 0644); err != nil {
			return err
		}
	}
	if _, err := w.git(w.repo, "add", "--", "seed.md", "staged.txt", "unstaged.txt", "both.txt"); err != nil {
		return err
	}
	if _, err := w.git(w.repo, "commit", "-qm", "Unrelated baseline"); err != nil {
		return err
	}
	mainPath := filepath.Join(w.repo, "factory", "main.go")
	main, err := os.ReadFile(mainPath)
	if err != nil {
		return err
	}
	if err := os.WriteFile(mainPath, append(main, []byte("\n// Staged student change.\n")...), 0644); err != nil {
		return err
	}
	for _, name := range []string{"staged.txt", "both.txt"} {
		if err := os.WriteFile(filepath.Join(w.repo, name), []byte("staged change\n"), 0644); err != nil {
			return err
		}
	}
	if _, err := w.git(w.repo, "add", "--", "factory/main.go", "staged.txt", "both.txt"); err != nil {
		return err
	}
	main, err = os.ReadFile(mainPath)
	if err != nil {
		return err
	}
	if err := os.WriteFile(mainPath, append(main, []byte("// Unstaged student change.\n")...), 0644); err != nil {
		return err
	}
	for _, name := range []string{"unstaged.txt", "both.txt", "untracked.txt"} {
		if err := os.WriteFile(filepath.Join(w.repo, name), []byte("unstaged change\n"), 0644); err != nil {
			return err
		}
	}
	w.unrelated, err = w.captureUnrelated()
	return err
}

func (w *world) unchangedUnrelated() error {
	got, err := w.captureUnrelated()
	if err != nil {
		return err
	}
	if !reflect.DeepEqual(got, w.unrelated) {
		return fmt.Errorf("factory files, unrelated history, staged changes, or unstaged changes were modified")
	}
	return nil
}

func (w *world) containingRepository() error {
	if err := w.succeeded(); err != nil {
		return err
	}
	top, err := w.git(w.target, "rev-parse", "--show-toplevel")
	if err != nil {
		return err
	}
	if top != w.repo {
		return fmt.Errorf("repository = %s, want containing repository %s", top, w.repo)
	}
	return absent(filepath.Join(w.target, ".git"))
}

func (w *world) targetSnapshot(target string) (snapshot, error) {
	s := snapshot{Files: map[string]string{}}
	err := filepath.WalkDir(target, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if d.Name() == ".git" {
				return filepath.SkipDir
			}
			return nil
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(target, path)
		if err != nil {
			return err
		}
		s.Files[rel] = string(data)
		return nil
	})
	if err != nil {
		return s, err
	}
	s.History, err = w.git(target, "log", "--format=%H", "--", ".")
	return s, err
}

func (w *world) buildTarget(name string) error {
	w.target, w.absTarget = filepath.Join(w.repo, name), false
	if err := w.run(); err != nil {
		return err
	}
	if err := w.succeeded(); err != nil {
		return err
	}
	if _, exists := w.targets[name]; !exists {
		s, err := w.targetSnapshot(w.target)
		if err != nil {
			return err
		}
		w.targets[name] = s
	}
	return nil
}

func (w *world) unchangedTarget(name string) error {
	want, ok := w.targets[name]
	if !ok {
		return fmt.Errorf("no baseline snapshot for %s", name)
	}
	got, err := w.targetSnapshot(filepath.Join(w.repo, name))
	if err != nil {
		return err
	}
	if !reflect.DeepEqual(got, want) {
		return fmt.Errorf("target %s changed its files or commit history", name)
	}
	return nil
}

func (w *world) separateTargets(first, second string) error {
	old := w.target
	defer func() { w.target = old }()
	for _, name := range []string{first, second} {
		w.target = filepath.Join(w.repo, name)
		if err := w.allTasks(true); err != nil {
			return err
		}
		if err := w.committedPlan(); err != nil {
			return err
		}
		if err := w.cleanTarget(); err != nil {
			return err
		}
		for _, product := range []string{"alpha.txt", "beta.txt"} {
			if _, err := w.git(w.target, "cat-file", "-e", "HEAD:./"+product); err != nil {
				return err
			}
		}
	}
	return nil
}
