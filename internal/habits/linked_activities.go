package habits

import (
	"encoding/json"
	"math"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ActivityLink is an activity link effect's `activity_link` config.
type ActivityLink struct {
	Per      *float64            `json:"per"`
	Matches  map[string]string   `json:"matches"`
	Separate map[string][]string `json:"separate"`
}

// Decode exact field names and reject nulls, which encoding/json otherwise
// accepts as zero values inside typed maps and slices.
func ParseActivityLink(text string) (ActivityLink, bool) {
	var fields map[string]any
	var cfg ActivityLink
	if json.Unmarshal([]byte(text), &fields) != nil || fields == nil {
		return cfg, false
	}
	if value, exists := fields["per"]; exists {
		per, ok := value.(float64)
		if !ok || per <= 0 {
			return cfg, false
		}
		cfg.Per = &per
	}
	if value, exists := fields["matches"]; exists {
		matches, ok := value.(map[string]any)
		if !ok {
			return cfg, false
		}
		cfg.Matches = make(map[string]string, len(matches))
		for id, entry := range matches {
			target, ok := entry.(string)
			if !ok {
				return cfg, false
			}
			cfg.Matches[id] = target
		}
	}
	if value, exists := fields["separate"]; exists {
		separate, ok := value.(map[string]any)
		if !ok {
			return cfg, false
		}
		cfg.Separate = make(map[string][]string, len(separate))
		for id, entry := range separate {
			list, ok := entry.([]any)
			if !ok {
				return cfg, false
			}
			targets := make([]string, len(list))
			for i, v := range list {
				if targets[i], ok = v.(string); !ok {
					return cfg, false
				}
			}
			cfg.Separate[id] = targets
		}
	}
	return cfg, true
}

func logID(row opsync.Entity) string {
	if origin := row.String("log_origin"); origin != "" {
		return origin
	}
	return row.String("id")
}

// OriginalTallies resolves moves before dropping tombstones. A delayed older
// move cannot bring back an entry removed after a newer move.
func OriginalTallies(tallies []opsync.Entity) []opsync.Entity {
	return slices.DeleteFunc(LatestTallies(tallies), opsync.Entity.Deleted)
}

// LatestTallies retains deleted winners so a retraction can advance their revision.
func LatestTallies(tallies []opsync.Entity) []opsync.Entity {
	byOrigin := map[[2]string]int{}
	rows := make([]opsync.Entity, 0, len(tallies))
	for _, x := range tallies {
		if x["linked_source"] != nil {
			continue
		}
		key := [2]string{x.String("series_id"), logID(x)}
		if i, ok := byOrigin[key]; ok && key[1] != "" {
			other := rows[i]
			diff := x.Number("log_revision") - other.Number("log_revision")
			if diff > 0 || diff == 0 && x.String("id") > other.String("id") {
				rows[i] = x
			}
			continue
		}
		byOrigin[key] = len(rows)
		rows = append(rows, x)
	}
	return rows
}

func closesCycle(source, target string, edges map[string][]string) bool {
	todo := []string{target}
	seen := map[string]bool{}
	for len(todo) > 0 {
		id := todo[0]
		todo = todo[1:]
		if id == source {
			return true
		}
		if !seen[id] {
			seen[id] = true
			todo = append(todo, edges[id]...)
		}
	}
	return false
}

// EffectiveTallies mirrors web linkedActivities. Only originals can supply a
// link. Generated rows are read-only, never part of the operation log.
func EffectiveTallies(tasks, effects, tallies []opsync.Entity) []opsync.Entity {
	pair := func(e opsync.Entity) bool {
		return !e.Deleted() && e.String("source_kind") == "activity" && e.String("target_kind") == "activity"
	}
	if !slices.ContainsFunc(effects, pair) {
		for _, row := range tallies {
			if row.String("log_origin") != "" {
				return OriginalTallies(tallies)
			}
		}
		return tallies
	}
	live := map[string]bool{}
	for _, task := range tasks {
		if IsListedActivity(task) && task.String("project_id") == "" {
			live[task.String("id")] = true
		}
	}
	edges := map[string][]string{}
	links := map[string]ActivityLink{}
	for _, e := range effects {
		src, dst := e.String("source_id"), e.String("target_id")
		if !pair(e) || !live[src] || !live[dst] || e.String("id") != ids.NameID("activity-activity", src+":"+dst) || e.Number("amount") <= 0 {
			continue
		}
		cfg, ok := ParseActivityLink(e.String("activity_link"))
		if !ok {
			continue
		}
		edges[src] = append(edges[src], dst)
		links[e.String("id")] = cfg
	}
	rows := OriginalTallies(tallies)
	index := map[string][]opsync.Entity{}
	for _, row := range rows {
		if row.String("date") != "" && row.Number("count") > 0 {
			id := row.String("series_id")
			index[id] = append(index[id], row)
		}
	}
	for _, e := range effects {
		id, src, dst := e.String("id"), e.String("source_id"), e.String("target_id")
		cfg, ok := links[id]
		if !ok || closesCycle(src, dst, edges) {
			continue
		}
		delete(links, id)
		targets := map[string][]string{}
		for _, row := range index[dst] {
			if row.Number("created_at") <= e.Number("created_at") {
				day := row.String("date")
				targets[day] = append(targets[day], logID(row))
			}
		}
		for _, row := range index[src] {
			origin, day := logID(row), row.String("date")
			seen, reviewed := cfg.Separate[origin]
			aggregate := earlierTotal(row)
			if cfg.Matches[origin] != "" || aggregate && !reviewed {
				continue
			}
			if row.Number("created_at") <= e.Number("created_at") && slices.ContainsFunc(targets[day], func(t string) bool { return !slices.Contains(seen, t) }) {
				continue
			}
			amount := e.Number("amount")
			if cfg.Per != nil {
				amount = row.Number("count") / *cfg.Per * amount
			}
			if amount > 0 && !math.IsInf(amount, 0) {
				rows = append(rows, opsync.Entity{"id": opsync.JSONOf(ids.NameID(id, origin)), "series_id": opsync.JSONOf(dst),
					"date": row["date"], "count": opsync.JSONOf(amount), "device": opsync.JSONOf("linked:" + id), "linked_source": row["id"]})
			}
		}
	}
	return rows
}

// earlierTotal: a row that is not a single log (a day's total from before
// logs), which a link review always asks about.
func earlierTotal(row opsync.Entity) bool {
	device := row.String("device")
	if strings.Contains(device, ":log:") {
		return false
	}
	if rest, moved := strings.CutPrefix(device, "moved:"); moved {
		_, device, _ = strings.Cut(rest, ":")
	}
	return !strings.HasPrefix(device, "habit:") && !strings.HasPrefix(device, "task:")
}

// LinkRow is one past log of a link's source under review: the amount it adds
// to the target, the target's logs on its day, and the choice already made
// (add, skip or a target log id; empty while it needs one).
type LinkRow struct {
	ID        string
	Source    opsync.Entity
	Amount    float64
	Targets   []opsync.Entity
	Aggregate bool
	Choice    string
}

// LinkLogID is the id a link's choices name a log by.
func LinkLogID(row opsync.Entity) string { return logID(row) }

// LinkReviewRows mirrors web linkedActivities reviewRows: source and target are
// original tallies of the two activities; through is the link's created_at
// (math.Inf(1) for a new link).
func LinkReviewRows(source, target []opsync.Entity, amount float64, cfg ActivityLink, through float64) []LinkRow {
	byDay := map[string][]opsync.Entity{}
	for _, row := range target {
		if row.String("date") == "" || !(row.Number("count") > 0) || row.Number("created_at") > through {
			continue
		}
		byDay[row.String("date")] = append(byDay[row.String("date")], row)
	}
	out := []LinkRow{}
	for _, row := range source {
		if row.String("date") == "" || !(row.Number("count") > 0) {
			continue
		}
		id := logID(row)
		aggregate := earlierTotal(row)
		var targets []opsync.Entity
		if row.Number("created_at") <= through {
			targets = byDay[row.String("date")]
		}
		seen, hasSeen := cfg.Separate[id]
		reviewed := hasSeen && !slices.ContainsFunc(targets, func(t opsync.Entity) bool { return !slices.Contains(seen, logID(t)) })
		choice := ""
		if reviewed || (!aggregate && len(targets) == 0) {
			choice = "add"
		}
		if match, ok := cfg.Matches[id]; ok && match != "" {
			choice = ""
			if match == "skip" || slices.ContainsFunc(targets, func(t opsync.Entity) bool { return logID(t) == match }) {
				choice = match
			}
		}
		amt := amount
		if cfg.Per != nil {
			amt = row.Number("count") / *cfg.Per * amount
		}
		out = append(out, LinkRow{ID: id, Source: row, Amount: amt, Targets: targets, Aggregate: aggregate, Choice: choice})
	}
	return out
}
