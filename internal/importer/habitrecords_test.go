package importer

import (
	"context"
	"testing"
)

// An own export's habit tallies and instances come back with their habit (fork: habit-times
// follow-ups, #42 C3): before, the importer dropped both lists.
func TestRoundTripKeepsHabitRecords(t *testing.T) {
	h := newHarness(t)
	file := `{"format":"opentodo-export","version":1,"userId":"exporter",
		"tasks":[{"id":"h1","title":"Water","project_id":null,"priority":4,"labels":[],"position":1,"created_at":1,"completed_at":null,"deleted_at":null,"habit":true,"recurrence":"every day","due":{"date":"2026-12-14","time":null}}],
		"habit_tallies":[{"id":"tally1","series_id":"h1","date":"2026-12-14","device":"laptop","count":2,"created_at":1,"deleted_at":null}],
		"habit_instances":[{"id":"inst1","series_id":"h1","date":"2026-12-14","time":"09:00","moved_to":"10:00","outcome":"done","completed_at":5,"created_at":1,"deleted_at":null},
			{"id":"inst2","series_id":"missing","date":"2026-12-14","time":"13:00","moved_to":null,"outcome":"open","completed_at":null,"created_at":1,"deleted_at":null}]}`
	job := h.run(file, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	ctx := context.Background()
	tally, err := h.sync.Get(ctx, h.uid, "habit_tally", "tally1")
	if err != nil || string(tally["count"]) != "2" || tally.String("device") != "laptop" {
		t.Fatalf("tally = %v, %v", tally, err)
	}
	inst, err := h.sync.Get(ctx, h.uid, "habit_instance", "inst1")
	if err != nil || inst.String("outcome") != "done" || inst.String("moved_to") != "10:00" {
		t.Fatalf("instance = %v, %v", inst, err)
	}
	// A record whose habit is neither in the file nor the account is reported, never written.
	if list, _ := h.sync.List(ctx, h.uid, "habit_instance", true); len(list) != 1 {
		t.Fatalf("instances = %d, want 1", len(list))
	}
}
