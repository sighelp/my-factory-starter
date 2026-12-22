package main_test

import (
	"flag"
	"testing"

	"github.com/cucumber/godog"
)

var tags = flag.String("godog.tags", "~@real-agent", "Gherkin tag filter")

func TestFeatures(t *testing.T) {
	suite := godog.TestSuite{
		Name: "factory",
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
