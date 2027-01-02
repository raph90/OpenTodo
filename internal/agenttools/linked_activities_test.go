package agenttools

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

func TestActivityCorrectionUndoWinsOverDelayedMove(t *testing.T) {
	f := activityFixture(t)
	c := agent("u1")
	f.mustCall(c, "log_activity", map[string]any{"id": "chores", "amount": 3})
	clear := f.mustCall(c, "log_activity", map[string]any{"id": "chores", "set_total": 0})
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		if row.String("series_id") == "chores" {
			f.put("u1", "habit_tally", "late", map[string]any{"series_id": "chores", "date": "2026-10-11",
				"device": "phone:log:late", "count": 3, "log_origin": row.String("id"), "log_revision": 1})
			f.mustCall(c, "undo_write", map[string]any{"write_id": clear["write_id"], "confirm": true})
			list := f.mustCall(c, "list_activities", nil)["activities"].([]map[string]any)
			if list[1]["today"] != 3.0 {
				t.Fatalf("undo lost the original day: %v", list)
			}
			return
		}
	}
	t.Fatal("missing activity entry")
}

func TestLinkedActivityLateMove(t *testing.T) {
	f := activityFixture(t)
	f.put("u1", "effect", ids.NameID("activity-activity", "chores:takeaway"), map[string]any{
		"source_kind": "activity", "source_id": "chores", "target_kind": "activity", "target_id": "takeaway", "amount": 1, "activity_link": `{}`,
	})
	f.put("u1", "stat", "rate", map[string]any{"kind": "measured", "title": "Rate", "activity_id": "takeaway", "window_days": 1, "zero": 0, "hundred": 4})
	move := func(id, date string, revision int) {
		f.put("u1", "habit_tally", id, map[string]any{"series_id": "chores", "date": date, "device": "phone:log:" + id,
			"count": 2, "log_origin": "original", "log_revision": revision})
	}
	move("newer", "2026-10-11", 2)
	f.put("u1", "habit_tally", "newer", map[string]any{"deleted_at": 3})
	move("older", "2026-10-12", 1)
	list := f.mustCall(agent("u1"), "list_activities", nil)["activities"].([]map[string]any)
	if list[1]["today"] != 0.0 || list[2]["today"] != 0.0 {
		t.Errorf("removed log returned: %v", list)
	}
	if got := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "rate"})["level"]; got != nil {
		t.Errorf("removed log counted in stats: %v", got)
	}
}

func TestLinkedActivityTotals(t *testing.T) {
	f := activityFixture(t)
	link := func(source, target, config string, amount float64) {
		f.put("u1", "effect", ids.NameID("activity-activity", source+":"+target), map[string]any{
			"source_kind": "activity", "source_id": source, "target_kind": "activity", "target_id": target, "amount": amount, "activity_link": config,
		})
	}
	link("chores", "takeaway", `{}`, 1)
	link("chores", "choc", `{"per":50}`, 4)
	log := func(id, field string, value float64) float64 {
		item := f.mustCall(agent("u1"), "log_activity", map[string]any{"id": id, field: value})["results"].([]map[string]any)[0]
		return item["total"].(float64)
	}
	log("chores", "amount", 150)
	log("chores", "amount", 50)
	check := func(choc, takeaway float64) {
		t.Helper()
		list := f.mustCall(agent("u1"), "list_activities", nil)["activities"].([]map[string]any)
		if list[0]["today"] != choc || list[2]["today"] != takeaway {
			t.Fatalf("wrong linked totals: %v", list)
		}
	}
	check(41, 2)
	f.put("u1", "stat", "rate", map[string]any{"kind": "measured", "title": "Rate", "activity_id": "takeaway", "window_days": 1, "zero": 0, "hundred": 4})
	if got := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "rate"})["level"]; got != 50.0 {
		t.Fatalf("linked reading = %v", got)
	}
	rest, err := f.reg.ActivitiesRoute(t.Context(), "u1", []byte(`{}`))
	if err != nil || rest["activities"].([]map[string]any)[2]["today"] != 2.0 {
		t.Fatalf("REST activities = %v, %v", rest, err)
	}
	if total := log("takeaway", "set_total", 3); total != 3 {
		t.Fatalf("set total = %v", total)
	}
	check(41, 3)
	log("takeaway", "set_total", 0)
	check(41, 2)
	link("takeaway", "chores", `{}`, 1)
	check(41, 0)
	if list := f.mustCall(agent("u2"), "list_activities", nil)["activities"].([]map[string]any); len(list) != 0 {
		t.Fatalf("another user sees %v", list)
	}
}

// PR 209 review: a linked log takes its source log's time, so it is listed newest first.
func TestLinkedLogsListedNewestFirst(t *testing.T) {
	f := activityFixture(t)
	f.put("u1", "effect", ids.NameID("activity-activity", "chores:takeaway"), map[string]any{
		"source_kind": "activity", "source_id": "chores", "target_kind": "activity", "target_id": "takeaway", "amount": 1, "activity_link": `{}`,
	})
	f.put("u1", "habit_tally", "direct", map[string]any{"series_id": "takeaway", "date": "2026-10-12", "device": "phone:log:direct", "count": 1, "created_at": 100})
	f.put("u1", "habit_tally", "later", map[string]any{"series_id": "chores", "date": "2026-10-12", "device": "phone:log:later", "count": 1, "created_at": 200})
	logs := f.mustCall(agent("u1"), "list_activity_logs", map[string]any{"id": "takeaway", "from": "2026-10-12", "to": "2026-10-12"})["logs"].([]map[string]any)
	if len(logs) != 2 || logs[0]["from_activity"] == nil || logs[0]["created_at"] == nil {
		t.Fatalf("logs = %v", logs)
	}
}
