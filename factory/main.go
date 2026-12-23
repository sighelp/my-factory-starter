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

type result struct {
	Complete  *bool     `json:"complete"`
	Satisfied *bool     `json:"satisfied"`
	Findings  *[]string `json:"findings"`
	Task      string    `json:"task"`
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	seed := flag.String("seed", "", "seed file (required)")
	target := flag.String("target", "", "target folder (required)")
	maxAttempts := flag.Int("max-attempts", 3, "maximum doer/validator attempts per pass")
	all := flag.Bool("all", false, "repeat passes until the planner reports completion")
	machinesDir := flag.String("machines", "machines", "machine configuration directory")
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
	if *maxAttempts < 1 {
		return fmt.Errorf("--max-attempts must be at least 1")
	}
	targetPath, err := filepath.Abs(*target)
	if err != nil {
		return err
	}
	machines, err := loadMachines(*machinesDir)
	if err != nil {
		return err
	}
	planner, doer, validator := machines[0], machines[1], machines[2]
	if err := os.MkdirAll(targetPath, 0755); err != nil {
		return err
	}
	if _, err := git(targetPath, "rev-parse", "--show-toplevel"); err != nil {
		if _, err := git(targetPath, "init", "-q"); err != nil {
			return err
		}
	}
	plan := filepath.Join(targetPath, ".factory", "plan.md")
	files := fmt.Sprintf("Seed: %s\nPlan: %s\n", seedPath, plan)
	prepare := "Phase: prepare\nResult: one line of JSON with the boolean field \"complete\".\n"
	for {
		_, err := os.Stat(plan)
		newPlan := os.IsNotExist(err)
		if err != nil && !newPlan {
			return err
		}
		planned, err := planner.call(targetPath, files+prepare)
		if err != nil {
			return err
		}
		if newPlan || *planned.Complete {
			if err := commit(targetPath, "Update target plan", ".factory/plan.md"); err != nil {
				return err
			}
			if *planned.Complete {
				fmt.Println("factory stopped")
				return nil
			}
			if !*all {
				return nil
			}
			continue
		}

		findings := []string{}
		var work result
		accepted := false
		for attempt := 1; attempt <= *maxAttempts; attempt++ {
			feedback, _ := json.Marshal(findings)
			work, err = doer.call(targetPath, files+"Phase: implement task\nValidator findings from the previous attempts: "+string(feedback)+"\nResult: one line of JSON describing the work in \"task\".\n")
			if err != nil {
				return err
			}
			// List current work, excluding the plan. The validator reads the listed
			// files and their diffs; earlier committed tasks are not handed to it.
			changes, err := git(targetPath, "status", "--short", "--untracked-files=all", "--", ".", ":(exclude).factory")
			if err != nil {
				return err
			}
			verdict, err := validator.call(targetPath, files+fmt.Sprintf(`The doer describes its work as: %s
Current work (paths relative to the target):
%s
Result: one line of JSON with a boolean "satisfied" and a string array "findings".
`, work.Task, changes))
			if err != nil {
				return err
			}
			if *verdict.Satisfied {
				accepted = true
				break
			}
			findings = append(findings, (*verdict.Findings)...)
		}
		if !accepted {
			return fmt.Errorf("pass hit its limit after %d attempts; work remains uncommitted", *maxAttempts)
		}
		message := work.Task
		if message == "" {
			message = "Implement validated task"
		}
		if err := commit(targetPath, message, "."); err != nil {
			return err
		}
		planned, err = planner.call(targetPath, files+"Phase: record committed task\nCommitted work: "+work.Task+"\nResult: one line of JSON with the boolean field \"complete\".\n")
		if err != nil {
			return err
		}
		if err := commit(targetPath, "Record completed task in plan", ".factory/plan.md"); err != nil {
			return err
		}
		if *planned.Complete {
			fmt.Println("factory stopped")
			return nil
		}
		if !*all {
			return nil
		}
	}
}

func commit(target, message, path string) error {
	if _, err := git(target, "add", "-A", "--", path); err != nil {
		return err
	}
	changes, err := git(target, "diff", "--cached", "--name-only", "--", path)
	if err != nil {
		return err
	}
	if strings.TrimSpace(changes) == "" {
		return nil
	}
	// Scope both staging and committing to preserve unrelated index entries.
	_, err = git(target, "commit", "--only", "-qm", message, "--", path)
	return err
}

func git(target string, args ...string) (string, error) {
	cmd := exec.Command("git", append([]string{"-C", target}, args...)...)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("git %s: %w\n%s", strings.Join(args, " "), err, output)
	}
	return string(output), nil
}
