package sync

import (
	"encoding/json"
	"testing"
)

// TestPlanActOnPlannedRecord (fork change goal-plans D2): an open check-in on a
// goal's plan can be acted on even when it made the series stand past its day,
// as in the web's seriesPlan.planActOn.
func TestPlanActOnPlannedRecord(t *testing.T) {
	raw := func(v string) json.RawMessage { return json.RawMessage(v) }
	series := Entity{"id": raw(`"s1"`), "title": raw(`"Gym"`), "recurrence": raw(`"every monday"`), "habit": raw(`true`), "due": raw(`{"date":"2026-10-12"}`), "completed_at": raw(`null`), "deleted_at": raw(`null`)}
	id := OccurrenceID("s1", "2026-10-12")
	record := Entity{"id": raw(`"` + id + `"`), "title": raw(`"Gym"`), "series_id": raw(`"s1"`), "occurrence_date": raw(`"2026-10-12"`), "due": raw(`{"date":"2026-10-12"}`), "completed_at": raw(`null`), "deleted_at": raw(`null`)}
	tasks := []Entity{series, record}
	if _, err := PlanActOn("s1", series, "2026-10-12", OccurrenceAction{Kind: "complete"}, tasks, 200, "2026-10-12"); err == nil {
		t.Fatal("an untagged exception record should still be refused")
	}
	record["plan_goal_id"] = raw(`"g1"`)
	plan, err := PlanActOn("s1", series, "2026-10-12", OccurrenceAction{Kind: "complete"}, tasks, 200, "2026-10-12")
	if err != nil {
		t.Fatal(err)
	}
	if !plan.Existed || plan.RecordID != id {
		t.Fatalf("plan = %+v", plan)
	}
}
