package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// measures 6.3: ot measures lists, ot measures show reads, ot measure records
// (with --add an amount on a counted measure) and prints the new value.
func TestMeasuresCommands(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	for _, m := range []map[string]any{
		{"title": "Savings", "unit": "£", "kind": "counted", "places": 2},
		{"title": "Squat 1RM", "unit": "kg", "kind": "read"},
	} {
		if out := h.apiJSON("POST", "/api/v1/measures", m); out["id"] == nil {
			t.Fatalf("seed measure: %v", out)
		}
	}
	if got := h.mustRun("measure", "savings", "3000"); !strings.Contains(got, "Savings: £3,000.00") {
		t.Fatalf("set = %q", got)
	}
	if got := h.mustRun("measure", "savings", "50", "--add", "--note", "birthday"); !strings.Contains(got, "Savings: £3,050.00") {
		t.Fatalf("add = %q", got)
	}
	if got := h.mustRun("measure", "squat", "92.5"); !strings.Contains(got, "Squat 1RM: 92.5 kg") {
		t.Fatalf("read = %q", got)
	}
	if table := h.mustRun("measures"); !strings.Contains(table, "£3,050.00") || !strings.Contains(table, "Squat 1RM") {
		t.Fatalf("list = %q", table)
	}
	var detail map[string]any
	if err := json.Unmarshal([]byte(h.mustRun("measures", "show", "savings", "--json")), &detail); err != nil {
		t.Fatal(err)
	}
	if rs := detail["readings"].([]any); len(rs) != 2 || rs[1].(map[string]any)["untrusted_text"].(map[string]any)["note"] != "birthday" {
		t.Fatalf("readings = %v", rs)
	}
	if code, _, _ := h.run("measure", "s", "1"); code != ExitUsage {
		t.Fatalf("ambiguous: exit %d", code)
	}
	if code, _, _ := h.run("measure", "squat", "1", "--add"); code == 0 {
		t.Fatal("--add on a read measure was accepted")
	}
}

// Two measures named Savings: the name alone is ambiguous and refused, the id
// still works (PR #78 review).
func TestResolveMeasureRefusesADuplicateName(t *testing.T) {
	rows := make([]measureRow, 3)
	for i, r := range []struct{ id, title string }{{"m1", "Savings"}, {"m2", "Savings"}, {"m3", "Sleep"}} {
		rows[i].ID, rows[i].Untrusted.Title = r.id, r.title
	}
	if _, err := resolveMeasure(rows, "savings"); err == nil || !strings.Contains(err.Error(), "more than one") {
		t.Fatalf("got %v, want an ambiguous-name error", err)
	}
	if r, err := resolveMeasure(rows, "m2"); err != nil || r.ID != "m2" {
		t.Fatalf("by id: %v %v", r, err)
	}
	if r, err := resolveMeasure(rows, "sleep"); err != nil || r.ID != "m3" {
		t.Fatalf("unique name: %v %v", r, err)
	}
}
