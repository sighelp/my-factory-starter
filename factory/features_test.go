package main_test

import (
	"flag"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"factory/steps"

	"github.com/cucumber/godog"
)

var tags = flag.String("godog.tags", "~@real-agent", "Gherkin tag filter")

func TestFeatures(t *testing.T) {
	source, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	agent := filepath.Join(t.TempDir(), "agent")
	if output, err := exec.Command("go", "build", "-o", agent, "./steps/testdata/agent").CombinedOutput(); err != nil {
		t.Fatalf("build test agent: %s: %v", output, err)
	}
	suite := godog.TestSuite{
		Name: "factory",
		ScenarioInitializer: func(sc *godog.ScenarioContext) {
			steps.Register(sc, source, agent)
		},
		Options: &godog.Options{
			Format:   "pretty",
			Paths:    []string{"spec/features"},
			Tags:     *tags,
			Strict:   true,
			TestingT: t,
		},
	}
	if suite.Run() != 0 {
		t.Fatal("homework examples did not pass")
	}
}
