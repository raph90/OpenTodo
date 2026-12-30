package sync

import "testing"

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
