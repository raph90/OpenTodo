package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// Activity commands (OpenSpec change activities, D7): list activities with
// today's total, and log one by name, through /api/v1/activities.

const activitiesUsage = "ot activities"

const logUsage = "ot log <name> [amount] [--date D]"

// activityRow is an activity as the activities route returns it.
type activityRow struct {
	ID        string `json:"id"`
	Untrusted struct {
		Title string `json:"title"`
		Unit  string `json:"unit"`
	} `json:"untrusted_text"`
	Serving float64         `json:"serving"`
	Today   float64         `json:"today"`
	Raw     json.RawMessage `json:"-"`
}

func (c *client) activities(ctx context.Context, query string) ([]activityRow, error) {
	raw, _, err := c.do(ctx, http.MethodGet, "/activities"+query, nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		Activities []json.RawMessage `json:"activities"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode activities: %w", err)
	}
	rows := make([]activityRow, len(page.Activities))
	for i, r := range page.Activities {
		_ = json.Unmarshal(r, &rows[i])
		rows[i].Raw = r
	}
	return rows, nil
}

// amountLabel is an amount with its unit: "45 g", "£50", "2".
func amountLabel(n float64, unit string) string {
	s := strconv.FormatFloat(n, 'f', -1, 64)
	switch {
	case unit == "" || unit == e2ee.Placeholder:
		return s
	case strings.ContainsAny(unit, "£$€¥"):
		return unit + s
	}
	return s + " " + unit
}

// resolveActivity finds an activity by id, or by name as log_activity does: an
// exact name, else the start of its name or of a word in it. On an encrypted
// account the server cannot read names, so a name is refused.
func resolveActivity(rows []activityRow, ref string) (*activityRow, error) {
	q := strings.ToLower(strings.TrimSpace(ref))
	var hits, exact []*activityRow
	encrypted := false
	for i := range rows {
		r := &rows[i]
		if r.ID == ref {
			return r, nil
		}
		if r.Untrusted.Title == e2ee.Placeholder {
			encrypted = true
			continue
		}
		title := strings.ToLower(r.Untrusted.Title)
		if title == q {
			exact = append(exact, r)
		}
		match := strings.HasPrefix(title, q)
		for w := range strings.FieldsSeq(title) {
			match = match || strings.HasPrefix(w, q)
		}
		if match {
			hits = append(hits, r)
		}
	}
	if len(exact) == 1 {
		return exact[0], nil
	}
	if len(exact) > 1 {
		hits = exact
	}
	switch len(hits) {
	case 0:
		if encrypted {
			return nil, usageErr("this account uses end-to-end encryption, so names cannot be matched: log by id (see `ot activities --json`)")
		}
		return nil, usageErr("no activity matches %q (see `ot activities`)", ref)
	case 1:
		return hits[0], nil
	}
	names := make([]string, len(hits))
	for i, h := range hits {
		names[i] = h.Untrusted.Title
	}
	return nil, usageErr("%q matches more than one activity (%s); use more of its name or its id", ref, strings.Join(names, ", "))
}

func cmdActivities(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("activities", g)
	pos, err := a.parse(g, fs, "activities", args)
	if err != nil {
		return a.helpOr("activities", err)
	}
	if len(pos) != 0 && pos[0] != "list" && pos[0] != "ls" {
		return usageErr("usage: " + activitiesUsage)
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	rows, err := c.activities(ctx, a.habitQuery(nil))
	if err != nil {
		return err
	}
	if g.json {
		list := make([]json.RawMessage, len(rows))
		for i, r := range rows {
			list[i] = r.Raw
		}
		return a.printJSON(list)
	}
	if len(rows) == 0 {
		fmt.Fprintln(a.Stdout, "No activities.")
		return nil
	}
	tbl := newTable("ID", "ACTIVITY", "SERVING", "TODAY")
	for _, r := range rows {
		today := ""
		if r.Today > 0 {
			today = amountLabel(r.Today, r.Untrusted.Unit)
		}
		tbl.add(cell{text: shortID(r.ID), style: styleCyan}, plain(r.Untrusted.Title), plain(amountLabel(r.Serving, r.Untrusted.Unit)), plain(today))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

func cmdLog(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("log", g)
	date := fs.String("date", "", "the day: YYYY-MM-DD, today or yesterday (default today)")
	pos, err := a.parse(g, fs, "log", args)
	if err != nil {
		return a.helpOr("log", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: " + logUsage)
	}
	body := map[string]any{}
	// A last word that is a number is the amount: `ot log choc 45`, `ot log choc 45g`.
	if len(pos) > 1 {
		last := strings.TrimRightFunc(pos[len(pos)-1], func(r rune) bool { return r < '0' || r > '9' })
		last = strings.TrimLeft(last, "£$€¥")
		if n, err := strconv.ParseFloat(last, 64); err == nil {
			if n <= 0 {
				return usageErr("the amount must be greater than zero")
			}
			body["amount"] = n
			pos = pos[:len(pos)-1]
		}
	}
	switch d := strings.TrimSpace(*date); d {
	case "", "today":
	case "yesterday":
		body["date"] = a.Now().AddDate(0, 0, -1).Format(time.DateOnly)
	default:
		if _, err := time.Parse(time.DateOnly, d); err != nil {
			return usageErr("--date: YYYY-MM-DD, today or yesterday")
		}
		body["date"] = d
	}
	if z := a.localZone(); z != "" {
		body["timezone"] = z
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	rows, err := c.activities(ctx, a.habitQuery(nil))
	if err != nil {
		return err
	}
	act, err := resolveActivity(rows, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	raw, _, err := c.do(ctx, http.MethodPost, "/activities/"+url.PathEscape(act.ID)+"/log", body, nil)
	if err != nil {
		return err
	}
	if a.dryRun() {
		return nil
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var res struct {
		Results []struct {
			Total float64 `json:"total"`
		} `json:"results"`
	}
	_ = json.Unmarshal(raw, &res)
	if len(res.Results) > 0 {
		fmt.Fprintf(a.Stdout, "%s: %s today\n", act.Untrusted.Title, amountLabel(res.Results[0].Total, act.Untrusted.Unit))
	}
	return nil
}
