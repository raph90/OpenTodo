package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func (r *Registry) planLogHabit(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	p, err := r.planHabitDay(ctx, c, a, overlay)
	if err != nil || len(p.Changes) == 0 {
		return p, err
	}
	extra, err := r.linkedCompletions(ctx, c, p.Changes, a, overlay)
	p.Changes = append(p.Changes, extra...)
	return p, err
}

// SplitActivityLink copies only the caller's task link. The piece gets its own
// private effect, with the same ID the web app derives in taskActivityEdit.
func SplitActivityLink(uid, piece string, fields opsync.Entity, links []opsync.Entity) *Change {
	from, ok := opsync.DecodeSplitFrom(fields["split_from"])
	if !ok || fields.Bool("habit") {
		return nil
	}
	var target string
	for _, e := range links {
		if e.Deleted() || e.String("source_kind") != "task" || e.String("target_kind") != "activity" {
			continue
		}
		switch e.String("source_id") {
		case piece:
			return nil
		case from.Series:
			target = e.String("target_id")
		}
	}
	if target == "" {
		return nil
	}
	return &Change{Entity: "effect", EntityID: ids.NameID("task-activity", uid+":"+piece), Create: true, Patch: opsync.Entity{
		"source_kind": raw("task"), "source_id": raw(piece), "target_kind": raw("activity"), "target_id": raw(target),
		"created_at": fields["created_at"], "deleted_at": nullRaw,
	}}
}

// LinkedCompletions plans private activity entries alongside the caller's task writes.
// Never run it on the resulting changes: a reverse check-in must not echo the log.
func (r *Registry) LinkedCompletions(ctx context.Context, c Caller, cs ChangeSet) (ChangeSet, error) {
	return r.linkedCompletions(ctx, c, cs, nil, nil)
}

func (r *Registry) linkedCompletions(ctx context.Context, c Caller, cs ChangeSet, a args, overlay ChangeSet) (ChangeSet, error) {
	links, err := r.list(ctx, c.UserID, "effect", true)
	if err != nil {
		return nil, err
	}
	checked := map[string]bool{}
	retracted := map[string]bool{}
	var today string
	var d *activityData
	var extra ChangeSet
	for _, ch := range cs {
		if ch.Entity != "task" || !ch.Create {
			continue
		}
		if link := SplitActivityLink(c.UserID, ch.EntityID, ch.Patch, links); link != nil {
			extra = append(extra, *link)
		}
	}
	for _, e := range links {
		isTask := e.String("source_kind") == "task"
		if e.String("target_kind") != "activity" || (!isTask && e.String("source_kind") != "habit") {
			continue
		}
		if d == nil {
			today, _, err = r.habitToday(ctx, c.UserID, a)
			if err != nil {
				return nil, err
			}
			d, err = r.loadActivities(ctx, c.UserID)
			if err != nil {
				return nil, err
			}
			d.apply(overlay)
		}
		source, aid := e.String("source_id"), e.String("target_id")
		activity := d.snap.task(aid)
		for _, ch := range cs {
			if ch.Entity != "task" {
				continue
			}
			before := d.snap.task(ch.EntityID)
			after := merge(before, ch.Patch)
			if after.String("series_id") != source && ch.EntityID != source {
				continue
			}
			done := func(t opsync.Entity) bool {
				return !t.Deleted() && t.Number("completed_at") > 0 && !t.Bool("skipped") && !t.Bool("failed") && !t.Bool("slipped")
			}
			if done(before) == done(after) {
				continue
			}
			if done(after) && (e.Deleted() || !habits.IsOpenActivity(activity) || activity.String("project_id") != "") {
				continue
			}
			date := after.String("occurrence_date")
			if due := taskDue(after); !isTask && date == "" && due != nil {
				date = due.Date
			}
			if date == "" {
				date = today
			}
			device := "habit:" + source
			if isTask {
				if after.Bool("habit") || (ch.Patch["completed_at"] == nil && !after.Deleted()) {
					continue
				}
				device = "task:" + ch.EntityID
				date = today
				if ch.CompletionDay != "" {
					date = ch.CompletionDay
				}
				if !done(after) {
					// The link may now point elsewhere. The occurrence owns its servings.
					if retracted[device] {
						continue
					}
					retracted[device] = true
					for _, x := range d.latest {
						key := x.String("device")
						if rest, moved := strings.CutPrefix(key, "moved:"); moved {
							_, key, _ = strings.Cut(rest, ":")
						}
						if key == device {
							patch := retractServing(x)
							extra = append(extra, Change{Entity: "habit_tally", EntityID: x.String("id"), Patch: patch, Base: base(x, patch)})
						}
					}
					continue
				}
			}
			id := habits.TallyID(aid, date, device)
			found := false
			rows := d.tallies
			if !done(after) {
				rows = d.latest
			}
			for _, x := range rows {
				if x.String("id") == id || (x.String("series_id") == aid && x.String("device") == "moved:"+date+":"+device) {
					found = true
					if done(after) {
						break
					}
					// Offline moves can leave a replacement on more than one date.
					patch := retractServing(x)
					extra = append(extra, Change{Entity: "habit_tally", EntityID: x.String("id"), Patch: patch, Base: base(x, patch)})
				}
			}
			if done(after) && !found {
				patch := opsync.Entity{"series_id": raw(aid), "device": raw(device), "date": raw(date), "created_at": after["completed_at"], "count": raw(habits.Serving(activity)), "deleted_at": nullRaw}
				if revision := d.revisions[id]; revision > 0 {
					patch["log_revision"] = raw(max(float64(stamp()), revision+1))
				}
				extra = append(extra, Change{Entity: "habit_tally", EntityID: id, Create: true, Patch: patch})
				if isTask {
					more, err := r.checkLinkedHabits(ctx, c, d, aid, date, today, "check-in:day", checked)
					if err != nil {
						return nil, err
					}
					extra = append(extra, more...)
				}
			}
		}
	}
	return extra, nil
}

func retractServing(row opsync.Entity) opsync.Entity {
	now := stamp()
	return opsync.Entity{"deleted_at": raw(now), "log_revision": raw(max(float64(now), row.Number("log_revision")+1))}
}

func (r *Registry) checkLinkedHabits(ctx context.Context, c Caller, d *activityData, aid, date, today, device string, seen map[string]bool) (ChangeSet, error) {
	var extra ChangeSet
	for _, link := range d.effects {
		id := link.String("source_id")
		if seen[id] || link.Deleted() || link.String("target_kind") != "activity" || link.String("target_id") != aid || link.String("source_kind") != "habit" || link.String("trigger") != "check_in" {
			continue
		}
		seen[id] = true
		t, err := d.snap.habitOf(id)
		if err != nil || habits.IsAvoid(t) || t.Number("habit_graduated_at") > 0 || d.snap.checkTaskRoles([]opsync.Entity{t}, "completed_at") != nil {
			continue
		}
		piece := habits.PieceFor(id, t, d.snap.tasks, date)
		rid := opsync.OccurrenceID(piece, date)
		record := d.snap.task(rid)
		// A filtered occurrence must not look like an available deterministic ID.
		if record == nil && len(d.snap.keptAway) > 0 {
			existing, err := r.sync.Get(ctx, c.UserID, "task", rid)
			if err != nil {
				return nil, err
			}
			if existing != nil && !d.snap.visible(existing, true) {
				continue
			}
		}
		if record != nil && !d.snap.visible(record, true) {
			continue
		}
		kept := !record.Deleted() && record.Number("completed_at") > 0 && !record.Bool("skipped")
		if kept && (habits.Goal(t) == 0 || !strings.HasPrefix(device, habits.ActivityCheckIn)) {
			continue
		}
		now := stamp()
		writes, err := habits.PlanActivityCheckIn(id, t, d.snap.tasks, d.tallies, date, device, now, today)
		if habits.Goal(t) <= 0 {
			if errors.Is(err, habits.ErrNotADay) {
				patch := opsync.HabitRecordFields(t, piece, date, now)
				patch["completed_at"] = raw(now)
				writes = []habits.Write{{ID: rid, Create: true, Patch: patch}}
				err = nil
			}
			var times []string
			if json.Unmarshal(t["habit_times"], &times) == nil && len(times) > 1 {
				instances, listErr := r.list(ctx, c.UserID, "habit_instance", false)
				if listErr != nil {
					return nil, listErr
				}
				instances = d.overlay.habitRows("habit_instance", instances)
				for _, at := range times {
					iid := ids.NameID("habit-instance", id+":"+date+":"+at)
					var current opsync.Entity
					for _, x := range instances {
						if x.String("id") == iid {
							current = x
							break
						}
					}
					if current.String("outcome") == "done" || current.String("outcome") == "tiny" {
						continue
					}
					patch := opsync.Entity{"outcome": raw("done"), "completed_at": raw(now)}
					if current == nil {
						patch["series_id"], patch["date"], patch["time"], patch["created_at"], patch["deleted_at"] = raw(id), raw(date), raw(at), raw(now), nullRaw
					}
					extra = append(extra, Change{Entity: "habit_instance", EntityID: iid, Create: current == nil, Patch: patch, Base: base(current, patch)})
				}
			}
		}
		if err != nil {
			return nil, err
		}
		for _, w := range writes {
			entity, cur := "task", d.snap.task(w.ID)
			if w.Entity != "" {
				entity = w.Entity
				for _, x := range d.tallies {
					if x.String("id") == w.ID {
						cur = x
						break
					}
				}
			}
			ch := Change{Entity: entity, EntityID: w.ID, Create: w.Create, Patch: w.Patch}
			if entity == "task" && w.ID == id && !w.Create {
				ch.LinkedDates = make(opsync.Entity)
				for _, field := range []string{"due", "start", "deadline"} {
					if v, ok := w.Patch[field]; ok {
						ch.LinkedDates[field] = v
					}
				}
			}
			if cur != nil && !w.Create {
				ch.Base = base(cur, w.Patch)
			}
			extra = append(extra, ch)
		}
	}
	return extra, nil
}
