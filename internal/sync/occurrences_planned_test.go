package sync

import (
	"maps"
	"testing"
)

// PR 193 review: an undated complete on a series with no free day left acts on today's open planned check-in.
func TestPlanActOnUndatedEndedSeries(t *testing.T) {
	const today = "2026-10-15"
	row := Entity{"id": JSONOf("s"), "recurrence": JSONOf("every day until 2026-10-15"), "due": JSONOf(map[string]string{"date": today}), "habit": JSONOf(true), "completed_at": JSONOf(nil), "deleted_at": JSONOf(nil)}
	rec := Entity{"id": JSONOf(OccurrenceID("s", today)), "series_id": JSONOf("s"), "occurrence_date": JSONOf(today), "due": JSONOf(map[string]string{"date": today}), "completed_at": JSONOf(nil), "deleted_at": JSONOf(nil), "plan_goal_id": JSONOf("goal")}
	for _, kind := range []string{"complete", "skip"} {
		plan, err := PlanActOn("s", row, "", OccurrenceAction{Kind: kind}, []Entity{row, rec}, 1000, today)
		if err != nil {
			t.Fatalf("%s: %v", kind, err)
		}
		if plan.RecordID != OccurrenceID("s", today) || !plan.Existed {
			t.Errorf("%s: %+v", kind, plan)
		}
	}
}

// PR 192 review: repair leaves a series open while its last day is an open planned
// check-in, so the check-in can still be logged; once it is done, repair completes it.
func TestPlanRepairKeepsOpenPlannedCheckIn(t *testing.T) {
	const today = "2026-10-15"
	row := Entity{"id": JSONOf("s"), "recurrence": JSONOf("every day until 2026-10-15"), "due": JSONOf(map[string]string{"date": today}), "habit": JSONOf(true), "completed_at": JSONOf(nil), "deleted_at": JSONOf(nil)}
	rec := Entity{"id": JSONOf(OccurrenceID("s", today)), "series_id": JSONOf("s"), "occurrence_date": JSONOf(today), "due": JSONOf(map[string]string{"date": today}), "completed_at": JSONOf(nil), "deleted_at": JSONOf(nil), "plan_goal_id": JSONOf("goal")}
	patch, err := PlanRepair("s", row, []Entity{row, rec}, today, 1000)
	if err != nil {
		t.Fatal(err)
	}
	if _, done := patch["completed_at"]; done {
		t.Fatalf("repair completed the series: %v", patch)
	}
	maps.Copy(row, patch)
	if _, err := PlanActOn("s", row, "", OccurrenceAction{Kind: "complete"}, []Entity{row, rec}, 1000, today); err != nil {
		t.Fatalf("log after repair: %v", err)
	}
	rec["completed_at"] = JSONOf(1000)
	patch, err = PlanRepair("s", row, []Entity{row, rec}, today, 2000)
	if err != nil {
		t.Fatal(err)
	}
	if _, done := patch["completed_at"]; !done {
		t.Fatalf("repair left a finished series open: %v", patch)
	}
}
