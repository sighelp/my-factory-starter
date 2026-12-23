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

type machine struct{ name, agent, model string }

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	seed := flag.String("seed", "", "seed file (required)")
	target := flag.String("target", "", "target folder (required)")
	agent := flag.String("agent", "pi", "default harness for all three machines")
	plannerAgent := flag.String("planner-agent", "", "planner harness (defaults to --agent)")
	doerAgent := flag.String("doer-agent", "", "doer harness (defaults to --agent)")
	validatorAgent := flag.String("validator-agent", "", "validator harness (defaults to --agent)")
	model := flag.String("model", "", "model passed to every machine (defaults to the harness setting)")
	lens := flag.String("lens", "usability", "validator's review lens")
	maxAttempts := flag.Int("max-attempts", 3, "maximum doer/validator attempts per pass")
	all := flag.Bool("all", false, "repeat passes until the planner reports completion")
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
	machines := []machine{{"planner", *plannerAgent, *model}, {"doer", *doerAgent, *model}, {"validator", *validatorAgent, *model}}
	for i := range machines {
		if machines[i].agent == "" {
			machines[i].agent = *agent
		}
		if strings.ContainsRune(machines[i].agent, filepath.Separator) {
			machines[i].agent, err = filepath.Abs(machines[i].agent)
			if err != nil {
				return err
			}
		}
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
	prepare := `Phase: prepare
Read the seed and plan. If the plan does not exist, write a short task plan from
the seed without writing any product code. If it exists, leave it unchanged.
Report whether all tasks are already done. Do not mark unfinished work done.
Answer with a result on one line of JSON, with the boolean field "complete".
`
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
			work, err = doer.call(targetPath, files+`Read the seed and plan, then implement the first unfinished task.
Keep the task unfinished: only the planner may mark it done after its work is
validated and committed. On a retry, continue the SAME task. Record each supplied
finding as a nested subtask under that task, address it, and mark the subtask done
when fixed. Do not create new top-level tasks from findings.
Keep generated work inside the target and leave Git staging and commits to the
factory. Finish with a one-line JSON result describing your work in "task".
Validator findings from the previous attempts: `+string(feedback)+"\n")
			if err != nil {
				return err
			}
			// List current work, excluding the plan. The validator reads the listed
			// files and their diffs; earlier committed tasks are not handed to it.
			changes, err := git(targetPath, "status", "--short", "--untracked-files=all", "--", ".", ":(exclude).factory")
			if err != nil {
				return err
			}
			verdict, err := validator.call(targetPath, files+fmt.Sprintf(`Lens: %s
Review only the current task's new or changed work through this lens.
Read the plan to identify the current task and the tasks intentionally left for
later. Judge this task's requirements and regressions in existing behavior;
do not require unfinished later tasks to be implemented in this pass.
Use the seed and the project's declared supported environments as the acceptance
criteria. The lens guides your review; it does not add new requirements. Do not
require exact wording, extra platforms, terminal sizes, or locale configurations
unless the seed or project explicitly requires them. Clearly equivalent labels
are acceptable. Report only concrete defects that block this task's acceptance;
leave optional improvements out of rejection findings.
The doer describes its work as: %s
Current work (paths relative to the target):
%s
Read these files and their Git diffs to check the work against the seed. Do not
recheck earlier committed tasks. Report findings only: change neither the plan
nor product files. Finish with a result on one line of JSON containing a boolean
"satisfied" and a string array "findings". Use an empty array if there are no
findings, for example {"satisfied": true, "findings": []}.
`, *lens, work.Task, changes))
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
		planned, err = planner.call(targetPath, files+`Phase: record committed task
The current task's work passed validation and was committed successfully.
Read the plan and Git history. Mark that task and its addressed subtasks done.
Change only the plan. Leave any remaining tasks unfinished.
Finish with a result on one line of JSON with the boolean field "complete",
true only if no tasks remain. The doer's description was: `+work.Task+"\n")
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

func (m machine) call(target, prompt string) (result, error) {
	args := []string{}
	if filepath.Base(m.agent) == "pi" {
		args = append(args, "--print", "--no-session", "--no-context-files", "--no-skills")
	}
	if m.model != "" {
		args = append(args, "--model", m.model)
	}
	cmd := exec.Command(m.agent, append(args, "Machine: "+m.name+"\n"+prompt)...)
	cmd.Dir, cmd.Stderr = target, os.Stderr
	output, err := cmd.Output()
	if err != nil {
		return result{}, fmt.Errorf("could not run the %s: %w", m.name, err)
	}
	lines := strings.Split(string(output), "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		raw := strings.TrimSpace(lines[i])
		if !json.Valid([]byte(raw)) {
			continue
		}
		var r result
		if err := json.Unmarshal([]byte(raw), &r); err != nil {
			break
		}
		if m.name == "planner" && r.Complete == nil {
			break
		}
		if m.name == "validator" && (r.Satisfied == nil || r.Findings == nil) {
			break
		}
		fmt.Printf("%s: %s\n", m.name, raw)
		return r, nil
	}
	return result{}, fmt.Errorf("could not read the %s's result: expected the requested JSON fields", m.name)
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
