package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

type machine struct {
	Harness      string `json:"harness"`
	Model        string `json:"model"`
	Provider     string `json:"provider"`
	APIKeyEnv    string `json:"api_key_env"`
	name, dir    string
	instructions string
}

func loadMachines(root string, names []string) (map[string]machine, error) {
	root, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	machines := map[string]machine{}
	for _, name := range names {
		if name == "start" || name == "finish" {
			continue
		}
		m := machine{name: name, dir: filepath.Join(root, name), Harness: "pi"}
		data, err := os.ReadFile(filepath.Join(m.dir, "machine.json"))
		if err == nil {
			if err := json.Unmarshal(data, &m); err != nil {
				return nil, fmt.Errorf("%s configuration: %w", name, err)
			}
		} else if !os.IsNotExist(err) {
			return nil, err
		}
		if m.Harness == "" {
			m.Harness = "pi"
		}
		if strings.ContainsRune(m.Harness, filepath.Separator) && !filepath.IsAbs(m.Harness) {
			m.Harness = filepath.Join(m.dir, m.Harness)
		}
		data, err = os.ReadFile(filepath.Join(m.dir, "AGENTS.md"))
		if err != nil {
			return nil, fmt.Errorf("%s instructions: %w", name, err)
		}
		m.instructions = string(data)
		if _, err := exec.LookPath(m.Harness); err != nil {
			return nil, fmt.Errorf("could not run the %s: %w", name, err)
		}
		if !m.canSignIn() {
			return nil, fmt.Errorf("%s cannot sign in: copy its login into %s or set its provider API key (api_key_env in machine.json)", name, m.dir)
		}
		machines[name] = m
	}
	return machines, nil
}

func (m machine) canSignIn() bool {
	login := "auth.json"
	if filepath.Base(m.Harness) == "claude" {
		login = ".credentials.json"
	}
	if info, err := os.Stat(filepath.Join(m.dir, login)); err == nil && !info.IsDir() && info.Size() > 0 {
		return true // The harness checks validity and refreshes its own copied login.
	}
	if m.APIKeyEnv != "" {
		return os.Getenv(m.APIKeyEnv) != ""
	}
	if filepath.Base(m.Harness) == "claude" {
		return os.Getenv("ANTHROPIC_API_KEY") != ""
	}
	if filepath.Base(m.Harness) == "codex" {
		return os.Getenv("CODEX_API_KEY") != ""
	}
	provider := m.Provider
	if provider == "" {
		if prefix, _, found := strings.Cut(m.Model, "/"); found {
			provider = prefix
		}
	}
	keys := map[string]string{"anthropic": "ANTHROPIC_API_KEY", "openai": "OPENAI_API_KEY", "google": "GEMINI_API_KEY", "openrouter": "OPENROUTER_API_KEY"}
	if provider != "" {
		return os.Getenv(keys[provider]) != ""
	}
	// With no provider selected, Pi can select a model from its available keys.
	for _, key := range keys {
		if os.Getenv(key) != "" {
			return true
		}
	}
	return false
}

func (m machine) call(ctx context.Context, target, prompt string) (result, error) {
	var args []string
	env := os.Environ()
	// A parent agent may itself be running with a custom configuration directory.
	// Only the selected machine's directory should reach the child harness.
	for _, key := range []string{"PI_CODING_AGENT_DIR", "PI_CODING_AGENT_SESSION_DIR", "CLAUDE_CONFIG_DIR", "CODEX_HOME", "FACTORY_MACHINE_DIR"} {
		var filtered []string
		for _, entry := range env {
			if !strings.HasPrefix(entry, key+"=") {
				filtered = append(filtered, entry)
			}
		}
		env = filtered
	}
	switch filepath.Base(m.Harness) {
	case "pi":
		env = append(env, "PI_CODING_AGENT_DIR="+m.dir)
		args = []string{"--print", "--no-session", "--no-context-files", "--no-skills", "--append-system-prompt", filepath.Join(m.dir, "AGENTS.md")}
	case "claude":
		env = append(env, "CLAUDE_CONFIG_DIR="+m.dir)
		args = []string{"--print", "--no-session-persistence", "--setting-sources", "user"}
	case "codex":
		env = append(env, "CODEX_HOME="+m.dir)
		args = []string{"exec", "--ephemeral", "--sandbox", "workspace-write", "--config", "project_doc_max_bytes=0"}
	default:
		env = append(env, "FACTORY_MACHINE_DIR="+m.dir)
		prompt = m.instructions + "\n" + prompt
	}
	if m.Model != "" {
		args = append(args, "--model", m.Model)
	}
	if m.Provider != "" && m.Model != "" && filepath.Base(m.Harness) == "pi" {
		args = append(args, "--provider", m.Provider)
	}
	cmd := exec.CommandContext(ctx, m.Harness, append(args, "Machine: "+m.name+"\n"+prompt)...)
	// Cancel the whole branch, including tools spawned by its harness.
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		if err == syscall.ESRCH {
			return os.ErrProcessDone
		}
		return err
	}
	cmd.WaitDelay = time.Second
	cmd.Dir, cmd.Stderr, cmd.Env = target, os.Stderr, env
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
		if r == nil {
			break
		}
		fmt.Printf("%s: %s\n", m.name, raw)
		return r, nil
	}
	return result{}, fmt.Errorf("could not read the %s's result: expected the requested JSON fields", m.name)
}
