package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type result map[string]any

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() (runErr error) {
	seed := flag.String("seed", "", "seed file (required for a new run)")
	target := flag.String("target", "", "target folder (required)")
	maxAttempts := flag.Int("max-attempts", 3, "maximum attempts per task")
	lineDir := flag.String("line", "", "assembly line name in the target")
	runName := flag.String("run", "", "run name (required for a build)")
	check := flag.Bool("check-line", false, "validate the assembly line without calling machines")
	flag.Parse()
	if *check {
		if *target == "" || *lineDir == "" {
			return fmt.Errorf("--check-line needs --target and --line")
		}
		if _, err := readLine(filepath.Join(*target, ".assembly-lines", *lineDir)); err != nil {
			return err
		}
		fmt.Println("assembly line accepted")
		return nil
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
	job, err := findRun(targetPath, *runName, *lineDir, *seed)
	if err != nil {
		return err
	}
	seedPath := job.Seed
	if info, err := os.Stat(seedPath); err != nil || info.IsDir() {
		return fmt.Errorf("no seed: %s is not a file", seedPath)
	}
	line, err := readLine(filepath.Join(targetPath, ".assembly-lines", job.Line))
	if err != nil {
		return err
	}
	machines, err := loadMachines(filepath.Join(line.dir, "machines"), line.nodes)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(targetPath, 0755); err != nil {
		return err
	}
	if _, err := git(targetPath, "rev-parse", "--show-toplevel"); err != nil {
		if _, err := git(targetPath, "init", "-q"); err != nil {
			return err
		}
	}
	if err := job.save(); err != nil {
		return err
	}
	runPath, err := filepath.Rel(targetPath, job.dir)
	if err != nil {
		return err
	}
	// Record run notes and the unfinished plan even when an invocation fails.
	// Product work is accepted and committed separately.
	defer func() { runErr = errors.Join(runErr, commit(targetPath, "Update run record", runPath)) }()
	plan := filepath.Join(job.dir, "plan.md")
	files := fmt.Sprintf("Seed: %s\nPlan: %s\nRun folder: %s\n", seedPath, plan, job.dir)
	findings := []string{}
	work := ""
	pending := false
	attempts := 0
	node, err := line.next("start", nil)
	if err != nil {
		return err
	}
	var reports map[string]result
	for node != "finish" {
		prompt := files
		joined := reports != nil
		if joined {
			data, _ := json.Marshal(reports)
			prompt = "Branch results: " + string(data) + "\n"
			reports = nil
		}
		switch node {
		case "planner":
			if pending {
				message := work
				if message == "" {
					message = "Implement task"
				}
				if err := commit(targetPath, message, ".", ":(exclude).assembly-lines"); err != nil {
					return err
				}
				if !joined {
					prompt += "Phase: record committed task\nCommitted work: " + work + "\n"
				}
			} else if !joined {
				prompt += "Phase: prepare\n"
			}
		case "doer":
			if attempts >= *maxAttempts {
				return fmt.Errorf("task hit its limit after %d attempts; work remains uncommitted", *maxAttempts)
			}
			attempts++
			feedback, _ := json.Marshal(findings)
			if !joined {
				prompt += "Phase: implement task\nValidator findings from the previous attempts: " + string(feedback) + "\n"
			}
		default:
			if joined {
				break
			}
			changes, err := git(targetPath, "status", "--short", "--untracked-files=all", "--", ".", ":(exclude).assembly-lines")
			if err != nil {
				return err
			}
			prompt += fmt.Sprintf("The doer describes its work as: %s\nCurrent work (paths relative to the target):\n%s\n", work, changes)
		}
		// The outgoing edges determine the boolean fields, including renamed ones.
		prompt += "Result: one line of JSON.\n"
		for _, field := range line.fields(node) {
			prompt += fmt.Sprintf("Include the boolean field %q.\n", field)
		}
		if node == "doer" {
			prompt += "Describe the work in the string field \"task\".\n"
		}
		if line.decides(node) {
			prompt += "Include a string array \"findings\" explaining any rejection; otherwise use [].\n"
		}
		answer, err := machines[node].call(context.Background(), targetPath, prompt)
		if err != nil {
			return err
		}
		next, err := line.next(node, answer)
		if err != nil {
			return err
		}
		switch node {
		case "planner":
			if err := commit(targetPath, "Update run record", runPath); err != nil {
				return err
			}
			pending, attempts, findings = false, 0, []string{}
		case "doer":
			work, _ = answer["task"].(string)
			pending = true
		}
		if line.decides(node) {
			data, ok := answer["findings"].([]any)
			if !ok {
				return fmt.Errorf("could not read the %s's result: findings must be a string array", node)
			}
			for _, value := range data {
				finding, ok := value.(string)
				if !ok {
					return fmt.Errorf("could not read the %s's result: findings must be strings", node)
				}
				findings = append(findings, finding)
			}
		}
		if branches, join, fan := line.fanOut(node); fan {
			changes, err := git(targetPath, "status", "--short", "--untracked-files=all", "--", ".", ":(exclude).assembly-lines")
			if err != nil {
				return err
			}
			branchPrompt := files + fmt.Sprintf("The doer describes its work as: %s\nCurrent work (paths relative to the target):\n%s\nResult: one line of JSON.\n", work, changes)
			reports, err = runBranches(targetPath, branches, machines, branchPrompt)
			if err != nil {
				return err
			}
			next = join
		}
		node = next
	}
	fmt.Println("factory stopped")
	return nil
}

func commit(target, message string, paths ...string) error {
	if _, err := git(target, append([]string{"add", "-A", "--"}, paths...)...); err != nil {
		return err
	}
	changes, err := git(target, append([]string{"diff", "--cached", "--name-only", "--"}, paths...)...)
	if err != nil {
		return err
	}
	if strings.TrimSpace(changes) == "" {
		return nil
	}
	// Scope both staging and committing to preserve unrelated index entries.
	_, err = git(target, append([]string{"commit", "--only", "-qm", message, "--"}, paths...)...)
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
