package agenttools

import (
	"context"
	"encoding/json"
	"math"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Activity links (OpenSpec change mcp-activity-links): one private activity
// counts toward another, written as the app's "Linked activities" writes it,
// after the same review of past logs (web lib/activityLinkActions.ts).

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("link_activities", "Link two activities",
			"Make each log of one activity also count toward another (a mince pie counts as a sugar occasion), or change such a link, as the app's Linked activities does. "+
				"Both activities must be private (in no project). amount is added per log, or per `per` units logged. Past logs are reviewed first: a log on a day the target "+
				"was also logged, or an earlier day total, needs a choice, and the call fails with needs_review listing up to 50 of those logs and their candidates (notes cut short; list_activity_logs has them), changing nothing. "+
				"Call again with past: [{log_id, choice: add, skip or a candidate's log_id it already is}], and rest (add or skip) for every other log that needs one. Remove a link with remove_effects.",
			object([]string{"source_id", "target_id", "amount"}, map[string]any{
				"source_id": map[string]any{"type": "string", "description": "The activity whose logs count (see list_activities)."},
				"target_id": map[string]any{"type": "string", "description": "The activity they count toward."},
				"amount":    map[string]any{"type": "number", "description": "Added to the target per log, or per `per` units logged. More than 0."},
				"per":       map[string]any{"type": "number", "description": "Scale by the amount logged: amount per this many units. Omit to add amount per log."},
				"past": map[string]any{"type": "array", "maxItems": MaxItems, "description": "Choices for past logs that need one: add, skip, or the log_id of the target's log it already is.",
					"items": object([]string{"log_id", "choice"}, map[string]any{
						"log_id": map[string]any{"type": "string"},
						"choice": map[string]any{"type": "string"},
					})},
				"rest": map[string]any{"type": "string", "enum": []string{"add", "skip"}, "description": "The choice for every past log that needs one and is not in past."},
			}), false, true, nil, false)
	}, plan: (*Registry).planLinkActivities})
}

func (r *Registry) planLinkActivities(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "source_id", "target_id", "amount", "per", "past", "rest"); err != nil {
		return Plan{}, err
	}
	var src, dst string
	for _, p := range []struct {
		name string
		to   *string
	}{{"source_id", &src}, {"target_id", &dst}} {
		v, err := a.str(p.name)
		if err != nil {
			return Plan{}, err
		}
		if v == "" {
			return Plan{}, argErr(p.name + ": required")
		}
		*p.to = v
	}
	if src == dst {
		return Plan{}, argErr("target_id: an activity cannot count toward itself")
	}
	amount, err := positiveArg(a, "amount", true)
	if err != nil {
		return Plan{}, err
	}
	per, err := positiveArg(a, "per", false)
	if err != nil {
		return Plan{}, err
	}
	past, err := choicesArg(a)
	if err != nil {
		return Plan{}, err
	}
	rest, err := a.str("rest")
	if err != nil {
		return Plan{}, err
	}
	if rest != "" && rest != "add" && rest != "skip" {
		return Plan{}, argErr("rest: add or skip")
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	for name, id := range map[string]string{"source_id": src, "target_id": dst} {
		t := d.snap.task(id)
		if t == nil || !d.snap.visible(t, false) || !habits.IsListedActivity(t) || t.String("project_id") != "" {
			return Plan{}, argErr(name + ": no private activity (one in no project) has this id")
		}
	}
	id := ids.NameID("activity-activity", src+":"+dst)
	all, err := r.list(ctx, c.UserID, "effect", true)
	if err != nil {
		return Plan{}, err
	}
	var pairs []opsync.Entity
	var old, cur opsync.Entity
	for _, e := range all {
		if e.String("id") == id {
			cur = e
		}
		if e.Deleted() || e.String("source_kind") != "activity" || e.String("target_kind") != "activity" {
			continue
		}
		pairs = append(pairs, e)
		if e.String("id") == id {
			old = e
		}
	}
	if closesLinkCycle(src, dst, pairs) {
		return Plan{}, argErr("target_id: this link would close a loop of linked activities")
	}
	// As the app's previewLink: an existing link's earlier choices, reviewed with no cut-off.
	cfg := habits.ActivityLink{}
	if old != nil {
		cfg, _ = habits.ParseActivityLink(old.String("activity_link"))
	}
	cfg.Per = per
	var from, to []opsync.Entity
	for _, row := range d.tallies {
		switch row.String("series_id") {
		case src:
			from = append(from, row)
		case dst:
			to = append(to, row)
		}
	}
	rows := habits.LinkReviewRows(from, to, *amount, cfg, math.Inf(1))
	slices.SortStableFunc(rows, func(x, y habits.LinkRow) int {
		return strings.Compare(y.Source.String("date"), x.Source.String("date"))
	})
	// As previewLink: every log must add a finite, positive amount (PR 217 review).
	for _, row := range rows {
		if !(row.Amount > 0) || math.IsInf(row.Amount, 0) {
			return Plan{}, argErr("per: a log of " + row.Source.String("date") + " would add too much; use a larger per")
		}
	}
	matches, separate, review, err := decideLinkRows(rows, past, rest)
	if err != nil {
		return Plan{}, err
	}
	if len(review) > 0 {
		// A page of the logs still needing a choice (PR 217 review): answering them shows the next;
		// rest settles all; list_activity_logs has the full notes.
		data := map[string]any{"review": review, "review_total": len(review)}
		if len(review) > reviewPage {
			data["review"], data["truncated"] = review[:reviewPage], true
		}
		return Plan{}, &ToolError{Code: "needs_review", Message: "some past logs need a choice: pass past with add, skip or the log_id of the target's log each already is, or rest for all others; nothing was changed",
			Data: data}
	}
	config, _ := json.Marshal(linkConfigJSON{Per: per, Matches: matches, Separate: separate})
	now := stamp()
	patch := map[string]json.RawMessage{"source_kind": raw("activity"), "source_id": raw(src), "target_kind": raw("activity"), "target_id": raw(dst),
		"amount": raw(*amount), "activity_link": raw(string(config)), "created_at": raw(now), "deleted_at": nullRaw}
	ch := Change{Entity: "effect", EntityID: id, Create: true, Patch: patch}
	status := "created"
	if cur != nil {
		ch.Create, ch.Base = false, base(cur, patch)
		if old != nil {
			status = "updated"
		}
	}
	return Plan{Changes: ChangeSet{ch}, Count: 1, Result: result("link_activities", []map[string]any{{"id": id, "status": status}}, 1)}, nil
}

// linkConfigJSON is serialised as the app's saveLink does: per left out when unset.
type linkConfigJSON struct {
	Per      *float64            `json:"per,omitempty"`
	Matches  map[string]string   `json:"matches"`
	Separate map[string][]string `json:"separate"`
}

// decideLinkRows turns each row's choice (past overriding the one already
// made) into the app's matches and separate, and lists the rows still needing one.
func decideLinkRows(rows []habits.LinkRow, past map[string]string, rest string) (map[string]string, map[string][]string, []map[string]any, error) {
	matches, separate := map[string]string{}, map[string][]string{}
	var review []map[string]any
	known := map[string]bool{}
	for _, row := range rows {
		known[row.ID] = true
		choice := row.Choice
		if v, ok := past[row.ID]; ok {
			choice = v
		} else if choice == "" {
			choice = rest
		}
		targetIDs := make([]string, len(row.Targets))
		for i, t := range row.Targets {
			targetIDs[i] = habits.LinkLogID(t)
			// A moved log's current row id names it too.
			if choice == t.String("id") {
				choice = targetIDs[i]
			}
		}
		switch {
		case choice == "add":
			if len(row.Targets) > 0 || row.Aggregate {
				separate[row.ID] = targetIDs
			}
		case choice == "skip" || choice != "" && slices.Contains(targetIDs, choice):
			matches[row.ID] = choice
		case choice == "":
			review = append(review, reviewItem(row))
		default:
			return nil, nil, nil, argErr("past: " + row.ID + ": " + choice + " is not add, skip or one of its candidates")
		}
	}
	for id := range past {
		if !known[id] {
			return nil, nil, nil, argErr("past: " + id + " is not a past log of the source activity")
		}
	}
	return matches, separate, review, nil
}

// A needs_review reply lists at most reviewPage logs, reviewCandidates of each
// one's same-day logs and noteExcerpt characters of each note.
const (
	reviewPage       = 50
	reviewCandidates = 10
	noteExcerpt      = 160
)

func reviewItem(row habits.LinkRow) map[string]any {
	candidates := []map[string]any{}
	for _, t := range row.Targets[:min(len(row.Targets), reviewCandidates)] {
		candidates = append(candidates, map[string]any{"log_id": habits.LinkLogID(t), "amount": t.Number("count"),
			"untrusted_text": map[string]any{"note": excerpt(e2ee.Display(t.String("note")))}})
	}
	item := map[string]any{"log_id": row.ID, "date": row.Source.String("date"), "amount": row.Source.Number("count"), "adds": row.Amount,
		"day_total": row.Aggregate, "candidates": candidates, "untrusted_text": map[string]any{"note": excerpt(e2ee.Display(row.Source.String("note")))}}
	if len(row.Targets) > reviewCandidates {
		item["candidates_total"] = len(row.Targets)
	}
	return item
}

func excerpt(s string) string {
	if r := []rune(s); len(r) > noteExcerpt {
		return string(r[:noteExcerpt]) + "…"
	}
	return s
}

// closesLinkCycle mirrors web closesCycle over the live links.
func closesLinkCycle(source, target string, links []opsync.Entity) bool {
	todo, seen := []string{target}, map[string]bool{}
	for len(todo) > 0 {
		id := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		if id == source {
			return true
		}
		if seen[id] {
			continue
		}
		seen[id] = true
		for _, e := range links {
			if e.String("source_id") == id {
				todo = append(todo, e.String("target_id"))
			}
		}
	}
	return false
}

func positiveArg(a args, name string, required bool) (*float64, error) {
	if !a.present(name) {
		if required {
			return nil, argErr(name + ": required")
		}
		return nil, nil
	}
	var v float64
	if json.Unmarshal(a[name], &v) != nil || !(v > 0) || math.IsInf(v, 0) {
		return nil, argErr(name + ": more than 0")
	}
	return &v, nil
}

func choicesArg(a args) (map[string]string, error) {
	out := map[string]string{}
	if !a.present("past") {
		return out, nil
	}
	var list []struct {
		LogID  string `json:"log_id"`
		Choice string `json:"choice"`
	}
	if json.Unmarshal(a["past"], &list) != nil {
		return nil, argErr("past: a list of {log_id, choice}")
	}
	for _, c := range list {
		if c.LogID == "" || c.Choice == "" {
			return nil, argErr("past: each choice needs log_id and choice (add, skip or a log_id)")
		}
		if _, dup := out[c.LogID]; dup {
			return nil, argErr("past: " + c.LogID + " is given twice")
		}
		out[c.LogID] = c.Choice
	}
	return out, nil
}
