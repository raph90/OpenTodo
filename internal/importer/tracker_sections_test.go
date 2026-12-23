package importer

import (
	"context"
	"testing"
)

// tracker-sections: an own export's Activities and Measures sections come back
// through ops with their ids, tabs, places and tombstones, so the activities and
// measures that name them keep their section.
func TestTrackerSectionsRoundTrip(t *testing.T) {
	h := newHarness(t)
	file := `{"format":"opentodo-export","version":1,"userId":"exporter",
		"tracker_sections":[{"id":"ts1","name":"Morning","tab":"activities","position":1,"created_at":1,"deleted_at":null},
			{"id":"ts2","name":"Body","tab":"measures","position":2,"created_at":1,"deleted_at":null},
			{"id":"ts3","name":"Old","tab":"activities","position":3,"created_at":1,"deleted_at":1761638400000}],
		"tasks":[{"id":"run","title":"Run","activity":true,"tracker_section_id":"ts1","created_at":1}]}`
	job := h.run(file, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	ctx := context.Background()
	ts1, err := h.sync.Get(ctx, h.uid, "tracker_section", "ts1")
	if err != nil || ts1 == nil || ts1.String("name") != "Morning" || ts1.String("tab") != "activities" {
		t.Fatalf("ts1 = %v, %v", ts1, err)
	}
	if ts2, _ := h.sync.Get(ctx, h.uid, "tracker_section", "ts2"); ts2 == nil || ts2.String("tab") != "measures" {
		t.Fatalf("ts2 = %v", ts2)
	}
	if ts3, _ := h.sync.Get(ctx, h.uid, "tracker_section", "ts3"); ts3 == nil || !ts3.Deleted() {
		t.Fatalf("ts3 tombstone = %v", ts3)
	}
	if run, _ := h.sync.Get(ctx, h.uid, "task", "run"); run == nil || run.String("tracker_section_id") != "ts1" {
		t.Fatalf("run = %v", run)
	}
}
