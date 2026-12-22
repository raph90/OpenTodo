package projectdates

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// TestCheck runs the rule's shared cases (docs/contracts.md), which the web
// app's projectDates.test.ts reads too.
func TestCheck(t *testing.T) {
	type dates struct{ Start, Deadline string }
	var fx struct {
		Cases []struct {
			Name     string
			Own      dates
			Parent   *dates
			Children []struct{ Name, Start, Deadline string }
			Want     string
		}
	}
	b, err := os.ReadFile("testdata/rule.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(b, &fx); err != nil {
		t.Fatal(err)
	}
	for _, c := range fx.Cases {
		var parent *Child
		if c.Parent != nil {
			parent = &Child{Dates: Dates{c.Parent.Start, c.Parent.Deadline}}
		}
		var kids []Child
		for _, k := range c.Children {
			kids = append(kids, Child{Name: k.Name, Dates: Dates{k.Start, k.Deadline}})
		}
		got := Check(Dates{c.Own.Start, c.Own.Deadline}, parent, kids)
		kind := ""
		switch {
		case strings.Contains(got, "on or before"):
			kind = "order"
		case strings.Contains(got, "parent"):
			kind = "parent"
		case strings.Contains(got, "sub-project"):
			kind = "child"
		}
		if kind != c.Want || (c.Want == "child" && !strings.Contains(got, `"`+c.Children[0].Name+`"`)) {
			t.Errorf("%s: Check = %q, want %q", c.Name, got, c.Want)
		}
	}
}
