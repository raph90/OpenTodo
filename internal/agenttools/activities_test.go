package agenttools

import (
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
)

// Activities for assistants (OpenSpec change activities, D7).
func activityFixture(t *testing.T) *fixture {
	f := newFixture(t)
	f.task("u1", "choc", "Chocolate", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "g", "habit_step": 20, "position": 1})
	f.task("u1", "chores", "Chores", map[string]any{"habit": true, "habit_activity": true, "position": 2})
	f.task("u1", "takeaway", "Takeaway", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1, "position": 3})
	f.put("u1", "measure", "spend", map[string]any{"title": "Takeaway spend", "unit": "£", "kind": "counted", "created_at": 1})
	f.put("u1", "measure", "weight", map[string]any{"title": "Weight", "unit": "kg", "kind": "read", "created_at": 1})
	f.put("u1", "effect", "e1", map[string]any{"source_kind": "activity", "source_id": "takeaway", "target_kind": "measure", "target_id": "spend", "amount": 14, "created_at": 1})
	f.put("u1", "habit_tally", habits.TallyID("choc", "2026-10-12", "phone"), map[string]any{"series_id": "choc", "date": "2026-10-12", "device": "phone", "count": 25})
	return f
}

func TestListActivities(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "gym", "Gym", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	list := f.mustCall(agent("u1"), "list_activities", nil)["activities"].([]map[string]any)
	if len(list) != 3 || list[0]["id"] != "choc" || list[0]["today"] != 25.0 || list[0]["serving"] != 20.0 || untrusted(list[0])["unit"] != "g" {
		t.Fatalf("activities = %v", list)
	}
	eff := list[2]["effects"].([]map[string]any)
	if len(eff) != 1 || eff[0]["amount"] != 14.0 || untrusted(eff[0])["title"] != "Takeaway spend" {
		t.Fatalf("effects = %v", eff)
	}
	if list := f.mustCall(agent("u2"), "list_activities", nil)["activities"].([]map[string]any); len(list) != 0 {
		t.Fatalf("u2 sees %v", list)
	}
}

func TestLogActivity(t *testing.T) {
	f := activityFixture(t)
	// By name: one usual serving of Takeaway, as the assistant.
	item := f.mustCall(agent("u1"), "log_activity", map[string]any{"name": "takeaway"})["results"].([]map[string]any)[0]
	if item["id"] != "takeaway" || item["total"] != 1.0 || item["date"] != "2026-10-12" {
		t.Fatalf("logged = %v", item)
	}
	item = f.mustCall(agent("u1"), "log_activity", map[string]any{"name": "choc", "amount": 45})["results"].([]map[string]any)[0]
	if item["total"] != 70.0 {
		t.Fatalf("chocolate total = %v", item)
	}
	item = f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "choc", "set_total": 30})["results"].([]map[string]any)[0]
	if item["total"] != 30.0 {
		t.Fatalf("set total = %v", item)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"name": "ch"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "Chocolate, Chores") {
		t.Fatalf("ambiguous = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"name": "pizza"}); toolCode(err) != "not_found" {
		t.Fatalf("unknown = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "choc", "date": "2026-10-13"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "after today") {
		t.Fatalf("future = %v", err)
	}
	// A null total is refused, never read as zero (PR #78 review); 0 itself clears the day.
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "choc", "set_total": nil}); !isArgErr(err) {
		t.Fatalf("null set_total = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "choc", "amount": 0}); !isArgErr(err) {
		t.Fatalf("zero = %v", err)
	}
	enc := agent("u1")
	enc.Encrypted = true
	if _, err := f.call(enc, "log_activity", map[string]any{"name": "choc"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "log by id") {
		t.Fatalf("encrypted by name = %v", err)
	}
	// A habit is not an activity.
	f.task("u1", "gym", "Gym", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "gym"}); toolCode(err) != "not_found" {
		t.Fatalf("habit = %v", err)
	}
}

func TestCreateActivity(t *testing.T) {
	f := activityFixture(t)
	item := f.mustCall(agent("u1"), "create_activity", map[string]any{"title": "Coffee", "serving": 1,
		"effects": []map[string]any{{"target_kind": "measure", "target_id": "spend", "amount": 3}}})["results"].([]map[string]any)[0]
	id := item["id"].(string)
	list := f.mustCall(agent("u1"), "list_activities", nil)["activities"].([]map[string]any)
	var found map[string]any
	for _, a := range list {
		if a["id"] == id {
			found = a
		}
	}
	if found == nil || len(found["effects"].([]map[string]any)) != 1 {
		t.Fatalf("created = %v in %v", item, list)
	}
	if _, err := f.call(agent("u1"), "create_activity", map[string]any{"title": "Run", "effects": []map[string]any{{"target_kind": "measure", "target_id": "weight", "amount": 1}}}); !isArgErr(err) {
		t.Fatalf("read measure = %v", err)
	}
	if _, err := f.call(agent("u1"), "create_activity", map[string]any{"title": "Run", "serving": 0}); !isArgErr(err) {
		t.Fatalf("zero serving = %v", err)
	}
}
