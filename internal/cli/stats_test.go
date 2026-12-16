package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// stats 4.3: ot stats lists stats with level, band and change, ot stats
// <name> shows one stat's effects and what moved it, and a bad period or an
// unknown name is a usage error.
func TestStatCommands(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	act := h.apiJSON("POST", "/api/v1/activities", map[string]any{"title": "Pizza"})
	pizza := act["results"].([]any)[0].(map[string]any)["id"].(string)
	stat := h.apiJSON("POST", "/api/v1/stats", map[string]any{"title": "Nutrition", "kind": "effort", "baseline": 50, "lasts": "weeks"})
	sid, _ := stat["id"].(string)
	if sid == "" {
		t.Fatalf("seed stat: %v", stat)
	}
	h.apiJSON("POST", "/api/v1/effects", map[string]any{"source_kind": "activity", "source_id": pizza, "target_kind": "stat", "target_id": sid, "amount": -3})
	h.mustRun("log", "pizza")

	if table := h.mustRun("stats"); !strings.Contains(table, "Nutrition") || !strings.Contains(table, "47") || !strings.Contains(table, "OK") {
		t.Fatalf("list = %q", table)
	}
	if got := h.mustRun("stats", "nutr", "--weeks", "1"); !strings.Contains(got, "Nutrition  47  OK") || !strings.Contains(got, "-3 Pizza") || !strings.Contains(got, "drift") {
		t.Fatalf("show = %q", got)
	}
	if code, _, errb := h.run("stats", "--weeks", "3"); code != ExitUsage || !strings.Contains(errb, "1, 4 or 12") {
		t.Fatalf("weeks 3: exit %d %q", code, errb)
	}
	if code, _, errb := h.run("stats", "focus"); code != ExitUsage || !strings.Contains(errb, `no stat matches "focus"`) {
		t.Fatalf("unknown: exit %d %q", code, errb)
	}
}

// On an encrypted account a name is refused with the way to use the id.
func TestResolveStatOnAnEncryptedAccount(t *testing.T) {
	rows := []statRow{{ID: "s1"}}
	rows[0].Untrusted.Title = "Encrypted item"
	if _, err := resolveStat(rows, "nutrition"); err == nil || !strings.Contains(err.Error(), "use the id") {
		t.Fatalf("got %v", err)
	}
}

// The table's short ids resolve: a unique start of an id, on an encrypted account too.
func TestResolveStatByShortID(t *testing.T) {
	rows := []statRow{{ID: "3f2a9c10-aaaa"}, {ID: "3f2b0000-bbbb"}}
	rows[0].Untrusted.Title = "Encrypted item"
	rows[1].Untrusted.Title = "Encrypted item"
	if r, err := resolveStat(rows, "3f2a9c10"); err != nil || r.ID != "3f2a9c10-aaaa" {
		t.Fatalf("got %v, %v", r, err)
	}
	if _, err := resolveStat(rows, "3f2"); err == nil || !strings.Contains(err.Error(), "more than one") {
		t.Fatalf("ambiguous start: %v", err)
	}
}

// The stat tools through `ot mcp --decrypt` (stats D5): list_stats and
// stat_summary give plaintext stat titles and effect sources.
func TestMCPBridgeDecryptsStats(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	dek := seqBytes(0x41, 32)
	h.encrypted(1, dek)
	h.putExact("task", "act00001", map[string]any{"title": h.seal(dek, "task", "act00001", "title", "Chocolate"),
		"habit": true, "habit_activity": true, "habit_step": 1, "labels": []string{}, "created_at": 1, "deleted_at": nil})
	h.putExact("stat", "stat0001", map[string]any{"title": h.seal(dek, "stat", "stat0001", "title", "Nutrition"),
		"kind": "effort", "baseline": 50, "lasts": "weeks", "position": 1, "created_at": 1, "deleted_at": nil})
	h.putExact("effect", "eff00001", map[string]any{"source_kind": "activity", "source_id": "act00001", "target_kind": "stat",
		"target_id": "stat0001", "trigger": "", "amount": -2, "position": 1, "created_at": 1, "deleted_at": nil})
	h.putExact("label", "lab00001", map[string]any{"name": h.seal(dek, "label", "lab00001", "name", "admin"), "position": 1, "deleted_at": nil})
	h.putExact("effect", "eff00002", map[string]any{"source_kind": "label", "source_id": "lab00001", "target_kind": "stat",
		"target_id": "stat0001", "trigger": "overdue", "amount": -1, "position": 2, "created_at": 1, "deleted_at": nil})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())

	code, lines, errb := h.bridge([]string{"--decrypt"},
		toolCall("list_stats", map[string]any{}),
		toolCall("stat_summary", map[string]any{"id": "stat0001"}),
	)
	if code != 0 || len(lines) != 2 {
		t.Fatalf("bridge: %d %d lines %s", code, len(lines), errb)
	}
	reads, _ := json.Marshal(lines)
	if bytes.Contains(reads, []byte(e2ee.Placeholder)) || bytes.Contains(reads, []byte("enc:v1:")) {
		t.Fatalf("placeholder or ciphertext left: %s", reads)
	}
	for _, want := range []string{"Nutrition", "Chocolate", "admin"} {
		if !bytes.Contains(reads, []byte(want)) {
			t.Fatalf("%q not decrypted: %s", want, reads)
		}
	}
}

func TestStatWithoutReading(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.apiJSON("POST", "/api/v1/stats", map[string]any{"title": "Strength", "kind": "measured", "measure_id": "squat", "zero": 60, "hundred": 90})
	if out := h.mustRun("stats"); !strings.Contains(out, "No reading") || !strings.Contains(out, "measured") {
		t.Fatalf("unrated list = %s", out)
	}
	if out := h.mustRun("stats", "Strength"); !strings.Contains(out, "—") {
		t.Fatal(out)
	}
}
