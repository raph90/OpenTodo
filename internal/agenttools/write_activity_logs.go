package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// An activity's logs, one by one (OpenSpec change mcp-tracking-writes): read,
// corrected and removed as the History of its page does.

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("update_activity_log", "Correct an activity's log",
			"Change one log's amount (above zero) or note (see list_activity_logs); the day's total and every effect follow. A log another activity writes is refused.",
			object([]string{"id"}, map[string]any{
				"id":     map[string]any{"type": "string", "description": "Log id."},
				"amount": map[string]any{"type": "number", "exclusiveMinimum": 0},
				"note":   map[string]any{"type": "string", "maxLength": 2000},
			}), false, true, []string{"note"}, false)
	}, plan: (*Registry).planUpdateActivityLog})
	register(tool{def: func(Caller) Definition {
		return writeDef("remove_activity_log", "Remove an activity's log",
			"Remove one log (see list_activity_logs). A log another activity writes is refused. Undo with undo_write.",
			object([]string{"id"}, map[string]any{"id": map[string]any{"type": "string", "description": "Log id."}}), true, true, nil, false)
	}, plan: (*Registry).planRemoveActivityLog})
}

func (r *Registry) listActivityLogs(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "id", "from", "to", "timezone"); err != nil {
		return nil, err
	}
	id, err := a.str("id")
	if err != nil {
		return nil, err
	}
	today, _, err := r.habitToday(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	to, err := a.date("to")
	if err != nil {
		return nil, err
	}
	if to == "" {
		to = today
	}
	from, err := a.date("from")
	if err != nil {
		return nil, err
	}
	if from == "" {
		day, _ := time.Parse(time.DateOnly, to)
		from = day.AddDate(0, 0, -29).Format(time.DateOnly)
	}
	if from > to {
		return nil, argErr("from: must not be after to")
	}
	d, err := r.loadActivities(ctx, userID)
	if err != nil {
		return nil, err
	}
	t, err := d.resolveActivity(Caller{UserID: userID}, id, "")
	if err != nil {
		return nil, err
	}
	rows := habits.EffectiveTallies(d.snap.tasks, d.effects, d.tallies)
	series := map[string]string{}
	created := map[string]json.RawMessage{}
	for _, x := range d.tallies {
		series[x.String("id")] = x.String("series_id")
		created[x.String("id")] = x["created_at"]
	}
	var logs []opsync.Entity
	for _, x := range rows {
		if x.String("series_id") == id && x.Number("count") > 0 && x.String("date") >= from && x.String("date") <= to && !x.Deleted() {
			// A linked log has no time of its own: it takes its source log's, so it sorts newest first too.
			if src := x.String("linked_source"); src != "" && x["created_at"] == nil {
				x = maps.Clone(x)
				x["created_at"] = created[src]
			}
			logs = append(logs, x)
		}
	}
	sort.SliceStable(logs, func(i, j int) bool {
		if a, b := logs[i].String("date"), logs[j].String("date"); a != b {
			return a > b
		}
		return logs[i].Number("created_at") > logs[j].Number("created_at")
	})
	// Newest first, at most MaxItems: a long history says it was cut (mcp-server design D3).
	truncated := len(logs) > MaxItems
	if truncated {
		logs = logs[:MaxItems]
	}
	out := []map[string]any{}
	for _, x := range logs {
		row := map[string]any{"id": x.String("id"), "date": x.String("date"), "amount": x.Number("count"),
			"untrusted_text": map[string]any{"note": habitText(x, "note")}}
		// The id a log keeps through moves, which link_activities' choices name it by (PR 217 review).
		if x.String("linked_source") == "" {
			row["log_id"] = habits.LinkLogID(x)
		}
		// An encrypted note travels sealed, for `ot mcp --decrypt` to open: no
		// REST collection serves a log's row (mcp-tracking-writes, PR 209 review).
		if n := x.String("note"); e2ee.IsCiphertext(n) {
			row["encrypted_note"] = n
		}
		if c := x.Number("created_at"); c > 0 {
			row["created_at"] = time.UnixMilli(int64(c)).UTC().Format(time.RFC3339)
		}
		if src := x.String("linked_source"); src != "" {
			from := series[src]
			row["from_activity"] = map[string]any{"id": from, "untrusted_text": map[string]any{"title": habitText(d.snap.task(from), "title")}}
		}
		out = append(out, row)
	}
	res := map[string]any{"id": id, "untrusted_text": map[string]any{"title": habitText(t, "title"), "unit": habitText(t, "habit_unit")},
		"from": from, "to": to, "logs": out, "server_time": r.serverTime()}
	if truncated {
		res["truncated"] = true
	}
	return res, nil
}

// activityLog finds a log the History lets one change: the winning version of a live log of an open activity.
func (d *activityData) activityLog(c Caller, id string) (opsync.Entity, opsync.Entity, error) {
	for _, x := range habits.EffectiveTallies(d.snap.tasks, d.effects, d.tallies) {
		if x.String("id") != id {
			continue
		}
		if src := x.String("linked_source"); src != "" {
			for _, s := range d.tallies {
				if s.String("id") == src {
					return nil, nil, toolErr("invalid_input", "id: this log is written by the activity "+habitText(d.snap.task(s.String("series_id")), "title")+
						" ("+s.String("series_id")+"); change its log there; nothing was changed")
				}
			}
			break
		}
		if x.Deleted() || x.String("date") == "" || x.Number("count") <= 0 {
			break
		}
		t, err := d.resolveActivity(c, x.String("series_id"), "")
		if err != nil {
			return nil, nil, err
		}
		return x, t, nil
	}
	return nil, nil, notFound("activity log", []string{id})
}

func (r *Registry) planUpdateActivityLog(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "id", "amount", "note"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	d.apply(overlay)
	row, t, err := d.activityLog(c, id)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if v, has := a["amount"]; has {
		var n float64
		if strings.TrimSpace(string(v)) == "null" || json.Unmarshal(v, &n) != nil || math.IsInf(n, 0) || math.IsNaN(n) || n <= 0 {
			return Plan{}, argErr("amount: must be a number above zero")
		}
		if n != row.Number("count") {
			// A new revision wins over a copy of this log another device still holds (offline-actions).
			patch["count"], patch["log_revision"] = raw(n), raw(max(float64(stamp()), row.Number("log_revision")+1))
		}
	}
	if a.present("note") {
		note, _, err := a.contentText(c, "note", false, 2000)
		if err != nil {
			return Plan{}, err
		}
		if note = strings.TrimSpace(note); note != row.String("note") {
			patch["note"] = raw(note)
		}
	}
	item := map[string]any{"id": id, "activity_id": t.String("id"), "date": row.String("date"), "status": "updated"}
	if len(patch) == 0 {
		item["status"] = "unchanged"
		return Plan{Result: result("update_activity_log", []map[string]any{item}, 0)}, nil
	}
	cs := ChangeSet{{Entity: "habit_tally", EntityID: id, Patch: patch, Base: base(row, patch)}}
	return Plan{Changes: cs, Count: 1, Result: result("update_activity_log", []map[string]any{item}, 1)}, nil
}

func (r *Registry) planRemoveActivityLog(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	d.apply(overlay)
	row, t, err := d.activityLog(c, id)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	maps.Copy(patch, retractServing(row))
	cs := ChangeSet{{Entity: "habit_tally", EntityID: id, Patch: patch, Base: base(row, patch)}}
	item := map[string]any{"id": id, "activity_id": t.String("id"), "date": row.String("date"), "status": "removed"}
	return Plan{Changes: cs, Count: 1, Result: result("remove_activity_log", []map[string]any{item}, 1)}, nil
}
