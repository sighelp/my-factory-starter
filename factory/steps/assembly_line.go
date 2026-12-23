package steps

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/cucumber/godog"
)

func (w *world) linePath() string {
	return filepath.Join(w.target, ".assembly-lines", w.lineName, "assembly-line.dot")
}

func (w *world) editLine(edit func(string) string) error {
	data, err := os.ReadFile(w.linePath())
	if err != nil {
		return err
	}
	return os.WriteFile(w.linePath(), []byte(edit(string(data))), 0644)
}

func (w *world) registerAssemblyLine(sc *godog.ScenarioContext) {
	sc.Step(`^the validator has not been called$`, func() error { return w.machineCount("validator", 0) })
	sc.Step(`^the doer has been called four times$`, func() error { return w.machineCount("doer", 4) })
	sc.Step(`^there are two new work commits$`, func() error { return w.workCount(2) })
	sc.Step(`^each new work commit contains the work for one task$`, func() error {
		work, err := w.workFiles()
		if err != nil {
			return err
		}
		seen := map[string]bool{}
		for _, files := range work {
			if len(files) != 1 || seen[files[0]] {
				return fmt.Errorf("work commits do not each contain one distinct task: %v", work)
			}
			seen[files[0]] = true
		}
		return nil
	})
	sc.Step(`^no new commit contains the work for the first task$`, func() error {
		work, err := w.workFiles()
		if err != nil {
			return err
		}
		for _, files := range work {
			for _, file := range files {
				if file == "alpha.txt" {
					return fmt.Errorf("first task was committed again")
				}
			}
		}
		return nil
	})
	sc.Step(`^the planner was called before the doer$`, func() error {
		calls, err := w.calls()
		if err != nil {
			return err
		}
		if len(calls) < 2 || calls[0].Machine != "planner" || calls[1].Machine != "doer" {
			return fmt.Errorf("planner did not precede doer: %v", calls)
		}
		return nil
	})
	sc.Step(`^the edges from validator are labelled "([^"]*)" and "([^"]*)"$`, func(yes, no string) error {
		return w.editLine(func(graph string) string {
			graph = strings.ReplaceAll(graph, `label="not satisfied"`, fmt.Sprintf("label=%q", no))
			return strings.ReplaceAll(graph, `label="satisfied"`, fmt.Sprintf("label=%q", yes))
		})
	})
	sc.Step(`^it reports that the result of validator has no field "([^"]*)"$`, func(field string) error {
		return w.reported(fmt.Sprintf("the result of validator has no field %q", field))
	})
	sc.Step(`^this assembly line:$`, func(graph *godog.DocString) error {
		if err := w.addLine("careful", true); err != nil {
			return err
		}
		return os.WriteFile(w.linePath(), []byte(graph.Content), 0644)
	})
	sc.Step(`^the factory reads the assembly line$`, func() error {
		cmd := exec.Command(filepath.Join(w.repo, "bin", "factory"), "--check-line", "--target", w.target, "--line", w.lineName)
		cmd.Dir, cmd.Env = w.repo, w.env()
		output, err := cmd.CombinedOutput()
		w.output, w.runErr = string(output), err
		return nil
	})
	sc.Step(`^it accepts it$`, w.succeeded)
	sc.Step(`^it refuses it$`, func() error {
		if w.runErr == nil {
			return fmt.Errorf("invalid line was accepted: %s", w.output)
		}
		return nil
	})
	sc.Step(`^the validator has been taken out, so the doer goes straight to the planner$`, func() error {
		return w.editLine(func(graph string) string {
			var lines []string
			for _, line := range strings.Split(graph, "\n") {
				if strings.Contains(line, "validator ->") {
					continue
				}
				lines = append(lines, strings.ReplaceAll(line, "doer -> validator", "doer -> planner"))
			}
			return strings.Join(lines, "\n")
		})
	})
	sc.Step(`^"([^"]*)" is misspelt "([^"]*)" throughout the assembly line$`, func(from, to string) error {
		return w.editLine(func(graph string) string { return strings.ReplaceAll(graph, from, to) })
	})
	sc.Step(`^the edge from validator to planner has been taken out$`, func() error {
		return w.editLine(func(graph string) string {
			var lines []string
			for _, line := range strings.Split(graph, "\n") {
				if !strings.Contains(line, "validator -> planner") {
					lines = append(lines, line)
				}
			}
			return strings.Join(lines, "\n")
		})
	})
	sc.Step(`^it reports that it has no machine called "([^"]*)"$`, func(name string) error {
		return w.reported("no machine called \"" + name + "\"")
	})
	sc.Step(`^it reports that finish cannot be reached from validator$`, func() error {
		return w.reported("finish cannot be reached from validator")
	})
}
