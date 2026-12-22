package main_test

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestModelSelection(t *testing.T) {
	tools := t.TempDir()
	factory := filepath.Join(tools, "factory")
	agent := filepath.Join(tools, "agent")
	for _, build := range []struct{ output, source string }{{factory, "."}, {agent, "./steps/testdata/agent"}} {
		if output, err := exec.Command("go", "build", "-o", build.output, build.source).CombinedOutput(); err != nil {
			t.Fatalf("build: %v\n%s", err, output)
		}
	}
	for _, tc := range []struct{ name, model, agentName string }{
		{"Pi receives the model on every pass", "test-provider/model-a", "pi"},
		{"custom agent receives the model on every pass", "test-provider/model-b", "custom-agent"},
		{"omitted model preserves the agent default", "", "pi"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			root := t.TempDir()
			bin := filepath.Join(root, "bin")
			if err := os.MkdirAll(bin, 0755); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(agent, filepath.Join(bin, tc.agentName)); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(root, "seed.md"), []byte("A test project.\n"), 0644); err != nil {
				t.Fatal(err)
			}
			args := []string{"--seed", "seed.md", "--target", "output", "--all"}
			if tc.model != "" {
				args = append(args, "--model", tc.model)
			}
			if tc.agentName != "pi" {
				args = append(args, "--agent", "bin/"+tc.agentName)
			}
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			cmd := exec.CommandContext(ctx, factory, args...)
			cmd.Dir = root
			cmd.Env = append(os.Environ(),
				"PATH="+bin+string(os.PathListSeparator)+os.Getenv("PATH"),
				"FACTORY_TEST_STATE="+filepath.Join(root, "state"),
				"GIT_CEILING_DIRECTORIES="+root,
				"GIT_CONFIG_GLOBAL="+os.DevNull, "GIT_CONFIG_NOSYSTEM=1",
				"GIT_AUTHOR_NAME=Factory Test", "GIT_AUTHOR_EMAIL=factory@example.test",
				"GIT_COMMITTER_NAME=Factory Test", "GIT_COMMITTER_EMAIL=factory@example.test")
			if output, err := cmd.CombinedOutput(); err != nil {
				t.Fatalf("factory failed: %v\n%s", err, output)
			} else if !strings.Contains(string(output), "factory stopped") {
				t.Fatalf("factory did not report completion: %s", output)
			}
			data, err := os.ReadFile(filepath.Join(root, "state", "calls.jsonl"))
			if err != nil {
				t.Fatal(err)
			}
			calls := strings.Split(strings.TrimSpace(string(data)), "\n")
			if len(calls) != 9 {
				t.Fatalf("got %d calls, want initial planning plus two planner/doer/validator/planner passes", len(calls))
			}
			for i, line := range calls {
				var call struct {
					Args []string `json:"args"`
				}
				if err := json.Unmarshal([]byte(line), &call); err != nil {
					t.Fatal(err)
				}
				got := ""
				for j, arg := range call.Args[:len(call.Args)-1] {
					if arg == "--model" {
						got = call.Args[j+1]
					}
				}
				if got != tc.model {
					t.Fatalf("call %d model = %q, want %q", i+1, got, tc.model)
				}
			}
		})
	}
}
