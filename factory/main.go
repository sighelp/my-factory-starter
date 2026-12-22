package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	seed := flag.String("seed", "", "seed file (required)")
	target := flag.String("target", "", "target folder (required)")
	agent := flag.String("agent", "pi", "agent executable; a custom agent receives the prompt as its only argument")
	model := flag.String("model", "", "model passed to the agent, for example provider/model (defaults to the agent's setting)")
	all := flag.Bool("all", false, "repeat until the agent reports completion")
	flag.Parse()
	if *seed == "" {
		return fmt.Errorf("no seed: --seed is required")
	}
	seedPath, err := filepath.Abs(*seed)
	if err != nil {
		return err
	}
	if info, err := os.Stat(seedPath); err != nil || info.IsDir() {
		return fmt.Errorf("no seed: %s is not a file", seedPath)
	}
	if *target == "" {
		return fmt.Errorf("a target is required: use --target")
	}
	targetPath, err := filepath.Abs(*target)
	if err != nil {
		return err
	}
	pi := filepath.Base(*agent) == "pi"
	if strings.ContainsRune(*agent, filepath.Separator) {
		*agent, err = filepath.Abs(*agent)
		if err != nil {
			return err
		}
	}
	if err := os.MkdirAll(targetPath, 0755); err != nil {
		return err
	}
	if _, err := git(targetPath, "rev-parse", "--show-toplevel"); err != nil {
		if _, err := git(targetPath, "init", "-q"); err != nil {
			return err
		}
	}
	prompt := fmt.Sprintf(`Build software in the current target directory using these files:
Seed: %s
Plan: %s

Read the seed to learn what to build. If no plan exists, write a short task plan
at the plan path and stop this pass without implementing any product code.
Otherwise read the plan, implement exactly one remaining task, and mark it done.
If no tasks remain, report completion. Keep all generated work inside the target.
The factory handles Git staging and commits; leave those operations to it.

Finish with a result on one line of JSON. The boolean field "complete" says
whether the plan is complete. Include a string field "task" naming any task you
implemented. For example: {"complete": false, "task": "set up the project"}.
When no tasks remain, answer {"complete": true}.
`, seedPath, filepath.Join(targetPath, ".factory", "plan.md"))

	for {
		args := []string{}
		if pi {
			args = append(args, "--print", "--no-session", "--no-context-files", "--no-skills")
		}
		if *model != "" {
			args = append(args, "--model", *model)
		}
		cmd := exec.Command(*agent, append(args, prompt)...)
		cmd.Dir, cmd.Stderr = targetPath, os.Stderr
		output, err := cmd.Output()
		if err != nil {
			return fmt.Errorf("could not run the agent: %w", err)
		}
		raw, complete, task, err := readResult(string(output))
		if err != nil {
			return err
		}
		if _, err := git(targetPath, "add", "-A", "--", "."); err != nil {
			return err
		}
		changes, err := git(targetPath, "diff", "--cached", "--name-only", "--", ".")
		if err != nil {
			return err
		}
		if strings.TrimSpace(changes) != "" {
			if task == "" {
				task = "Update target plan"
			}
			// --only and the pathspec preserve other paths already in the index.
			if _, err := git(targetPath, "commit", "--only", "-qm", task, "--", "."); err != nil {
				return err
			}
		}
		fmt.Println(raw)
		if complete {
			fmt.Println("factory stopped")
		}
		if complete || !*all {
			return nil
		}
	}
}

// Only the last JSON line is the result, even when earlier lines contain JSON.
func readResult(output string) (string, bool, string, error) {
	lines := strings.Split(output, "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		raw := strings.TrimSpace(lines[i])
		if !json.Valid([]byte(raw)) {
			continue
		}
		var result struct {
			Complete *bool  `json:"complete"`
			Task     string `json:"task"`
		}
		if err := json.Unmarshal([]byte(raw), &result); err != nil || result.Complete == nil {
			break
		}
		return raw, *result.Complete, result.Task, nil
	}
	return "", false, "", fmt.Errorf("could not read the agent's result: expected a JSON object with a boolean \"complete\" field")
}

func git(target string, args ...string) (string, error) {
	cmd := exec.Command("git", append([]string{"-C", target}, args...)...)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("git %s: %w\n%s", strings.Join(args, " "), err, output)
	}
	return string(output), nil
}
