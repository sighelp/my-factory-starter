package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"text/scanner"
)

type edge struct{ from, to, label string }

type assemblyLine struct {
	dir   string
	nodes []string
	edges map[string][]edge
}

// Read the routing subset of DOT: named nodes, directed edge chains, optional
// semicolons, comments and attribute lists. Unsupported syntax is an error.
func readLine(dir string) (*assemblyLine, error) {
	dir, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "assembly-line.dot"))
	if err != nil {
		return nil, err
	}
	line := &assemblyLine{dir: dir, edges: map[string][]edge{}}
	var s scanner.Scanner
	s.Init(strings.NewReader(string(data)))
	s.Error = func(_ *scanner.Scanner, message string) { err = fmt.Errorf("assembly line: %s", message) }
	token := s.Scan()
	advance := func() { token = s.Scan() }
	word := func() string {
		text := s.TokenText()
		if token == scanner.String {
			text, _ = strconv.Unquote(text)
		} else if token != scanner.Ident && token != scanner.Int && token != scanner.Float {
			err = fmt.Errorf("assembly line: expected a name at %s", s.Pos())
		}
		advance()
		return text
	}
	expect := func(want rune) {
		if token != want {
			err = fmt.Errorf("assembly line: expected %q at %s", want, s.Pos())
			return
		}
		advance()
	}
	addNode := func(name string) {
		if _, exists := line.edges[name]; !exists {
			line.nodes = append(line.nodes, name)
			line.edges[name] = nil
		}
	}
	if s.TokenText() == "strict" {
		advance()
	}
	if s.TokenText() != "digraph" {
		return nil, fmt.Errorf("assembly line must be a DOT digraph")
	}
	advance()
	if token != '{' {
		word() // Optional graph name.
	}
	expect('{')
	for err == nil && token != '}' && token != scanner.EOF {
		if token == ';' {
			advance()
			continue
		}
		from := word()
		if token == '=' { // Graph attribute assignment, e.g. rankdir=LR.
			advance()
			word()
			continue
		}
		chain := []string{from}
		for token == '-' && err == nil {
			advance()
			expect('>')
			chain = append(chain, word())
		}
		label := ""
		for token == '[' && err == nil {
			advance()
			for token != ']' && err == nil {
				key := word()
				expect('=')
				value := word()
				if key == "label" {
					label = strings.TrimSpace(value)
				}
				if token == ',' || token == ';' {
					advance()
				}
			}
			expect(']')
		}
		if len(chain) == 1 && (from == "graph" || from == "node" || from == "edge") {
			if from == "edge" && label != "" {
				return nil, fmt.Errorf("assembly line: put routing labels on explicit edges, not edge defaults")
			}
			continue // Display defaults do not name machines.
		}
		for i, name := range chain {
			addNode(name)
			if i > 0 {
				previous := chain[i-1]
				line.edges[previous] = append(line.edges[previous], edge{previous, name, label})
			}
		}
	}
	expect('}')
	if token == ';' {
		advance()
	}
	if err != nil {
		return nil, err
	}
	if token != scanner.EOF {
		return nil, fmt.Errorf("assembly line: unexpected text after graph")
	}
	return line, line.validate()
}

func (line *assemblyLine) validate() error {
	for _, name := range line.nodes {
		if name != "start" && name != "finish" {
			if info, err := os.Stat(filepath.Join(line.dir, "machines", name, "AGENTS.md")); err != nil || info.IsDir() {
				return fmt.Errorf("no machine called %q on the assembly line", name)
			}
		}
	}
	reaches := map[string]bool{"finish": true}
	for changed := true; changed; {
		changed = false
		for from, edges := range line.edges {
			for _, e := range edges {
				if reaches[e.to] && !reaches[from] {
					reaches[from], changed = true, true
				}
			}
		}
	}
	var unreachable []string
	for _, name := range line.nodes {
		if !reaches[name] {
			unreachable = append(unreachable, "finish cannot be reached from "+name)
		}
	}
	if len(unreachable) > 0 {
		return fmt.Errorf("%s", strings.Join(unreachable, "; "))
	}
	if len(line.edges["start"]) != 1 || line.edges["start"][0].label != "" || len(line.edges["finish"]) != 0 {
		return fmt.Errorf("assembly line needs one unconditional start edge and no edges from finish")
	}
	for from, edges := range line.edges {
		for _, e := range edges {
			if e.to == "start" || (e.to == "finish" && from != "planner") {
				return fmt.Errorf("only planner may route to finish, and nothing may route to start")
			}
		}
		if _, _, fan := line.fanOut(from); fan {
			if err := line.checkFanOut(from); err != nil {
				return err
			}
			continue
		}
		if len(edges) == 0 || (len(edges) == 1 && edges[0].label == "") {
			continue
		}
		if len(edges) != 2 || edges[0].field() == "" || edges[0].field() != edges[1].field() || edges[0].negative() == edges[1].negative() {
			return fmt.Errorf("%s needs an unconditional edge or a field and its not-field edge", from)
		}
	}
	return nil
}

func (line *assemblyLine) fanOut(name string) ([]string, string, bool) {
	edges := line.edges[name]
	if len(edges) < 2 {
		return nil, "", false
	}
	var branches []string
	for _, e := range edges {
		if e.label != "" {
			return nil, "", false
		}
		branches = append(branches, e.to)
	}
	join := ""
	if len(line.edges[branches[0]]) == 1 {
		join = line.edges[branches[0]][0].to
	}
	return branches, join, true
}

func (line *assemblyLine) checkFanOut(name string) error {
	branches, join, _ := line.fanOut(name)
	seen := map[string]bool{}
	for _, branch := range branches {
		edges := line.edges[branch]
		if seen[branch] || branch == join || branch == name || join == name || len(edges) != 1 || edges[0].label != "" || edges[0].to != join {
			return fmt.Errorf("branches from %s do not meet at one machine", name)
		}
		seen[branch] = true
	}
	return nil
}

func (e edge) negative() bool { return strings.HasPrefix(e.label, "not ") }
func (e edge) field() string  { return strings.TrimSpace(strings.TrimPrefix(e.label, "not ")) }

func (line *assemblyLine) fields(name string) []string {
	var fields []string
	for _, e := range line.edges[name] {
		if e.label != "" && !e.negative() {
			fields = append(fields, e.field())
		}
	}
	return fields
}

func (line *assemblyLine) next(name string, result map[string]any) (string, error) {
	for _, e := range line.edges[name] {
		if e.label == "" {
			return e.to, nil
		}
		value, exists := result[e.field()]
		if !exists {
			return "", fmt.Errorf("the result of %s has no field %q", name, e.field())
		}
		truth, ok := value.(bool)
		if !ok {
			return "", fmt.Errorf("the result of %s field %q must be boolean", name, e.field())
		}
		if truth != e.negative() {
			return e.to, nil
		}
	}
	return "", fmt.Errorf("no route from %s matches its result", name)
}
