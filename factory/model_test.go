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

// Exercise the whole loop using doubles of the native harness CLIs. These do
// not call a model: they check the configuration directory and instruction
// loading switches, and log which instructions and login they received.
func TestMachineConfiguration(t *testing.T) {
	tools := t.TempDir()
	factory, agent := filepath.Join(tools, "factory"), filepath.Join(tools, "agent")
	for _, build := range []struct{ output, source string }{{factory, "."}, {agent, "./steps/testdata/agent"}} {
		if output, err := exec.Command("go", "build", "-o", build.output, build.source).CombinedOutput(); err != nil {
			t.Fatalf("build: %v\n%s", err, output)
		}
	}
	roles := []string{"planner", "doer", "validator"}
	for _, tc := range []struct {
		name      string
		harnesses []string
		models    []string
	}{
		{"default Pi with no model overrides", []string{"", "", ""}, []string{"", "", ""}},
		{"different harness and model per machine", []string{"pi", "claude", "codex"}, []string{"test/planner", "test-doer", "test-validator"}},
		{"relative custom harness paths", []string{"../../../../../bin/custom-agent", "../../../../../bin/custom-agent", "../../../../../bin/custom-agent"}, []string{"test/plan", "test/do", "test/check"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			root := t.TempDir()
			write := func(path, text string) {
				t.Helper()
				if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(path, []byte(text), 0600); err != nil {
					t.Fatal(err)
				}
			}
			bin := filepath.Join(root, "bin")
			if err := os.MkdirAll(bin, 0755); err != nil {
				t.Fatal(err)
			}
			for _, name := range []string{"pi", "claude", "codex", "custom-agent"} {
				if err := os.Symlink(agent, filepath.Join(bin, name)); err != nil {
					t.Fatal(err)
				}
			}
			graph, err := os.ReadFile(filepath.Join("..", "tetris", "tetris-005", ".assembly-lines", "careful", "assembly-line.dot"))
			if err != nil {
				t.Fatal(err)
			}
			write(filepath.Join(root, "output", ".assembly-lines", "careful", "assembly-line.dot"), string(graph))
			write(filepath.Join(root, "seed.md"), "A test project.\n")
			write(filepath.Join(root, "AGENTS.md"), "FOREIGN INSTRUCTIONS\n")
			write(filepath.Join(root, "CLAUDE.md"), "FOREIGN INSTRUCTIONS\n")
			write(filepath.Join(root, "output", "AGENTS.md"), "FOREIGN INSTRUCTIONS\n")
			for i, role := range roles {
				dir := filepath.Join(root, "output", ".assembly-lines", "careful", "machines", role)
				config, _ := json.Marshal(map[string]string{"harness": tc.harnesses[i], "model": tc.models[i]})
				write(filepath.Join(dir, "machine.json"), string(config))
				write(filepath.Join(dir, "AGENTS.md"), "Instructions belong exclusively to "+role+".\n")
				write(filepath.Join(dir, "CLAUDE.md"), "@AGENTS.md\n")
				write(filepath.Join(dir, "config.toml"), "project_doc_max_bytes = 0\n")
				login := "auth.json"
				if tc.harnesses[i] == "claude" {
					login = ".credentials.json"
				}
				write(filepath.Join(dir, login), `{"test":"login"}`)
			}
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			cmd := exec.CommandContext(ctx, factory, "--seed", "seed.md", "--target", "output", "--run", "example", "--line", "careful")
			cmd.Dir = root
			cmd.Env = append(os.Environ(),
				"PATH="+bin+string(os.PathListSeparator)+os.Getenv("PATH"),
				"FACTORY_TEST_STATE="+filepath.Join(root, "state"),
				"PI_CODING_AGENT_DIR="+filepath.Join(root, "foreign-pi"),
				"CLAUDE_CONFIG_DIR="+filepath.Join(root, "foreign-claude"),
				"CODEX_HOME="+filepath.Join(root, "foreign-codex"),
				"GIT_CEILING_DIRECTORIES="+root,
				"GIT_CONFIG_GLOBAL="+os.DevNull, "GIT_CONFIG_NOSYSTEM=1",
				"GIT_AUTHOR_NAME=Factory Test", "GIT_AUTHOR_EMAIL=factory@example.test",
				"GIT_COMMITTER_NAME=Factory Test", "GIT_COMMITTER_EMAIL=factory@example.test")
			if output, err := cmd.CombinedOutput(); err != nil {
				t.Fatalf("factory failed: %v\n%s", err, output)
			} else if !strings.Contains(string(output), "factory stopped") {
				t.Fatalf("did not complete: %s", output)
			}
			data, err := os.ReadFile(filepath.Join(root, "state", "calls.jsonl"))
			if err != nil {
				t.Fatal(err)
			}
			calls := strings.Split(strings.TrimSpace(string(data)), "\n")
			if len(calls) != 7 {
				t.Fatalf("got %d calls, want initial planning plus two tasks", len(calls))
			}
			for _, line := range calls {
				var call struct {
					Machine      string   `json:"machine"`
					Args         []string `json:"args"`
					ConfigDir    string   `json:"config_dir"`
					Instructions string   `json:"instructions"`
					Prompt       string   `json:"prompt"`
					Login        string   `json:"login"`
				}
				if err := json.Unmarshal([]byte(line), &call); err != nil {
					t.Fatal(err)
				}
				index := -1
				for i, role := range roles {
					if role == call.Machine {
						index = i
					}
				}
				if index < 0 {
					t.Fatalf("unknown machine %q", call.Machine)
				}
				if call.ConfigDir != filepath.Join(root, "output", ".assembly-lines", "careful", "machines", call.Machine) || call.Login != "own" {
					t.Fatalf("wrong configuration or login for %s", call.Machine)
				}
				gotModel := ""
				for i, arg := range call.Args[:len(call.Args)-1] {
					if arg == "--model" {
						gotModel = call.Args[i+1]
					}
				}
				if gotModel != tc.models[index] {
					t.Fatalf("%s model = %q, want %q", call.Machine, gotModel, tc.models[index])
				}
				effective := call.Instructions + call.Prompt
				for _, role := range roles {
					if strings.Contains(effective, "Instructions belong exclusively to "+role+".") != (role == call.Machine) {
						t.Fatalf("wrong instructions reached %s", call.Machine)
					}
				}
				if strings.Contains(effective, "FOREIGN INSTRUCTIONS") {
					t.Fatal("foreign instructions reached machine")
				}
			}
		})
	}
}
