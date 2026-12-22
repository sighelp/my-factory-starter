// Deterministic machine doubles live with the tests, outside the factory code.
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type options struct {
	Sentinel          bool   `json:"sentinel"`
	Prose             bool   `json:"prose"`
	RejectFirst       bool   `json:"reject_first"`
	RejectAlways      bool   `json:"reject_always"`
	ValidatorNoResult bool   `json:"validator_no_result"`
	ValidatorChatter  string `json:"validator_chatter"`
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}
func read(path string) string { data, err := os.ReadFile(path); must(err); return string(data) }
func write(path, text string) {
	must(os.MkdirAll(filepath.Dir(path), 0755))
	must(os.WriteFile(path, []byte(text), 0644))
}

func nextTask(text string, prose bool) string {
	if prose {
		remaining := strings.TrimSpace(strings.Split(strings.TrimPrefix(text, "Remaining:"), "\n")[0])
		if remaining != "" {
			return strings.Split(remaining, ", ")[0]
		}
		return ""
	}
	for _, line := range strings.Split(text, "\n") {
		if strings.HasPrefix(line, "- [ ] ") {
			return strings.TrimPrefix(line, "- [ ] ")
		}
	}
	return ""
}

func main() {
	state := os.Getenv("FACTORY_TEST_STATE")
	var opts options
	if data, err := os.ReadFile(filepath.Join(state, "settings.json")); err == nil {
		must(json.Unmarshal(data, &opts))
	}
	must(os.MkdirAll(filepath.Join(state, "prompts"), 0755))
	prompt := os.Args[len(os.Args)-1]
	role := "legacy-agent"
	for _, name := range []string{"planner", "doer", "validator"} {
		if strings.HasPrefix(prompt, "Machine: "+name+"\n") {
			role = name
		}
	}
	cwd, err := os.Getwd()
	must(err)
	head, _ := exec.Command("git", "rev-parse", "--verify", "HEAD").Output()
	log, err := os.OpenFile(filepath.Join(state, "calls.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	must(err)
	must(json.NewEncoder(log).Encode(map[string]any{"agent": filepath.Base(os.Args[0]), "machine": role, "cwd": cwd, "args": os.Args[1:], "prompt": prompt, "head": strings.TrimSpace(string(head))}))
	must(log.Close())
	entries, err := os.ReadDir(filepath.Join(state, "prompts"))
	must(err)
	write(filepath.Join(state, "prompts", fmt.Sprintf("%03d.txt", len(entries)+1)), prompt)
	plan := filepath.Join(cwd, ".factory", "plan.md")
	result := map[string]any{}
	const finding = "Add a focused test for the current task."
	switch role {
	case "planner":
		if _, err := os.Stat(plan); os.IsNotExist(err) {
			text := "- [ ] alpha\n- [ ] beta\n"
			if opts.Prose {
				text = "Remaining: alpha, beta\n"
			}
			write(plan, text)
			result["complete"] = false
		} else {
			text := read(plan)
			task := nextTask(text, opts.Prose)
			if strings.Contains(prompt, "Phase: record committed task") && task != "" {
				product := task + ".txt"
				if opts.Sentinel {
					product = "SENTINEL"
				}
				// A planner can only check off work already present in a commit.
				output, err := exec.Command("git", "show", "HEAD:./"+product).CombinedOutput()
				if err != nil || !strings.Contains(string(output), task) {
					panic("planner was asked to mark uncommitted work done")
				}
				if opts.Prose {
					remaining := strings.TrimSpace(strings.Split(strings.TrimPrefix(text, "Remaining:"), "\n")[0])
					next := strings.TrimPrefix(strings.TrimPrefix(remaining, task), ", ")
					text = strings.Replace(text, "Remaining: "+remaining, "Remaining: "+next, 1) + "Finished task: " + task + "\n"
				} else {
					text = strings.Replace(text, "- [ ] "+task, "- [x] "+task, 1)
				}
				write(plan, text)
			}
			result["complete"] = nextTask(text, opts.Prose) == ""
		}
	case "doer":
		text := read(plan)
		task := nextTask(text, opts.Prose)
		if task == "" {
			panic("doer called without remaining work")
		}
		name := task + ".txt"
		if opts.Sentinel {
			name = "SENTINEL"
		}
		write(filepath.Join(cwd, name), "Implemented "+task+"\n")
		if strings.Contains(prompt, finding) && !strings.Contains(text, finding) {
			if opts.Prose {
				text += "Subtask of " + task + ": " + finding + " (addressed)\n"
			} else {
				text = strings.Replace(text, "- [ ] "+task, "- [ ] "+task+"\n  - [x] "+finding, 1)
			}
			write(plan, text)
		}
		result["task"] = task
	case "validator":
		if opts.ValidatorNoResult {
			fmt.Println("I inspected the work but this is prose without JSON.")
			return
		}
		text := read(plan)
		task := nextTask(text, opts.Prose)
		counts := map[string]int{}
		countPath := filepath.Join(state, "validation-counts.json")
		if data, err := os.ReadFile(countPath); err == nil {
			must(json.Unmarshal(data, &counts))
		}
		key := cwd + ":" + task
		counts[key]++
		data, err := json.Marshal(counts)
		must(err)
		write(countPath, string(data))
		satisfied := !opts.RejectAlways && !(opts.RejectFirst && counts[key] == 1)
		findings := []string{}
		if !satisfied {
			findings = append(findings, finding)
		}
		result["satisfied"], result["findings"] = satisfied, findings
		if opts.ValidatorChatter != "" {
			fmt.Println(opts.ValidatorChatter)
		}
	default:
		// Make old single-agent calls observable while upgrading the factory.
		result["complete"] = false
	}
	// The factory must select the last JSON line, ignoring chatter on both sides.
	fmt.Println(`{"diagnostic":"earlier JSON is not the result"}`)
	must(json.NewEncoder(os.Stdout).Encode(result))
	fmt.Println("Turn ended.")
}
