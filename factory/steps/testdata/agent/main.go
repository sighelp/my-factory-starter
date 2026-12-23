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

func argument(name string) string {
	for i, arg := range os.Args[1 : len(os.Args)-1] {
		if arg == name && i+2 < len(os.Args) {
			return os.Args[i+2]
		}
	}
	return ""
}

func hasArgument(name string) bool {
	for _, arg := range os.Args[1 : len(os.Args)-1] {
		if arg == name {
			return true
		}
	}
	return false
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
	configDir, instructions := os.Getenv("FACTORY_MACHINE_DIR"), ""
	loginFile := "auth.json"
	switch filepath.Base(os.Args[0]) {
	case "pi":
		configDir = os.Getenv("PI_CODING_AGENT_DIR")
		if !hasArgument("--no-context-files") || argument("--append-system-prompt") != filepath.Join(configDir, "AGENTS.md") {
			panic("Pi must load only its own instructions")
		}
		instructions = read(argument("--append-system-prompt"))
	case "claude":
		configDir, loginFile = os.Getenv("CLAUDE_CONFIG_DIR"), ".credentials.json"
		if argument("--setting-sources") != "user" || !strings.Contains(read(filepath.Join(configDir, "CLAUDE.md")), "@AGENTS.md") {
			panic("Claude must load its own AGENTS.md via CLAUDE.md")
		}
		instructions = read(filepath.Join(configDir, "AGENTS.md"))
	case "codex":
		configDir = os.Getenv("CODEX_HOME")
		if len(os.Args) < 2 || os.Args[1] != "exec" || argument("--config") != "project_doc_max_bytes=0" {
			panic("Codex must disable project instruction discovery")
		}
		instructions = read(filepath.Join(configDir, "AGENTS.md"))
	}
	if configDir == "" {
		panic("machine configuration directory is missing")
	}
	login := ""
	if data, err := os.ReadFile(filepath.Join(configDir, loginFile)); err == nil && len(data) > 0 {
		login = "own"
	} else {
		var config struct {
			APIKeyEnv string `json:"api_key_env"`
		}
		must(json.Unmarshal([]byte(read(filepath.Join(configDir, "machine.json"))), &config))
		if os.Getenv(config.APIKeyEnv) != "" {
			login = "api-key"
		}
	}
	if login == "" {
		panic("test harness has no login or test provider key")
	}
	pathInPrompt := func(label string) string {
		for _, line := range strings.Split(prompt, "\n") {
			if strings.HasPrefix(line, label+": ") {
				return strings.TrimPrefix(line, label+": ")
			}
		}
		panic("missing " + label)
	}
	plan := pathInPrompt("Plan")
	runFolder := pathInPrompt("Run folder")
	if filepath.Dir(plan) != runFolder {
		panic("plan is outside the run folder")
	}
	notes, _ := os.ReadFile(filepath.Join(runFolder, "events.log"))
	write(filepath.Join(runFolder, "events.log"), string(notes)+role+"\n")
	head, _ := exec.Command("git", "rev-parse", "--verify", "HEAD").Output()
	log, err := os.OpenFile(filepath.Join(state, "calls.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	must(err)
	must(json.NewEncoder(log).Encode(map[string]any{"agent": filepath.Base(os.Args[0]), "machine": role, "cwd": cwd, "args": os.Args[1:], "prompt": prompt, "head": strings.TrimSpace(string(head)), "config_dir": configDir, "instructions": instructions, "login": login, "plan": plan}))
	must(log.Close())
	entries, err := os.ReadDir(filepath.Join(state, "prompts"))
	must(err)
	write(filepath.Join(state, "prompts", fmt.Sprintf("%03d.txt", len(entries)+1)), prompt)
	result := map[string]any{}
	const finding = "Add a focused test for the current task."
	switch role {
	case "planner":
		if _, err := os.Stat(plan); os.IsNotExist(err) {
			text := "- [ ] alpha\n- [ ] beta\n"
			if strings.Contains(read(pathInPrompt("Seed")), "Snake") {
				text = "- [ ] snake-alpha\n- [ ] snake-beta\n"
			}
			if opts.Prose {
				text = "Remaining: alpha, beta\n"
			}
			write(plan, text)
			result["complete"] = false
		} else {
			text := read(plan)
			task := nextTask(text, opts.Prose)
			if strings.Contains(prompt, "\nPhase: record committed task\n") && task != "" {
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
		counts := map[string]int{}
		countPath := filepath.Join(state, "validation-counts.json")
		if data, err := os.ReadFile(countPath); err == nil {
			must(json.Unmarshal(data, &counts))
		}
		key := plan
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
