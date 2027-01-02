package habits

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestActivityLinkHistory(t *testing.T) {
	const date = "2026-12-15"
	activity := func(id string) opsync.Entity {
		return entity(map[string]any{"id": id, "habit": true, "habit_activity": true})
	}
	tasks := []opsync.Entity{activity("cake"), activity("sugar")}
	row := func(id, series, device string, count int) opsync.Entity {
		return entity(map[string]any{"id": id, "series_id": series, "device": device, "count": count, "date": date})
	}
	cake := row("c", "cake", "phone:log:c", 150)
	sugar := row("s", "sugar", "phone:log:s", 3)
	old := row("old", "cake", "phone", 500)
	link := entity(map[string]any{"id": ids.NameID("activity-activity", "cake:sugar"), "source_kind": "activity", "source_id": "cake",
		"target_kind": "activity", "target_id": "sugar", "amount": 1, "activity_link": `{}`})
	read := func(rows ...opsync.Entity) map[string]float64 {
		return ActivityTotals("sugar", EffectiveTallies(tasks, []opsync.Entity{link, link}, rows))
	}
	if read(cake, old)[date] != 1 || read(cake, old, sugar)[date] != 3 {
		t.Fatal("unreviewed aggregate or overlap counted")
	}
	for _, config := range []string{`{"matches":[]}`, `{"matches":{"x":null}}`, `{"separate":[]}`, `{"separate":{"x":null}}`,
		`{"separate":{"x":[null]}}`, `{"matches":null}`, `{"per":null}`, `{"separate":{"x":"id"}}`} {
		link["activity_link"] = opsync.JSONOf(config)
		if read(cake)[date] != 0 {
			t.Errorf("accepted malformed link: %s", config)
		}
	}
	link["activity_link"] = opsync.JSONOf(`{"matches":{"c":"s"},"separate":{"old":["s"]}}`)
	if read(cake, old, sugar)[date] != 4 || read(cake)[date] != 0 {
		t.Fatal("match lost when target missing or counted twice")
	}
	link["activity_link"] = opsync.JSONOf(`{"per":50}`)
	moved := row("m", "cake", "phone:log:m", 50)
	moved["log_origin"], moved["log_revision"], moved["date"] = opsync.JSONOf("c"), opsync.JSONOf(2), opsync.JSONOf("2026-12-14")
	for _, logs := range [][]opsync.Entity{{cake, moved}, {moved, cake, moved}} {
		if got := read(logs...); len(got) != 1 || got["2026-12-14"] != 1 {
			t.Fatalf("move replay: %v", got)
		}
	}
	moved["deleted_at"] = opsync.JSONOf(3)
	older := row("older", "cake", "phone:log:older", 100)
	older["log_origin"], older["log_revision"] = opsync.JSONOf("c"), opsync.JSONOf(1)
	for _, logs := range [][]opsync.Entity{{older, moved}, {moved, older}} {
		if len(read(logs...)) != 0 || len(EffectiveTallies(tasks, nil, logs)) != 0 {
			t.Fatal("older offline move revived a removed entry")
		}
	}
	tasks[0]["project_id"] = opsync.JSONOf("shared")
	if read(cake)[date] != 0 {
		t.Fatal("a shared activity contributed")
	}
}
