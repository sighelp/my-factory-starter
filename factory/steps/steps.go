package steps

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/cucumber/godog"
)

type call struct {
	Agent        string   `json:"agent"`
	Machine      string   `json:"machine"`
	Cwd          string   `json:"cwd"`
	Args         []string `json:"args"`
	Prompt       string   `json:"prompt"`
	Instructions string   `json:"instructions"`
	ConfigDir    string   `json:"config_dir"`
	Login        string   `json:"login"`
}

type world struct {
	root, repo, source, agentBinary string
	target, seed, agent             string
	doer, lens                      string
	apiKey                          string
	attempts                        int
	output                          string
	runErr                          error
	ran                             bool
	beforeHead                      string
	absTarget                       bool
	settings                        map[string]any
	unrelated                       snapshot
	targets                         map[string]snapshot
}

func Register(sc *godog.ScenarioContext, source, agentBinary string) {
	w := &world{source: source, agentBinary: agentBinary}
	sc.After(func(ctx context.Context, _ *godog.Scenario, _ error) (context.Context, error) {
		if w.root != "" {
			return ctx, os.RemoveAll(w.root)
		}
		return ctx, nil
	})
	sc.Step(`^a copy of the factory$`, w.copyFactory)
	sc.Step(`^a new target$`, func() error {
		w.target = filepath.Join(w.repo, "target")
		return os.MkdirAll(w.target, 0755)
	})
	sc.Step(`^a seed describing a game of Tetris$`, func() error {
		w.seed = filepath.Join(w.repo, "seed.md")
		return os.WriteFile(w.seed, []byte("Build a terminal game of Tetris, started with npm start, within 24 rows.\n"), 0644)
	})
	sc.Step(`^the planner plans the tasks alpha and beta$`, func() error {
		w.agent = filepath.Join(w.root, "helpers", "chosen-agent")
		return nil
	})
	sc.Step(`^no harness is chosen$`, func() { w.agent = "" })
	sc.Step(`^no harness is chosen for the validator$`, func() error { return w.machineConfig("validator", "") })
	sc.Step(`^the factory runs$`, func() error { return w.run() })
	sc.Step(`^pi has been called$`, func() error { return w.called("pi", true) })
	w.registerMore(sc)
	w.registerMachines(sc)
	w.registerConfiguration(sc)
	w.registerAssemblyLine(sc)
}

func (w *world) env() []string {
	return append(os.Environ(),
		"PATH="+filepath.Join(w.root, "helpers")+string(os.PathListSeparator)+os.Getenv("PATH"),
		"FACTORY_TEST_STATE="+filepath.Join(w.root, "agent-state"),
		"FACTORY_TEST_PROVIDER_KEY="+w.apiKey,
		"GIT_CEILING_DIRECTORIES="+w.root,
		"GIT_AUTHOR_NAME=Factory Test", "GIT_AUTHOR_EMAIL=factory@example.test",
		"GIT_COMMITTER_NAME=Factory Test", "GIT_COMMITTER_EMAIL=factory@example.test",
		"GIT_CONFIG_GLOBAL="+os.DevNull, "GIT_CONFIG_NOSYSTEM=1")
}

func (w *world) git(dir string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir, cmd.Env = dir, w.env()
	output, err := cmd.CombinedOutput()
	if err != nil {
		return string(output), fmt.Errorf("git %v: %s: %w", args, output, err)
	}
	return strings.TrimSpace(string(output)), nil
}

func (w *world) copyFactory() error {
	var err error
	if err := os.MkdirAll(filepath.Join(w.source, ".build"), 0755); err != nil {
		return err
	}
	w.settings, w.targets = map[string]any{}, map[string]snapshot{}
	w.root, err = os.MkdirTemp(filepath.Join(w.source, ".build"), "example-")
	if err != nil {
		return err
	}
	w.repo = filepath.Join(w.root, "repo")
	for _, dir := range []string{"repo/factory", "repo/bin", "helpers", "agent-state"} {
		if err := os.MkdirAll(filepath.Join(w.root, dir), 0755); err != nil {
			return err
		}
	}
	for _, name := range []string{"main.go", "machine.go", "assembly_line.go", "go.mod", "go.sum", "factory", ".gitignore"} {
		data, err := os.ReadFile(filepath.Join(w.source, name))
		if err != nil {
			return err
		}
		mode := os.FileMode(0644)
		if name == "factory" {
			mode = 0755
		}
		if err := os.WriteFile(filepath.Join(w.repo, "factory", name), data, mode); err != nil {
			return err
		}
	}
	if err := os.Symlink("../factory/factory", filepath.Join(w.repo, "bin", "factory")); err != nil {
		return err
	}
	for _, name := range []string{"pi", "chosen-agent"} {
		if err := os.Symlink(w.agentBinary, filepath.Join(w.root, "helpers", name)); err != nil {
			return err
		}
	}
	for _, name := range []string{"planner", "doer", "validator"} {
		if err := w.machineConfig(name, "chosen-agent"); err != nil {
			return err
		}
		for file, text := range map[string]string{"AGENTS.md": "", "auth.json": "{\"test\":\"login\"}\n", ".gitignore": "*\n!.gitignore\n!AGENTS.md\n!machine.json\n"} {
			if file == "AGENTS.md" {
				data, err := os.ReadFile(filepath.Join(w.source, "assembly-lines", "careful", "machines", name, file))
				if err != nil {
					return err
				}
				text = string(data)
			}
			if err := os.WriteFile(filepath.Join(w.machineDir(name), file), []byte(text), 0600); err != nil {
				return err
			}
		}
	}
	graph, err := os.ReadFile(filepath.Join(w.source, "assembly-lines", "careful", "assembly-line.dot"))
	if err != nil {
		return err
	}
	if err := os.WriteFile(w.linePath(), graph, 0644); err != nil {
		return err
	}
	if _, err := w.git(w.repo, "init", "-q"); err != nil {
		return err
	}
	if _, err := w.git(w.repo, "add", "."); err != nil {
		return err
	}
	_, err = w.git(w.repo, "commit", "-qm", "Initial factory")
	return err
}

func (w *world) run() error {
	w.beforeHead = ""
	if _, err := os.Stat(w.target); err == nil {
		if head, err := w.git(w.target, "rev-parse", "--verify", "HEAD"); err == nil {
			w.beforeHead = head
		}
	} else if strings.HasPrefix(w.target, w.repo+string(filepath.Separator)) {
		w.beforeHead, _ = w.git(w.repo, "rev-parse", "--verify", "HEAD")
	}
	args := []string{}
	if w.seed != "" {
		seed, _ := filepath.Rel(w.repo, w.seed)
		args = append(args, "--seed", seed)
	}
	if w.target != "" {
		target, _ := filepath.Rel(w.repo, w.target)
		if w.absTarget {
			target = w.target
		}
		args = append(args, "--target", target)
	}
	if w.attempts > 0 {
		args = append(args, "--max-attempts", fmt.Sprint(w.attempts))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, filepath.Join(w.repo, "bin", "factory"), args...)
	cmd.Dir, cmd.Env = w.repo, w.env()
	output, err := cmd.CombinedOutput()
	w.output, w.runErr, w.ran = string(output), err, true
	if ctx.Err() != nil {
		return fmt.Errorf("factory did not stop: %w: %s", ctx.Err(), output)
	}
	return nil
}

func (w *world) calls() ([]call, error) {
	data, err := os.ReadFile(filepath.Join(w.root, "agent-state", "calls.jsonl"))
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var calls []call
	for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		var c call
		if err := json.Unmarshal([]byte(line), &c); err != nil {
			return nil, err
		}
		calls = append(calls, c)
	}
	return calls, nil
}

func (w *world) called(name string, want bool) error {
	calls, err := w.calls()
	if err != nil {
		return err
	}
	got := false
	for _, c := range calls {
		got = got || c.Agent == name
	}
	if got != want {
		return fmt.Errorf("called %s = %v, want %v; factory error: %v; output: %s", name, got, want, w.runErr, w.output)
	}
	return nil
}
