package steps

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/cucumber/godog"
)

func (w *world) machineDir(name string) string {
	return filepath.Join(w.target, ".assembly-lines", w.lineName, "machines", name)
}

func (w *world) machineInstructions(name, text string) error {
	return os.WriteFile(filepath.Join(w.machineDir(name), "AGENTS.md"), []byte(text), 0644)
}

func (w *world) registerConfiguration(sc *godog.ScenarioContext) {
	w.registerLogins(sc)
	sc.Step(`^the doer's AGENTS.md says "([^"]*)"$`, func(text string) error { return w.machineInstructions("doer", text) })
	sc.Step(`^the validator's AGENTS.md says "([^"]*)"$`, func(text string) error { return w.machineInstructions("validator", text) })
	sc.Step(`^the doer was given "([^"]*)"$`, func(text string) error { return w.givenInstructions("doer", text, true) })
	sc.Step(`^it was not given "([^"]*)"$`, func(text string) error { return w.givenInstructions(w.instructionMachine, text, false) })
}

func (w *world) givenInstructions(name, text string, want bool) error {
	w.instructionMachine = name
	calls, err := w.machineCalls(name)
	if err != nil {
		return err
	}
	if len(calls) == 0 {
		return fmt.Errorf("%s was not called: %s", name, w.output)
	}
	for _, call := range calls {
		if strings.Contains(call.Prompt+call.Instructions, text) != want {
			return fmt.Errorf("%s given %q = %v, want %v", name, text, !want, want)
		}
	}
	return nil
}

func (w *world) machineConfig(name, harness string) error {
	dir := w.machineDir(name)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	data, err := json.Marshal(map[string]string{"harness": harness, "api_key_env": "FACTORY_TEST_PROVIDER_KEY"})
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(dir, "machine.json"), data, 0644)
}

func (w *world) registerLogins(sc *godog.ScenarioContext) {
	sc.Step(`^the doer has its own login$`, func() error {
		return os.WriteFile(filepath.Join(w.machineDir("doer"), "auth.json"), []byte(`{"test":"login"}`), 0600)
	})
	sc.Step(`^the doer has no login$`, func() error { return os.Remove(filepath.Join(w.machineDir("doer"), "auth.json")) })
	sc.Step(`^there is an API key for the doer's provider$`, func() { w.apiKey = "test-key" })
	sc.Step(`^there is no API key for the doer's provider$`, func() { w.apiKey = "" })
	sc.Step(`^the doer signed in with its own login$`, func() error { return w.signedIn("own") })
	sc.Step(`^the doer signed in with the API key$`, func() error { return w.signedIn("api-key") })
	sc.Step(`^it reports that the doer cannot sign in$`, func() error { return w.reported("doer cannot sign in") })
	sc.Step(`^the doer's login is ignored by Git$`, func() error {
		path := filepath.Join(w.machineDir("doer"), "auth.json")
		if _, err := w.git(w.repo, "check-ignore", "--", path); err != nil {
			return err
		}
		tracked, err := w.git(w.repo, "ls-files", "--", path)
		if err != nil {
			return err
		}
		if tracked != "" {
			return fmt.Errorf("login is tracked by Git")
		}
		return nil
	})
}

func (w *world) signedIn(want string) error {
	if err := w.succeeded(); err != nil {
		return err
	}
	calls, err := w.machineCalls("doer")
	if err != nil {
		return err
	}
	if len(calls) == 0 || calls[0].ConfigDir != w.machineDir("doer") || calls[0].Login != want {
		return fmt.Errorf("doer did not sign in using %s in its own directory", want)
	}
	return nil
}
