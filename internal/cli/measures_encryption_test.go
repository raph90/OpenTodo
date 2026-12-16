package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
)

// rowOf is the stored row of a collection's id over REST, nil when unknown.
func (h *harness) rowOf(path, key, id string) map[string]any {
	h.t.Helper()
	for _, n := range h.apiJSON("GET", path, nil)[key].([]any) {
		if m := n.(map[string]any); m["id"] == id {
			return m
		}
	}
	return nil
}

// The measure tools through `ot mcp --decrypt` (PR #78 review): reads give
// plaintext titles, units and notes; creates and readings with a note reach
// the server sealed for their own ids.
func TestMCPBridgeDecryptsMeasures(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	h.enableAgentWrites()
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	h.putExact("measure", "meas0001", map[string]any{"title": h.seal(dek, "measure", "meas0001", "title", "Body weight"),
		"unit": h.seal(dek, "measure", "meas0001", "unit", "kg"), "kind": "read", "format": "number", "places": 1, "direction": "down",
		"created_at": 1, "deleted_at": nil})
	h.putExact("goal_metric_entry", "read0001", map[string]any{"goal_id": "", "measure_id": "meas0001", "date": "2026-12-01", "value": 82.4,
		"mode": "", "note": h.seal(dek, "goal_metric_entry", "read0001", "note", "after the holidays"), "created_at": 2, "deleted_at": nil})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	h.reqMu.Lock()
	h.bodies = nil
	h.reqMu.Unlock()

	code, lines, errb := h.bridge([]string{"--decrypt"},
		toolCall("list_measures", map[string]any{}),
		toolCall("get_measure", map[string]any{"id": "meas0001"}),
		toolCall("create_measure", map[string]any{"title": "Savings", "unit": "£", "kind": "counted"}),
		toolCall("record_measure", map[string]any{"id": "meas0001", "value": "81.9", "date": "2026-12-02", "note": "new scales"}),
	)
	if code != 0 || len(lines) != 4 {
		t.Fatalf("bridge: %d %d lines %s", code, len(lines), errb)
	}
	reads, _ := json.Marshal(lines[:2])
	if bytes.Contains(reads, []byte(e2ee.Placeholder)) || bytes.Contains(reads, []byte("enc:v1:")) {
		t.Fatalf("placeholder or ciphertext left: %s", reads)
	}
	for _, want := range []string{"Body weight", "after the holidays"} {
		if !bytes.Contains(reads, []byte(want)) {
			t.Fatalf("%q not decrypted: %s", want, reads)
		}
	}
	created := structured(t, lines[2])["results"].([]any)[0].(map[string]any)["id"].(string)
	m := h.rowOf("/api/v1/measures?rows=1", "measures", created)
	if pt, err := crypt.Open(dek, "measure", created, "title", m["title"].(string)); err != nil || pt != "Savings" {
		t.Fatalf("create_measure title: %q %v", pt, err)
	}
	reading := structured(t, lines[3])["results"].([]any)[0].(map[string]any)["id"].(string)
	r := h.rowOf("/api/v1/goal_metric_entries", "goal_metric_entries", reading)
	if pt, err := crypt.Open(dek, "goal_metric_entry", reading, "note", r["note"].(string)); err != nil || pt != "new scales" {
		t.Fatalf("record_measure note: %q %v", pt, err)
	}
	h.reqMu.Lock()
	sent := strings.ToLower(strings.Join(h.bodies, "\n"))
	h.reqMu.Unlock()
	for _, leak := range []string{"savings", "new scales"} {
		if strings.Contains(sent, leak) {
			t.Fatalf("the server received %q", leak)
		}
	}
}
