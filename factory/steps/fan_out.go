package steps

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"

	"github.com/cucumber/godog"
)

const brainsGraph = `digraph assembly_line {
 start -> planner
 planner -> doer [label="not complete"]
 planner -> finish [label="complete"]
 doer -> reviewer_1
 doer -> reviewer_2
 doer -> reviewer_3
 reviewer_1 -> synthesiser
 reviewer_2 -> synthesiser
 reviewer_3 -> synthesiser
 synthesiser -> doer [label="not satisfied"]
 synthesiser -> planner [label="satisfied"]
}`

func (w *world) addBrains() error {
	for _, name := range []string{"reviewer_1", "reviewer_2", "reviewer_3", "synthesiser"} {
		if err := w.machineConfig(name, "chosen-agent"); err != nil {
			return err
		}
		for file, text := range map[string]string{
			"AGENTS.md":  "Review this attempt through a visual appeal lens; report in JSON.",
			"auth.json":  `{"test":"login"}`,
			".gitignore": "*\n!.gitignore\n!AGENTS.md\n!machine.json\n",
		} {
			if err := os.WriteFile(filepath.Join(w.machineDir(name), file), []byte(text), 0600); err != nil {
				return err
			}
		}
	}
	return nil
}

func (w *world) registerFanOut(sc *godog.ScenarioContext) {
	sc.Step(`^no reviewer finishes until all three have begun$`, func() error { return w.reviewerBarrier(sc, false) })
	sc.Step(`^every reviewer was asked for a result$`, func() error {
		return w.eachReviewer(func(name string) error { return w.givenInstructions(name, "Result: one line of JSON", true) })
	})
	sc.Step(`^every reviewer is not satisfied, with a finding of its own: "report 1", "report 2" or "report 3"$`, func() error { return w.configure("reviewer_reports", true) })
	sc.Step(`^the second reviewer is not satisfied, with the finding "report 1"$`, func() error { return w.configure("reviewer_second", true) })
	sc.Step(`^the synthesiser is never satisfied$`, func() error { return w.configure("synth_reject_always", true) })
	sc.Step(`^the synthesiser is not satisfied the first time$`, func() error { return w.configure("synth_reject_first", true) })
	sc.Step(`^the synthesiser was given "([^"]*)", "([^"]*)" and "([^"]*)"$`, func(a, b, c string) error {
		for _, text := range []string{a, b, c} {
			if err := w.synthGiven(text); err != nil {
				return err
			}
		}
		return nil
	})
	sc.Step(`^the synthesiser was given "([^"]*)"$`, w.synthGiven)
	sc.Step(`^the doer was given the synthesiser's findings$`, func() error {
		w.instructionMachine = "doer"
		calls, err := w.machineCalls("doer")
		if err != nil {
			return err
		}
		if len(calls) != 2 || !strings.Contains(calls[1].Prompt, "Add a focused test for the current task.") {
			return fmt.Errorf("doer did not receive synthesis findings")
		}
		return nil
	})
	sc.Step(`^the second reviewer answers in prose, with no result$`, func() error {
		if err := w.configure("reviewer_no_result", true); err != nil {
			return err
		}
		return w.reviewerBarrier(sc, true)
	})
	sc.Step(`^the second reviewer cannot be run$`, func() error { return w.machineConfig("reviewer_2", filepath.Join(w.root, "missing-reviewer")) })
	sc.Step(`^it reports that it could not read reviewer_2's result$`, func() error { return w.reported("could not read the reviewer_2's result") })
	sc.Step(`^it reports that it could not run reviewer_2$`, func() error { return w.reported("could not run the reviewer_2") })
	sc.Step(`^the synthesiser has not been called$`, func() error { return w.machineCount("synthesiser", 0) })
	sc.Step(`^every reviewer was given the work for the second task$`, func() error { w.instructionMachine = "reviewers"; return w.validationWork("beta.txt", true) })
	sc.Step(`^every reviewer was given the same prompt$`, func() error {
		first := ""
		return w.eachReviewer(func(name string) error {
			calls, err := w.machineCalls(name)
			if err != nil {
				return err
			}
			if len(calls) != 1 {
				return fmt.Errorf("%s has %d calls", name, len(calls))
			}
			_, prompt, _ := strings.Cut(calls[0].Prompt, "\n")
			if first == "" {
				first = prompt
			} else if first != prompt {
				return fmt.Errorf("reviewers received different job prompts")
			}
			return nil
		})
	})
	sc.Step(`^the reviewers' lens is testability$`, func() error {
		return w.eachReviewer(func(name string) error {
			return w.machineInstructions(name, "Review through the testability lens; report JSON.")
		})
	})
	sc.Step(`^every reviewer was given "([^"]*)"$`, func(text string) error {
		return w.eachReviewer(func(name string) error { return w.givenInstructions(name, text, true) })
	})

	sc.Step(`^the line has the three big brains$`, w.addBrains)
	sc.Step(`^it reports that the branches from doer do not meet$`, func() error {
		return w.reported("branches from doer do not meet")
	})
	sc.Step(`^the three big brains has replaced the validator on the "([^"]*)" line$`, func(line string) error {
		w.lineName = line
		if err := w.addBrains(); err != nil {
			return err
		}
		return os.WriteFile(w.linePath(), []byte(brainsGraph), 0644)
	})
	sc.Step(`^a plan with one task, not done$`, func() error {
		if err := w.givenPlan(0); err != nil {
			return err
		}
		if err := os.WriteFile(w.plan(), []byte("- [ ] alpha\n"), 0644); err != nil {
			return err
		}
		_, err := w.git(w.target, "add", "--", ".")
		if err != nil {
			return err
		}
		_, err = w.git(w.target, "commit", "--only", "-qm", "One task fixture", "--", ".")
		return err
	})
	sc.Step(`^every reviewer is always satisfied$`, func() {})
	sc.Step(`^the synthesiser is always satisfied$`, func() {})
	sc.Step(`^every reviewer has been called once$`, func() error {
		for i := 1; i <= 3; i++ {
			if err := w.machineCount(fmt.Sprintf("reviewer_%d", i), 1); err != nil {
				return err
			}
		}
		return nil
	})
	sc.Step(`^the synthesiser has been called once$`, func() error { return w.machineCount("synthesiser", 1) })
}

func (w *world) eachReviewer(check func(string) error) error {
	for i := 1; i <= 3; i++ {
		if err := check(fmt.Sprintf("reviewer_%d", i)); err != nil {
			return err
		}
	}
	return nil
}
func (w *world) synthGiven(text string) error {
	w.instructionMachine = "synthesiser"
	calls, err := w.machineCalls("synthesiser")
	if err != nil {
		return err
	}
	if len(calls) == 0 {
		return fmt.Errorf("synthesiser not called")
	}
	for _, c := range calls {
		if !strings.Contains(c.Prompt, text) {
			return fmt.Errorf("synthesiser missing %q", text)
		}
		for _, forbidden := range []string{w.seed, w.plan(), w.runDir(), "Current work", "Seed:", "Plan:", "Run folder:"} {
			if strings.Contains(c.Prompt, forbidden) {
				return fmt.Errorf("join received extra context %q", forbidden)
			}
		}
	}
	return nil
}

// The test controls completion explicitly through connections, with no sleeps.
func (w *world) reviewerBarrier(sc *godog.ScenarioContext, fail bool) error {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	w.reviewGate = listener.Addr().String()
	sc.After(func(ctx context.Context, _ *godog.Scenario, _ error) (context.Context, error) {
		listener.Close()
		return ctx, nil
	})
	go func() {
		defer listener.Close()
		connections := map[string]net.Conn{}
		defer func() {
			for _, c := range connections {
				c.Close()
			}
		}()
		for i := 0; i < 3; i++ {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			line, err := bufio.NewReader(conn).ReadString('\n')
			if err != nil {
				conn.Close()
				return
			}
			parts := strings.Fields(line)
			if len(parts) != 2 {
				conn.Close()
				return
			}
			connections[parts[0]] = conn
			f, err := os.OpenFile(filepath.Join(w.root, "agent-state", "reviewer-pids"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
			if err != nil {
				return
			}
			fmt.Fprintln(f, parts[1])
			f.Close()
		}
		if fail {
			fmt.Fprintln(connections["reviewer_2"], "finish")
			bufio.NewReader(connections["reviewer_1"]).ReadString('\n')
			return
		}
		for _, conn := range connections {
			fmt.Fprintln(conn, "finish")
		}
	}()
	return nil
}
func (w *world) stoppedBranches() error {
	data, err := os.ReadFile(filepath.Join(w.root, "agent-state", "reviewer-pids"))
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, text := range strings.Fields(string(data)) {
		pid, err := strconv.Atoi(text)
		if err != nil {
			return err
		}
		if err := syscall.Kill(pid, 0); err != syscall.ESRCH {
			return fmt.Errorf("reviewer process %d is still alive: %v", pid, err)
		}
	}
	return nil
}
