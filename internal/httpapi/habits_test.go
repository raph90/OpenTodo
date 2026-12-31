package httpapi

import (
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// OpenSpec change habits-assistant, habits "Habits route".

func habitEnv(t *testing.T) (*env, string) {
	t.Helper()
	e := ownerEnv(t)
	e.now.Freeze(time.Date(2026, 10, 12, 12, 0, 0, 0, time.Local))
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	return e, out["id"].(string)
}

func TestAvoidOutcomeREST(t *testing.T) {
	e, id := habitEnv(t)
	resp, out := e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"habit_mode": "avoid", "habit_start_date": "2026-10-10"})
	e.mustStatus(resp, 200, out)
	for _, tc := range []struct {
		state  string
		streak float64
	}{{"failed", 0}, {"skipped", 2}, {"slipped", 0}, {"clear", 2}} {
		resp, out = e.do("POST", "/api/v1/habits/"+id+"/log", map[string]any{"state": tc.state})
		e.mustStatus(resp, 200, out)
		if h := out["habit"].(map[string]any); h["streak"] != tc.streak || h["current_date"] != "2026-10-12" {
			t.Fatalf("%s: %v", tc.state, h)
		}
	}
}

func TestHabitStartDateREST(t *testing.T) {
	e, id := habitEnv(t)
	path := "/api/v1/tasks/" + id
	start := map[string]any{"habit_start_date": "2026-10-11"}
	c := e.bearerClient()
	read := e.token("read")
	before := countOps(t, e)
	resp, out := c.do("PATCH", path, start, bearer(read)...)
	c.mustStatus(resp, 403, out)
	for _, date := range []string{"2026-02-30", "2026-10-13"} {
		resp, out = e.do("PATCH", path, map[string]any{"habit_start_date": date, "title": "Changed"})
		e.mustStatus(resp, 400, out)
	}
	if countOps(t, e) != before {
		t.Fatal("rejected start wrote operations")
	}
	resp, out = e.do("PATCH", path, start)
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/habits/"+id+"/log", map[string]any{"date": "2026-10-11", "state": "done"})
	e.mustStatus(resp, 200, out)
	if h := out["habit"].(map[string]any); h["habit_start_date"] != "2026-10-11" || h["current_date"] != "2026-10-12" {
		t.Fatalf("history = %v", h)
	}
	resp, out = e.do("PATCH", path, map[string]any{"habit_start_date": nil})
	e.mustStatus(resp, 200, out)
	if out["habit_start_date"] != nil {
		t.Fatalf("not cleared: %v", out)
	}
}

func TestHabitsRouteLogsWater(t *testing.T) {
	e, water := habitEnv(t)
	c := e.bearerClient()
	full := e.token("full")
	// A phone shortcut logs water: today's record is done, the series moves on.
	resp, out := c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"state": "done"}, bearer(full)...)
	c.mustStatus(resp, 200, out)
	h := out["habit"].(map[string]any)
	if h["current_date"] != "2026-10-13" || h["streak"] != float64(1) || h["kept_days"] != float64(1) || out["server_time"] == nil {
		t.Fatalf("answer = %v", out)
	}
	days := out["days"].([]any)
	if d := days[0].(map[string]any); len(days) != 1 || d["date"] != "2026-10-12" || d["state"] != "done" {
		t.Fatalf("days = %v", days)
	}
	resp, out = e.do("GET", "/api/v1/habits", nil)
	e.mustStatus(resp, 200, out)
	if list := out["habits"].([]any); len(list) != 1 || list[0].(map[string]any)["untrusted_text"].(map[string]any)["title"] != "Water" {
		t.Fatalf("list = %v", out)
	}
	// Skip through the API keeps the streak.
	resp, out = e.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"state": "skipped", "date": "2026-10-12"})
	e.mustStatus(resp, 200, out)
	if h := out["habit"].(map[string]any); h["streak"] != float64(0) || h["current_date"] != "2026-10-13" {
		t.Fatalf("after skip = %v", h)
	}
}

func TestHabitsRouteRefusals(t *testing.T) {
	e, water := habitEnv(t)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Report"})
	e.mustStatus(resp, 201, out)
	plain := out["id"].(string)
	before := countOps(t, e)
	c := e.bearerClient()
	// Not signed in.
	resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"state": "done"})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	// A read token reads, but cannot write.
	read := e.token("read")
	resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"state": "done"}, bearer(read)...)
	if resp.StatusCode != http.StatusForbidden || errCode(out) != "insufficient_scope" {
		t.Fatalf("read token = %d %v", resp.StatusCode, out)
	}
	resp, out = c.do("GET", "/api/v1/habits/"+water, nil, bearer(read)...)
	c.mustStatus(resp, 200, out)
	for _, tc := range []struct {
		body       map[string]any
		path, code string
		status     int
	}{
		{map[string]any{"state": "maybe"}, water, "invalid_input", 400},
		{map[string]any{}, water, "invalid_input", 400},
		{map[string]any{"state": "done", "date": "2026-10-13"}, water, "invalid_input", 400},
		{map[string]any{"state": "done", "date": "2026-09-01"}, water, "invalid_input", 400},
		{map[string]any{"state": "done"}, plain, "not_a_habit", 400},
		{map[string]any{"state": "done"}, "nope", "not_found", 404},
	} {
		resp, out = e.do("POST", "/api/v1/habits/"+tc.path+"/log", tc.body)
		if resp.StatusCode != tc.status || errCode(out) != tc.code {
			t.Fatalf("%v = %d %v", tc.body, resp.StatusCode, out)
		}
	}
	if after := countOps(t, e); after != before {
		t.Fatalf("refusals wrote: %d → %d", before, after)
	}
}

func TestHabitsRouteAgentToken(t *testing.T) {
	e, _, secret, c := agentReady(t)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Walk", "due": map[string]any{"date": localToday(e.now.Now())}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	walk := out["id"].(string)
	resp, out = c.do("POST", "/api/v1/habits/"+walk+"/log", map[string]any{"state": "tiny", "note": "around the block"}, bearer(secret)...)
	c.mustStatus(resp, 200, out)
	if h := out["habit"].(map[string]any); h["kept_days"] != float64(1) {
		t.Fatalf("answer = %v", out)
	}
	e.allowMyAssistants(false)
	resp, out = c.do("POST", "/api/v1/habits/"+walk+"/log", map[string]any{"state": "done", "date": localToday(e.now.Now())}, bearer(secret)...)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("agent with writes off = %d %v", resp.StatusCode, out)
	}
}

// OpenSpec change habit-targets, "Targets and amounts in tools and routes".
func TestAmountBeforeHabitStart(t *testing.T) {
	e, id := habitEnv(t)
	resp, out := e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"habit_amount": 8, "habit_start_date": "2026-10-11"})
	e.mustStatus(resp, 200, out)
	before := countOps(t, e)
	resp, out = e.do("POST", "/api/v1/habits/"+id+"/log", map[string]any{"date": "2026-10-10", "amount": 1})
	e.mustStatus(resp, 400, out)
	if errCode(out) != "invalid_input" || countOps(t, e) != before {
		t.Fatalf("expected invalid input without writes: %v", out)
	}
}

func TestHabitsRouteAmounts(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Date(2026, 10, 12, 12, 0, 0, 0, time.Local))
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	water := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+water, map[string]any{"habit_amount": 8, "habit_unit": "glasses"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Read", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	read := out["id"].(string)
	c := e.bearerClient()
	full := e.token("full")
	// Log water from a shortcut: two posts of one glass read 2 of 8.
	for range 2 {
		resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1}, bearer(full)...)
		c.mustStatus(resp, 200, out)
	}
	h := out["habit"].(map[string]any)
	if h["amount"] != float64(8) || h["today_amount"] != float64(2) || h["untrusted_text"].(map[string]any)["unit"] != "glasses" || h["current_date"] != "2026-10-12" {
		t.Fatalf("water = %v", h)
	}
	if d := out["days"].([]any)[0].(map[string]any); d["state"] != "partial" || d["amount"] != float64(2) {
		t.Fatalf("today = %v", d)
	}
	// set_amount reaches the goal: the day is done and the series moves on.
	resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"set_amount": 8}, bearer(full)...)
	c.mustStatus(resp, 200, out)
	if h := out["habit"].(map[string]any); h["today_amount"] != float64(8) || h["current_date"] != "2026-10-13" {
		t.Fatalf("after set_amount = %v", h)
	}
	// Below the goal again: the check-in is taken back and the habit is due today.
	resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"set_amount": 7}, bearer(full)...)
	c.mustStatus(resp, 200, out)
	if h := out["habit"].(map[string]any); h["today_amount"] != float64(7) || h["current_date"] != "2026-10-12" {
		t.Fatalf("after set_amount below the goal = %v", h)
	}
	if d := out["days"].([]any)[0].(map[string]any); d["state"] != "partial" {
		t.Fatalf("today after set_amount below the goal = %v", d)
	}
	before := countOps(t, e)
	// Amount on a plain habit, and a negative amount: 400 naming amount, nothing written.
	for _, tc := range []struct {
		id   string
		body map[string]any
	}{{read, map[string]any{"amount": 1}}, {water, map[string]any{"amount": -1}}, {water, map[string]any{"amount": 1, "state": "done"}}} {
		resp, out = e.do("POST", "/api/v1/habits/"+tc.id+"/log", tc.body)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), "amount") && !strings.Contains(errMessage(out), "state") {
			t.Fatalf("%v = %d %v", tc.body, resp.StatusCode, out)
		}
	}
	// Not signed in.
	resp, out = c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	if after := countOps(t, e); after != before {
		t.Fatalf("refusals wrote: %d → %d", before, after)
	}
}

// OpenSpec change habit-measure, "Values in tools and routes".
func TestHabitsRouteValues(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Date(2026, 10, 12, 12, 0, 0, 0, time.Local))
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Read in bed", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	read := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+read, map[string]any{"habit_measure": true, "habit_unit": "pages"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Walk", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	walk := out["id"].(string)
	c := e.bearerClient()
	full := e.token("full")
	// A shortcut logs 25 pages: today is kept with the value.
	resp, out = c.do("POST", "/api/v1/habits/"+read+"/log", map[string]any{"value": 25}, bearer(full)...)
	c.mustStatus(resp, 200, out)
	h := out["habit"].(map[string]any)
	if h["measure"] != true || h["untrusted_text"].(map[string]any)["unit"] != "pages" || h["current_date"] != "2026-10-13" {
		t.Fatalf("read = %v", h)
	}
	if d := out["days"].([]any)[0].(map[string]any); d["date"] != "2026-10-12" || d["state"] != "done" || d["value"] != float64(25) {
		t.Fatalf("today = %v", d)
	}
	before := countOps(t, e)
	// value on a habit without a measure, with amount, or with skipped: 400 naming value, nothing written.
	for _, tc := range []struct {
		id   string
		body map[string]any
	}{{walk, map[string]any{"value": 3}}, {read, map[string]any{"value": 3, "amount": 1}}, {read, map[string]any{"value": 3, "state": "skipped"}},
		{read, map[string]any{"value": 3, "state": "typo"}}, {read, map[string]any{"value": nil}}} {
		resp, out = e.do("POST", "/api/v1/habits/"+tc.id+"/log", tc.body)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), "value") {
			t.Fatalf("%v = %d %v", tc.body, resp.StatusCode, out)
		}
	}
	resp, out = c.do("POST", "/api/v1/habits/"+read+"/log", map[string]any{"value": 3})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	if after := countOps(t, e); after != before {
		t.Fatalf("refusals wrote: %d → %d", before, after)
	}
	// A habit started on the 10th: the 11th tiny with 10, then done with 12, so an explicit state moves a kept day both ways.
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Pages", "due": map[string]any{"date": "2026-10-10"}, "recurrence": "every day", "habit": true, "habit_measure": true})
	e.mustStatus(resp, 201, out)
	pages := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/habits/"+pages+"/log", map[string]any{"date": "2026-10-10", "state": "done"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/habits/"+pages+"/log", map[string]any{"date": "2026-10-11", "state": "tiny", "value": 10})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/habits/"+pages+"/log", map[string]any{"date": "2026-10-11", "state": "done", "value": 12})
	e.mustStatus(resp, 200, out)
	day := func(date string) map[string]any {
		for _, d := range out["days"].([]any) {
			if m := d.(map[string]any); m["date"] == date {
				return m
			}
		}
		return nil
	}
	if d := day("2026-10-11"); d["state"] != "done" || d["value"] != float64(12) {
		t.Fatalf("upgraded = %v", d)
	}
	// Cleared, then checked in again without a number: the old 12 does not come back.
	resp, out = e.do("POST", "/api/v1/habits/"+pages+"/log", map[string]any{"date": "2026-10-11", "state": "clear"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/habits/"+pages+"/log", map[string]any{"date": "2026-10-11", "state": "done"})
	e.mustStatus(resp, 200, out)
	if d := day("2026-10-11"); d["state"] != "done" || d["value"] != nil {
		t.Fatalf("re-created = %v", d)
	}
}

// endedSwim seeds "Swim", ended by repair (completed at 10) after its planned check-ins of
// days were logged Failed (completed at 5); it ends on the last of days.
func endedSwim(e *env, days ...string) {
	e.t.Helper()
	type f struct {
		id, field string
		value     any
	}
	fields := []f{{"swim", "title", "Swim"}, {"swim", "habit", true}, {"swim", "recurrence", "every day until " + days[len(days)-1]},
		{"swim", "due", map[string]any{"date": habitsAddDay(days[len(days)-1])}}, {"swim", "completed_at", 10}}
	for _, d := range days {
		rec := opsync.OccurrenceID("swim", d)
		fields = append(fields, f{rec, "title", "Swim"}, f{rec, "series_id", "swim"}, f{rec, "occurrence_date", d}, f{rec, "due", map[string]any{"date": d}},
			f{rec, "completed_at", 5}, f{rec, "skipped", true}, f{rec, "failed", true}, f{rec, "plan_goal_id", "goal-1"})
	}
	var ops []map[string]any
	for i, x := range fields {
		ops = append(ops, rop("s"+strconv.Itoa(i), "task", x.id, x.field, x.value, 1))
	}
	e.syncOps("devA", ops...)
}

func habitsAddDay(d string) string {
	t, _ := time.Parse(time.DateOnly, d)
	return t.AddDate(0, 0, 1).Format(time.DateOnly)
}

// PR 193 review: a habit that ended once its planned check-in was logged Failed (repair
// completes it) takes Done for that day through the route, and the route answers with it.
func TestHabitsRouteCorrectsPlannedAfterEnd(t *testing.T) {
	e, _ := habitEnv(t)
	endedSwim(e, "2026-10-12")
	rec := opsync.OccurrenceID("swim", "2026-10-12")
	resp, out := e.do("POST", "/api/v1/habits/swim/log", map[string]any{"state": "done", "date": "2026-10-12"})
	e.mustStatus(resp, 200, out)
	if h, _ := out["habit"].(map[string]any); h == nil {
		t.Fatalf("answer = %v", out)
	}
	if v := e.taskField(rec, "skipped"); v != false {
		t.Fatalf("the check-in is still skipped: %v", v)
	}
}

// PR 193 review: the route answers with the habit it wrote, also when the cleared check-in
// is gone (an earlier day of an ended habit whose last day stays logged) and when the log's
// own timezone puts the day elsewhere than the answer's.
func TestHabitsRouteAnswersAfterEndedCorrection(t *testing.T) {
	e, _ := habitEnv(t)
	endedSwim(e, "2026-10-11", "2026-10-12")
	resp, out := e.do("POST", "/api/v1/habits/swim/log", map[string]any{"state": "clear", "date": "2026-10-11"})
	e.mustStatus(resp, 200, out)
	if h, _ := out["habit"].(map[string]any); h == nil {
		t.Fatalf("answer after Clear = %v", out)
	}
	// Its last day is still logged: nothing is free, the habit stays ended.
	if e.taskField("swim", "completed_at") == nil {
		t.Fatalf("Clear of an earlier day reopened a habit with no day left")
	}
	zone, _ := time.LoadLocation("Pacific/Kiritimati")
	day := e.now.Now().In(zone).Format(time.DateOnly)
	if day == e.now.Now().UTC().Format(time.DateOnly) {
		t.Fatalf("the zones share a day: %s", day)
	}
	e2, _ := habitEnv(t)
	endedSwim(e2, day)
	resp, out = e2.do("POST", "/api/v1/habits/swim/log", map[string]any{"state": "done", "timezone": "Pacific/Kiritimati"})
	e2.mustStatus(resp, 200, out)
	if v := e2.taskField(opsync.OccurrenceID("swim", day), "skipped"); v != false {
		t.Fatalf("the check-in is still skipped: %v", v)
	}
}
