package steps

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/cucumber/godog"
)

func (w *world) registerMachines(sc *godog.ScenarioContext) {
	sc.Step(`^the doer does the next task in the plan$`, func() {})
	sc.Step(`^the validator is always satisfied$`, func() {})
	sc.Step(`^the doer's chosen harness has been called$`, func() error {
		calls, err := w.machineCalls("doer")
		if err != nil {
			return err
		}
		if len(calls) == 0 || calls[0].Agent != "chosen-agent" {
			return fmt.Errorf("doer's chosen harness was not called: %v; %s", calls, w.output)
		}
		return nil
	})
	sc.Step(`^the doer cannot be run$`, func() error { return w.machineConfig("doer", filepath.Join(w.root, "missing-doer")) })
	sc.Step(`^it reports that it could not run the doer$`, func() error { return w.reported("could not run the doer") })
	sc.Step(`^the doer writes a file called SENTINEL$`, func() error { return w.configure("sentinel", true) })
	sc.Step(`^the doer was pointed at the plan and at the seed$`, w.pointedAtFiles)
	sc.Step(`^the factory allows at most three attempts at a task$`, func() { w.attempts = 3 })
	sc.Step(`^the validator is never satisfied$`, func() error { return w.configure("reject_always", true) })
	sc.Step(`^the validator is not satisfied the first time$`, func() error { return w.configure("reject_first", true) })
	sc.Step(`^the doer has been called three times$`, func() error { return w.machineCount("doer", 3) })
	sc.Step(`^the doer has been called twice$`, func() error { return w.machineCount("doer", 2) })
	sc.Step(`^the doer has been called once$`, func() error { return w.machineCount("doer", 1) })
	sc.Step(`^the doer has not been called$`, func() error { return w.machineCount("doer", 0) })
	sc.Step(`^the planner was asked for a result with the field "complete"$`, w.askedForResult)
	sc.Step(`^the validator was asked for a result with the fields "([^"]*)" and "([^"]*)"$`, func(first, second string) error {
		calls, err := w.machineCalls("validator")
		if err != nil {
			return err
		}
		if len(calls) == 0 {
			return fmt.Errorf("validator not called")
		}
		for _, call := range calls {
			for _, word := range []string{"JSON", fmt.Sprintf("%q", first), fmt.Sprintf("%q", second)} {
				if !strings.Contains(call.Prompt, word) {
					return fmt.Errorf("validator not asked for %s", word)
				}
			}
		}
		return nil
	})

	sc.Step(`^the validator says "([^"]*)" before its result$`, func(text string) error { return w.configure("validator_chatter", text) })
	sc.Step(`^it reports that a task hit its limit$`, func() error { return w.reported("task hit its limit") })
	sc.Step(`^the validator answers in prose, with no result$`, func() error { return w.configure("validator_no_result", true) })
	sc.Step(`^it reports that it could not read the validator's result$`, func() error { return w.reported("could not read the validator's result") })
	sc.Step(`^the planner keeps its plan in prose$`, func() error { return w.configure("prose", true) })
	sc.Step(`^the doer keeps its plan in prose$`, func() error { return w.configure("prose", true) })
	sc.Step(`^the validator was given the work for the second task$`, func() error { w.instructionMachine = "validator"; return w.validationWork("beta.txt", true) })
	sc.Step(`^it was not given the work for the first task$`, func() error { return w.validationWork("alpha.txt", false) })
	sc.Step(`^the validator's lens is testability$`, func() error { return w.machineInstructions("validator", "Lens: testability") })
	sc.Step(`^the validator was given "([^"]*)"$`, func(text string) error {
		w.instructionMachine = "validator"
		calls, err := w.machineCalls("validator")
		if err != nil {
			return err
		}
		if len(calls) == 0 || !strings.Contains(calls[0].Prompt+calls[0].Instructions, text) {
			return fmt.Errorf("validator not given %q", text)
		}
		return nil
	})
	sc.Step(`^the doer was given the validator's findings$`, func() error {
		calls, err := w.machineCalls("doer")
		if err != nil {
			return err
		}
		const finding = "Add a focused test for the current task."
		if len(calls) != 4 || !strings.Contains(calls[1].Prompt, finding) {
			return fmt.Errorf("retry did not receive validator findings")
		}
		data, err := os.ReadFile(w.plan())
		if err != nil {
			return err
		}
		if !strings.Contains(string(data), "  - [x] "+finding) {
			return fmt.Errorf("finding was not recorded as a subtask")
		}
		return nil
	})
}

func (w *world) machineCalls(machine string) ([]call, error) {
	calls, err := w.calls()
	if err != nil {
		return nil, err
	}
	filtered := []call{}
	for _, c := range calls {
		if c.Machine == machine && c.Plan == w.plan() {
			filtered = append(filtered, c)
		}
	}
	return filtered, nil
}

func (w *world) machineCount(machine string, want int) error {
	calls, err := w.machineCalls(machine)
	if err != nil {
		return err
	}
	if len(calls) != want {
		return fmt.Errorf("%s calls = %d, want %d; output: %s", machine, len(calls), want, w.output)
	}
	return nil
}

func (w *world) validationWork(name string, want bool) error {
	machines := []string{"validator"}
	if w.instructionMachine == "synthesiser" {
		machines = []string{"synthesiser"}
	}
	if w.instructionMachine == "reviewers" {
		machines = []string{"reviewer_1", "reviewer_2", "reviewer_3"}
	}
	for _, machine := range machines {
		calls, err := w.machineCalls(machine)
		if err != nil {
			return err
		}
		if len(calls) == 0 {
			return fmt.Errorf("%s not called", machine)
		}
		if want {
			calls = calls[:1]
		}
		for _, c := range calls {
			if strings.Contains(c.Prompt, name) != want {
				return fmt.Errorf("%s given %s = %v, want %v", machine, name, !want, want)
			}
		}
	}
	return nil
}
