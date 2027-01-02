package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
)

// The activity tools through `ot mcp --decrypt` (activities D7): list_activities
// gives plaintext names, units and effect targets; create_activity reaches the
// server sealed for its own id, the unit as habit_unit.
func TestMCPBridgeDecryptsActivities(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	h.enableAgentWrites()
	dek := seqBytes(0x41, 32)
	h.encrypted(1, dek)
	h.putExact("tracker_section", "food0001", map[string]any{"name": h.seal(dek, "tracker_section", "food0001", "name", "Snacks"), "tab": "activities"})
	h.putExact("stat", "rate0001", map[string]any{"title": h.seal(dek, "stat", "rate0001", "title", "Rate"), "kind": "measured", "activity_id": "act00001", "zero": 0, "hundred": 10})
	h.putExact("task", "act00001", map[string]any{"title": h.seal(dek, "task", "act00001", "title", "Chocolate"),
		"habit_unit": h.seal(dek, "task", "act00001", "habit_unit", "grams"), "habit": true, "habit_activity": true, "habit_step": 20,
		"labels": []string{}, "created_at": 1, "deleted_at": nil})
	h.putExact("measure", "meas0002", map[string]any{"title": h.seal(dek, "measure", "meas0002", "title", "Treat spend"),
		"unit": "", "kind": "counted", "format": "number", "places": 0, "direction": "down", "created_at": 1, "deleted_at": nil})
	h.putExact("effect", "eff00001", map[string]any{"source_kind": "activity", "source_id": "act00001", "target_kind": "measure",
		"target_id": "meas0002", "amount": 2, "position": 1, "created_at": 1, "deleted_at": nil})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	h.reqMu.Lock()
	h.bodies = nil
	h.reqMu.Unlock()

	code, lines, errb := h.bridge([]string{"--decrypt"},
		toolCall("list_activities", map[string]any{}),
		toolCall("create_activity", map[string]any{"title": "Biscuits", "unit": "pieces", "serving": 2}),
		toolCall("log_activity", map[string]any{"id": "act00001", "amount": 5}),
		toolCall("stat_summary", map[string]any{"id": "rate0001"}),
	)
	if code != 0 || len(lines) != 4 {
		t.Fatalf("bridge: %d %d lines %s", code, len(lines), errb)
	}
	reads, _ := json.Marshal([]any{lines[0], lines[2], lines[3]})
	if structured(t, lines[3])["untrusted_text"].(map[string]any)["unit"] != "grams" {
		t.Fatal("missing activity unit in stat summary")
	}
	if bytes.Contains(reads, []byte(e2ee.Placeholder)) || bytes.Contains(reads, []byte("enc:v1:")) {
		t.Fatalf("placeholder or ciphertext left: %s", reads)
	}
	for _, want := range []string{"Chocolate", "grams", "Treat spend", "Snacks"} {
		if !bytes.Contains(reads, []byte(want)) {
			t.Fatalf("%q not decrypted: %s", want, reads)
		}
	}
	created := structured(t, lines[1])["results"].([]any)[0].(map[string]any)["id"].(string)
	row := h.rowOf("/api/v1/tasks", "tasks", created)
	if pt, err := crypt.Open(dek, "task", created, "title", row["title"].(string)); err != nil || pt != "Biscuits" {
		t.Fatalf("create_activity title: %q %v", pt, err)
	}
	if pt, err := crypt.Open(dek, "task", created, "habit_unit", row["habit_unit"].(string)); err != nil || pt != "pieces" {
		t.Fatalf("create_activity unit: %q %v", pt, err)
	}
	h.reqMu.Lock()
	sent := strings.ToLower(strings.Join(h.bodies, "\n"))
	h.reqMu.Unlock()
	for _, leak := range []string{"biscuits", "pieces"} {
		if strings.Contains(sent, leak) {
			t.Fatalf("the server received %q", leak)
		}
	}
}
