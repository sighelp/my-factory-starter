package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

type runSettings struct {
	Line string `json:"line"`
	Seed string `json:"seed"`
}

type namedRun struct {
	runSettings
	dir string
}

func validName(name string) bool {
	return name != "" && name != "." && name != ".." && filepath.Base(name) == name && !filepath.IsAbs(name)
}

// A target and run name locate the record; the factory has no run registry.
func findRun(target, name, line, seed string) (*namedRun, error) {
	if !validName(name) {
		return nil, fmt.Errorf("a run name is required: use --run with a single folder name")
	}
	if line != "" && !validName(line) {
		return nil, fmt.Errorf("--line must name a line in the target")
	}
	if seed != "" {
		var err error
		seed, err = filepath.Abs(seed)
		if err != nil {
			return nil, err
		}
	}
	lines, err := os.ReadDir(filepath.Join(target, ".assembly-lines"))
	if err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	var found *namedRun
	for _, entry := range lines {
		if !entry.IsDir() {
			continue
		}
		dir := filepath.Join(target, ".assembly-lines", entry.Name(), "runs", name)
		data, err := os.ReadFile(filepath.Join(dir, "run.json"))
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return nil, err
		}
		if found != nil {
			return nil, fmt.Errorf("run %q exists on more than one line in this target", name)
		}
		found = &namedRun{dir: dir}
		if err := json.Unmarshal(data, &found.runSettings); err != nil {
			return nil, fmt.Errorf("run %q settings: %w", name, err)
		}
		if found.Line != entry.Name() || !filepath.IsAbs(found.Seed) {
			return nil, fmt.Errorf("run %q has invalid stored settings", name)
		}
	}
	if found != nil {
		if line != "" && line != found.Line {
			return nil, fmt.Errorf("run %q already has a line: %s", name, found.Line)
		}
		if seed != "" && seed != found.Seed {
			return nil, fmt.Errorf("run %q already has a seed: %s", name, found.Seed)
		}
		return found, nil
	}
	if line == "" {
		return nil, fmt.Errorf("new run %q needs --line", name)
	}
	if seed == "" {
		return nil, fmt.Errorf("no seed: a new run needs --seed")
	}
	return &namedRun{runSettings{line, seed}, filepath.Join(target, ".assembly-lines", line, "runs", name)}, nil
}

func (run *namedRun) save() error {
	if err := os.MkdirAll(run.dir, 0755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(run.runSettings, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(run.dir, "run.json"), append(data, '\n'), 0644)
}
