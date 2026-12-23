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

type result map[string]any

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	seed := flag.String("seed", "", "seed file (required)")
	target := flag.String("target", "", "target folder (required)")
	maxAttempts := flag.Int("max-attempts", 3, "maximum attempts per task")
	lineDir := flag.String("line", "assembly-lines/careful", "assembly line directory")
	check := flag.Bool("check-line", false, "validate the assembly line without calling machines")
	flag.Parse()
	line, err := readLine(*lineDir)
	if err != nil {
		return err
	}
	if *check {
		fmt.Println("assembly line accepted")
		return nil
	}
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
	plan := filepath.Join(targetPath, ".factory", "plan.md")
	files := fmt.Sprintf("Seed: %s\nPlan: %s\n", seedPath, plan)
	findings := []string{}
	work := ""
	pending := false
	attempts := 0
	node, err := line.next("start", nil)
	if err != nil {
		return err
	}
	for node != "finish" {
		prompt := files
		switch node {
		case "planner":
			if pending {
				message := work
				if message == "" {
					message = "Implement task"
				}
				if err := commit(targetPath, message, "."); err != nil {
					return err
				}
				prompt += "Phase: record committed task\nCommitted work: " + work + "\n"
			} else {
				prompt += "Phase: prepare\n"
			}
		case "doer":
			if attempts >= *maxAttempts {
				return fmt.Errorf("task hit its limit after %d attempts; work remains uncommitted", *maxAttempts)
			}
			attempts++
			feedback, _ := json.Marshal(findings)
			prompt += "Phase: implement task\nValidator findings from the previous attempts: " + string(feedback) + "\n"
		case "validator":
			changes, err := git(targetPath, "status", "--short", "--untracked-files=all", "--", ".", ":(exclude).factory")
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
		if node == "validator" {
			prompt += "Include a string array \"findings\" explaining any rejection; otherwise use [].\n"
		}
		answer, err := machines[node].call(targetPath, prompt)
		if err != nil {
			return err
		}
		next, err := line.next(node, answer)
		if err != nil {
			return err
		}
		switch node {
		case "planner":
			if err := commit(targetPath, "Update target plan", ".factory/plan.md"); err != nil {
				return err
			}
			pending, attempts, findings = false, 0, []string{}
		case "doer":
			work, _ = answer["task"].(string)
			pending = true
		case "validator":
			data, ok := answer["findings"].([]any)
			if !ok {
				return fmt.Errorf("could not read the validator's result: findings must be a string array")
			}
			for _, value := range data {
				finding, ok := value.(string)
				if !ok {
					return fmt.Errorf("could not read the validator's result: findings must be strings")
				}
				findings = append(findings, finding)
			}
		}
		node = next
	}
	fmt.Println("factory stopped")
	return nil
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
