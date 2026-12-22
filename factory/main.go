package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	seed := flag.String("seed", "", "seed file")
	target := flag.String("target", "", "target folder")
	flag.Parse()
	if *seed == "" || *target == "" {
		fmt.Fprintln(os.Stderr, "--seed and --target are required")
		os.Exit(2)
	}
	fmt.Println("factory is not built yet")
}
