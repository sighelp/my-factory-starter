// This deterministic agent belongs to the acceptance tests, never to the factory.
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

type options struct {
	Sentinel bool   `json:"sentinel"`
	Prose    bool   `json:"prose"`
	NoResult bool   `json:"no_result"`
	Chatter  string `json:"chatter"`
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func main() {
	state := os.Getenv("FACTORY_TEST_STATE")
	var opts options
	if data, err := os.ReadFile(filepath.Join(state, "settings.json")); err == nil {
		must(json.Unmarshal(data, &opts))
	}
	must(os.MkdirAll(filepath.Join(state, "prompts"), 0755))
	prompt := os.Args[len(os.Args)-1]
	cwd, err := os.Getwd()
	must(err)
	log, err := os.OpenFile(filepath.Join(state, "calls.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	must(err)
	must(json.NewEncoder(log).Encode(map[string]any{"agent": filepath.Base(os.Args[0]), "cwd": cwd, "args": os.Args[1:], "prompt": prompt}))
	must(log.Close())
	entries, err := os.ReadDir(filepath.Join(state, "prompts"))
	must(err)
	must(os.WriteFile(filepath.Join(state, "prompts", fmt.Sprintf("%03d.txt", len(entries)+1)), []byte(prompt), 0644))
	plan := filepath.Join(cwd, ".factory", "plan.md")
	complete, task := false, ""
	if _, err := os.Stat(plan); os.IsNotExist(err) {
		must(os.MkdirAll(filepath.Dir(plan), 0755))
		text := "- [ ] alpha\n- [ ] beta\n"
		if opts.Prose {
			text = "Remaining: alpha, beta\nFinished: \n"
		}
		must(os.WriteFile(plan, []byte(text), 0644))
	} else {
		data, err := os.ReadFile(plan)
		must(err)
		text := string(data)
		if opts.Prose {
			remaining := strings.TrimSpace(strings.Split(strings.TrimPrefix(text, "Remaining:"), "\n")[0])
			if remaining != "" {
				task = strings.Split(remaining, ", ")[0]
				next := strings.TrimPrefix(remaining, task)
				next = strings.TrimPrefix(next, ", ")
				text = strings.Replace(text, "Remaining: "+remaining, "Remaining: "+next, 1)
				text += "Finished task: " + task + "\n"
			}
		} else {
			for _, line := range strings.Split(text, "\n") {
				if strings.HasPrefix(line, "- [ ] ") {
					task = strings.TrimPrefix(line, "- [ ] ")
					text = strings.Replace(text, line, "- [x] "+task, 1)
					break
				}
			}
		}
		progress := map[string]bool{}
		progressFile := filepath.Join(state, "progress.json")
		if data, err := os.ReadFile(progressFile); err == nil {
			must(json.Unmarshal(data, &progress))
		}
		if task != "" {
			name := task + ".txt"
			if opts.Sentinel {
				name = "SENTINEL"
			}
			must(os.WriteFile(filepath.Join(cwd, name), []byte("Implemented "+task+"\n"), 0644))
			progress[cwd] = true
			data, err := json.Marshal(progress)
			must(err)
			must(os.WriteFile(progressFile, data, 0644))
		} else {
			complete = true
			if progress[cwd] && !strings.Contains(text, "All tasks completed.") {
				text += "\nAll tasks completed.\n"
			}
		}
		must(os.WriteFile(plan, []byte(text), 0644))
	}
	if opts.NoResult {
		fmt.Println("I did some work, but this is prose without a result.")
		return
	}
	// Earlier JSON and later prose make the factory select the last JSON line.
	fmt.Println(`{"complete": true, "diagnostic": "not the final result"}`)
	if opts.Chatter != "" {
		fmt.Println(opts.Chatter)
	}
	result := map[string]any{"complete": complete}
	if task != "" {
		result["task"] = task
	}
	must(json.NewEncoder(os.Stdout).Encode(result))
	fmt.Println("Turn ended.")
}
