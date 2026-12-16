package cli

import (
	"strings"
	"testing"
)

// activities 6.3: ot activities lists, ot log logs a serving or an amount by
// name and prints the day's total, and an unknown name logs nothing.
func TestActivityCommands(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	for _, a := range []map[string]any{
		{"title": "Chocolate", "unit": "g", "serving": 20},
		{"title": "Chores"},
	} {
		if out := h.apiJSON("POST", "/api/v1/activities", a); out["results"] == nil {
			t.Fatalf("seed activity: %v", out)
		}
	}
	if got := h.mustRun("log", "choc"); !strings.Contains(got, "Chocolate: 20 g today") {
		t.Fatalf("serving = %q", got)
	}
	if got := h.mustRun("log", "choc", "45g"); !strings.Contains(got, "Chocolate: 65 g today") {
		t.Fatalf("amount = %q", got)
	}
	if table := h.mustRun("activities"); !strings.Contains(table, "Chocolate") || !strings.Contains(table, "65 g") {
		t.Fatalf("list = %q", table)
	}
	code, _, errb := h.run("log", "pizza")
	if code != ExitUsage || !strings.Contains(errb, `no activity matches "pizza"`) {
		t.Fatalf("unknown: exit %d %q", code, errb)
	}
	if code, _, errb := h.run("log", "ch"); code != ExitUsage || !strings.Contains(errb, "Chocolate, Chores") {
		t.Fatalf("ambiguous: exit %d %q", code, errb)
	}
	if code, _, _ := h.run("log", "choc", "--date", "2099-01-01"); code == 0 {
		t.Fatal("a future day was accepted")
	}
}

// On an encrypted account the names are not readable: a name is refused with
// the way to log by id.
func TestResolveActivityOnAnEncryptedAccount(t *testing.T) {
	rows := []activityRow{{ID: "a1"}}
	rows[0].Untrusted.Title = "Encrypted item"
	if _, err := resolveActivity(rows, "choc"); err == nil || !strings.Contains(err.Error(), "log by id") {
		t.Fatalf("got %v", err)
	}
	if r, err := resolveActivity(rows, "a1"); err != nil || r.ID != "a1" {
		t.Fatalf("by id: %v %v", r, err)
	}
}
