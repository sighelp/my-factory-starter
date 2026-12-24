package main

import "context"

// Every branch starts independently. A failure cancels its siblings; wait for
// all harnesses to stop before returning, and never call the join on failure.
func runBranches(target string, branches []string, machines map[string]machine, prompt string) (map[string]result, error) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	type completed struct {
		name   string
		answer result
		err    error
	}
	finished := make(chan completed, len(branches))
	for _, name := range branches {
		go func() {
			answer, err := machines[name].call(ctx, target, prompt)
			finished <- completed{name, answer, err}
		}()
	}
	reports := map[string]result{}
	var failure error
	for range branches {
		branch := <-finished
		if branch.err != nil && failure == nil {
			failure = branch.err
			cancel()
		}
		reports[branch.name] = branch.answer
	}
	return reports, failure
}

// A result that routes back to the doer can return repair findings, regardless
// of whether the deciding machine is called validator, synthesiser, or else.
func (line *assemblyLine) decides(name string) bool {
	if name == "planner" {
		return false
	}
	for _, e := range line.edges[name] {
		if e.to == "doer" && e.label != "" {
			return true
		}
	}
	return false
}
