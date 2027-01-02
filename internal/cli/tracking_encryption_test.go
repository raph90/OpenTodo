package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The tracking writes through `ot mcp --decrypt` (mcp-tracking-writes, PR 209
// review): log_activity's note is sealed for the log it creates, the update
// tools' content for the row they change, and list_effects and
// list_activity_logs come back in plain text.
func TestMCPBridgeTrackingWrites(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	h.enableAgentWrites()
	dek := seqBytes(0x41, 32)
	h.encrypted(1, dek)
	today := time.Now().UTC().Format("2006-01-02")
	h.putExact("task", "act00001", map[string]any{"title": h.seal(dek, "task", "act00001", "title", "Chocolate"),
		"habit_unit": h.seal(dek, "task", "act00001", "habit_unit", "grams"), "habit": true, "habit_activity": true, "habit_step": 20,
		"labels": []string{}, "created_at": 1, "deleted_at": nil})
	h.putExact("measure", "meas0002", map[string]any{"title": h.seal(dek, "measure", "meas0002", "title", "Treat spend"),
		"unit": "", "kind": "counted", "format": "number", "places": 0, "direction": "down", "created_at": 1, "deleted_at": nil})
	h.putExact("stat", "nutr0001", map[string]any{"title": h.seal(dek, "stat", "nutr0001", "title", "Nutrition"), "kind": "effort", "baseline": 50, "lasts": "weeks", "created_at": 1})
	h.putExact("effect", "eff00001", map[string]any{"source_kind": "activity", "source_id": "act00001", "target_kind": "measure",
		"target_id": "meas0002", "amount": 2, "position": 1, "created_at": 1, "deleted_at": nil})
	h.putExact("effect", "eff00002", map[string]any{"source_kind": "activity", "source_id": "act00001", "target_kind": "stat",
		"target_id": "nutr0001", "amount": -3, "trigger": "", "position": 2, "created_at": 1, "deleted_at": nil})
	h.putExact("goal_metric_entry", "read0001", map[string]any{"goal_id": "", "measure_id": "meas0002", "date": today, "value": 4,
		"mode": "", "note": "", "created_at": 2, "deleted_at": nil})
	h.putExact("habit_tally", "tall0001", map[string]any{"series_id": "act00001", "date": today, "device": "seed:log:one", "count": 20,
		"note": h.seal(dek, "habit_tally", "tall0001", "note", "dark, after lunch"), "created_at": 2, "deleted_at": nil})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	h.reqMu.Lock()
	h.bodies = nil
	h.reqMu.Unlock()

	code, lines, errb := h.bridge([]string{"--decrypt"},
		// An id in capitals: the server keeps it lowercased, so the note is sealed for that (PR 209 review).
		toolCall("log_activity", map[string]any{"id": "act00001", "amount": 5, "note": "salmon at the salad bar", "log_id": "0B6F1E2A-3C4D-4E5F-8A9B-0C1D2E3F4A5B"}),
		toolCall("update_measure", map[string]any{"id": "meas0002", "title": "Sweets spend", "unit": "pounds"}),
		toolCall("update_measure_reading", map[string]any{"id": " read0001 ", "note": "birthday cake"}), // PR 209 review: a padded id
		toolCall("update_activity_log", map[string]any{"id": " tall0001", "note": "milk, after lunch"}),
		toolCall("list_activity_logs", map[string]any{"id": "act00001"}),
		toolCall("list_effects", map[string]any{}),
		// PR 209 review: an empty note is left out, not sent as plain text.
		toolCall("log_activity", map[string]any{"id": "act00001", "amount": 2, "note": ""}),
	)
	if code != 0 || len(lines) != 7 {
		t.Fatalf("bridge: %d %d lines %s", code, len(lines), errb)
	}
	for i, l := range append(lines[:4:4], lines[6]) {
		if structured(t, l)["results"] == nil {
			t.Fatalf("write %d refused: %v", i, l)
		}
	}
	reads, _ := json.Marshal([]any{lines[4], lines[5]})
	if bytes.Contains(reads, []byte(e2ee.Placeholder)) || bytes.Contains(reads, []byte("enc:v1:")) {
		t.Fatalf("placeholder or ciphertext left: %s", reads)
	}
	// The new log's note opens in the list: it was sealed for the log's own id.
	for _, want := range []string{"salmon at the salad bar", "milk, after lunch", "Chocolate", "grams", "Sweets spend", "Nutrition"} {
		if !bytes.Contains(reads, []byte(want)) {
			t.Fatalf("%q not decrypted: %s", want, reads)
		}
	}
	m := h.rowOf("/api/v1/measures?rows=1", "measures", "meas0002")
	if pt, err := crypt.Open(dek, "measure", "meas0002", "unit", m["unit"].(string)); err != nil || pt != "pounds" {
		t.Fatalf("update_measure unit: %q %v", pt, err)
	}
	r := h.rowOf("/api/v1/goal_metric_entries", "goal_metric_entries", "read0001")
	if pt, err := crypt.Open(dek, "goal_metric_entry", "read0001", "note", r["note"].(string)); err != nil || pt != "birthday cake" {
		t.Fatalf("update_measure_reading note: %q %v", pt, err)
	}
	h.reqMu.Lock()
	sent := strings.ToLower(strings.Join(h.bodies, "\n"))
	h.reqMu.Unlock()
	for _, leak := range []string{"salmon", "sweets", "pounds", "birthday", "milk"} {
		if strings.Contains(sent, leak) {
			t.Fatalf("the server received %q", leak)
		}
	}
	// PR 209 review: the trash tools' titles open, though the rows are in the Trash once the calls land.
	code, lines, errb = h.bridge([]string{"--decrypt"},
		toolCall("trash_stat", map[string]any{"id": "nutr0001"}),
		toolCall("trash_measure", map[string]any{"id": "meas0002"}),
		toolCall("trash_activity", map[string]any{"id": "act00001"}),
	)
	if code != 0 || len(lines) != 3 {
		t.Fatalf("trash bridge: %d %d lines %s", code, len(lines), errb)
	}
	for i, want := range []string{"Nutrition", "Sweets spend", "Chocolate"} {
		out, _ := json.Marshal(lines[i])
		if !bytes.Contains(out, []byte(want)) || bytes.Contains(out, []byte(e2ee.Placeholder)) || bytes.Contains(out, []byte("enc:v1:")) {
			t.Fatalf("trash reply %d: %s", i, out)
		}
	}
}

// PR 218 review: get_habit's activities inside a check-in open through the bridge: the
// activity's title and unit by its id, the log's sealed note by its log_id.
func TestMCPBridgeCheckInActivities(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	dek := seqBytes(0x41, 32)
	h.encrypted(1, dek)
	today := time.Now().UTC().Format("2006-01-02")
	h.putExact("task", "salad001", map[string]any{"title": h.seal(dek, "task", "salad001", "title", "Salad bar"), "habit": true,
		"recurrence": "every day", "due": map[string]any{"date": today}, "labels": []string{}, "created_at": 1, "deleted_at": nil})
	rec := opsync.OccurrenceID("salad001", today)
	h.putExact("task", rec, map[string]any{"title": h.seal(dek, "task", rec, "title", "Salad bar"), "series_id": "salad001",
		"occurrence_date": today, "due": map[string]any{"date": today}, "completed_at": 5, "labels": []string{}, "created_at": 5, "deleted_at": nil})
	h.putExact("task", "act00001", map[string]any{"title": h.seal(dek, "task", "act00001", "title", "Chocolate"),
		"habit_unit": h.seal(dek, "task", "act00001", "habit_unit", "grams"), "habit": true, "habit_activity": true, "habit_step": 20,
		"labels": []string{}, "created_at": 1, "deleted_at": nil})
	h.putExact("habit_tally", "tall0001", map[string]any{"series_id": "act00001", "date": today, "device": "seed:log:one", "count": 20, "checkin_id": rec,
		"note": h.seal(dek, "habit_tally", "tall0001", "note", "dark, after lunch"), "created_at": 6, "deleted_at": nil})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())

	code, lines, errb := h.bridge([]string{"--decrypt"}, toolCall("get_habit", map[string]any{"id": "salad001", "from": today, "to": today}))
	if code != 0 || len(lines) != 1 {
		t.Fatalf("bridge: %d %d lines %s", code, len(lines), errb)
	}
	out, _ := json.Marshal(lines[0])
	if bytes.Contains(out, []byte(e2ee.Placeholder)) || bytes.Contains(out, []byte("enc:v1:")) {
		t.Fatalf("placeholder or ciphertext left: %s", out)
	}
	for _, want := range []string{"Chocolate", "grams", "dark, after lunch"} {
		if !bytes.Contains(out, []byte(want)) {
			t.Fatalf("%q not decrypted: %s", want, out)
		}
	}
}
