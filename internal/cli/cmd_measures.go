package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
)

// Measure commands (OpenSpec change measures, D7): list the numbers the user
// tracks with their values, show one with its readings, and record a reading,
// through /api/v1/measures. Values and their display text are the server's,
// the same as every device's.

const measuresUsage = "ot measures\not measures show <id|name>"

const measureUsage = "ot measure <id|name> <value> [--add] [--date D] [--note text]"

// measureRow is a measure as the measures route returns it.
type measureRow struct {
	ID        string `json:"id"`
	Untrusted struct {
		Title string `json:"title"`
		Unit  string `json:"unit"`
	} `json:"untrusted_text"`
	Kind        string          `json:"kind"`
	HabitNumber bool            `json:"habit_number"`
	Value       *float64        `json:"value"`
	Display     string          `json:"display"`
	Change7d    *float64        `json:"change_7d"`
	Raw         json.RawMessage `json:"-"`
}

func cmdMeasures(a *App, ctx context.Context, g *globalFlags, args []string) error {
	if len(args) == 0 || strings.HasPrefix(args[0], "-") {
		return measuresList(a, ctx, g, args)
	}
	switch args[0] {
	case "list", "ls":
		return measuresList(a, ctx, g, args[1:])
	case "show":
		return measuresShow(a, ctx, g, args[1:])
	}
	return usageErr("unknown measures command %q (expected list or show)", args[0])
}

func (c *client) measures(ctx context.Context, query string) ([]measureRow, error) {
	raw, _, err := c.do(ctx, http.MethodGet, "/measures"+query, nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		Measures []json.RawMessage `json:"measures"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode measures: %w", err)
	}
	rows := make([]measureRow, len(page.Measures))
	for i, r := range page.Measures {
		_ = json.Unmarshal(r, &rows[i])
		rows[i].Raw = r
	}
	return rows, nil
}

// resolveMeasure finds a measure by id, unique id prefix, name, or the start
// of its name or of a word in it, as record_measure does. An exact id wins; an
// exact name wins only when one measure has it.
func resolveMeasure(rows []measureRow, ref string) (*measureRow, error) {
	q := strings.ToLower(strings.TrimSpace(ref))
	var hits, exact []*measureRow
	for i := range rows {
		r := &rows[i]
		title := strings.ToLower(r.Untrusted.Title)
		if r.ID == ref {
			return r, nil
		}
		if title == q {
			exact = append(exact, r)
		}
		match := strings.HasPrefix(r.ID, ref) || strings.HasPrefix(title, q)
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
		return nil, usageErr("no measure %q (see `ot measures`)", ref)
	case 1:
		return hits[0], nil
	}
	names := make([]string, len(hits))
	for i, h := range hits {
		names[i] = h.Untrusted.Title
	}
	return nil, usageErr("%q matches more than one measure (%s); use more of its name or its id", ref, strings.Join(names, ", "))
}

func changeLabel(r measureRow) string {
	if r.Change7d == nil || *r.Change7d == 0 {
		return ""
	}
	return fmt.Sprintf("%+g", *r.Change7d)
}

func measuresList(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("measures list", g)
	pos, err := a.parse(g, fs, "measures list", args)
	if err != nil {
		return a.helpOr("measures", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot measures")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	rows, err := c.measures(ctx, a.habitQuery(nil))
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
		fmt.Fprintln(a.Stdout, "No measures.")
		return nil
	}
	tbl := newTable("ID", "MEASURE", "VALUE", "7 DAYS")
	for _, r := range rows {
		value := r.Display
		if value == "" {
			value = "–"
		}
		tbl.add(cell{text: shortID(r.ID), style: styleCyan}, plain(r.Untrusted.Title), plain(value), plain(changeLabel(r)))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

// measureDetail is GET /api/v1/measures/{id} decoded.
type measureDetail struct {
	Measure  measureRow `json:"measure"`
	Readings []struct {
		Date      string  `json:"date"`
		Value     float64 `json:"value"`
		Mode      string  `json:"mode"`
		Untrusted *struct {
			Note string `json:"note"`
		} `json:"untrusted_text"`
	} `json:"readings"`
}

func measuresShow(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("measures show", g)
	pos, err := a.parse(g, fs, "measures show", args)
	if err != nil {
		return a.helpOr("measures", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot measures show <id|name>")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	rows, err := c.measures(ctx, a.habitQuery(nil))
	if err != nil {
		return err
	}
	m, err := resolveMeasure(rows, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	raw, _, err := c.do(ctx, http.MethodGet, "/measures/"+url.PathEscape(m.ID)+a.habitQuery(nil), nil, nil)
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var d measureDetail
	if err := json.Unmarshal(raw, &d); err != nil {
		return fmt.Errorf("decode measure: %w", err)
	}
	fmt.Fprintf(a.Stdout, "%s  %s\n", d.Measure.Untrusted.Title, d.Measure.Display)
	for _, x := range slices.Backward(d.Readings) {

		line := fmt.Sprintf("%s  %g", x.Date, x.Value)
		if d.Measure.Kind == "counted" && x.Mode == "" {
			line = fmt.Sprintf("%s  %+g", x.Date, x.Value)
		}
		if x.Untrusted != nil && x.Untrusted.Note != "" {
			line += "  " + preview(x.Untrusted.Note)
		}
		fmt.Fprintln(a.Stdout, line)
	}
	return nil
}

func cmdMeasure(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("measure", g)
	add := fs.Bool("add", false, "a counted measure: add the value to it instead of setting it")
	date := fs.String("date", "", "the day: YYYY-MM-DD, today or yesterday (default today)")
	note := fs.String("note", "", "a note on the reading")
	pos, err := a.parse(g, fs, "measure", args)
	if err != nil {
		return a.helpOr("measure", err)
	}
	if len(pos) < 2 {
		return usageErr("usage: " + measureUsage)
	}
	ref, value := strings.Join(pos[:len(pos)-1], " "), pos[len(pos)-1]
	body := map[string]any{"value": value}
	if *add {
		body["add"] = true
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
	if *note != "" {
		body["note"] = *note
	}
	if z := a.localZone(); z != "" {
		body["timezone"] = z
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	rows, err := c.measures(ctx, a.habitQuery(nil))
	if err != nil {
		return err
	}
	var own []measureRow
	for _, r := range rows {
		if !r.HabitNumber {
			own = append(own, r)
		}
	}
	m, err := resolveMeasure(own, ref)
	if err != nil {
		return err
	}
	raw, _, err := c.do(ctx, http.MethodPost, "/measures/"+url.PathEscape(m.ID)+"/readings", body, nil)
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
			NewDisplay string `json:"new_display"`
		} `json:"results"`
	}
	_ = json.Unmarshal(raw, &res)
	if len(res.Results) > 0 {
		fmt.Fprintf(a.Stdout, "%s: %s\n", m.Untrusted.Title, res.Results[0].NewDisplay)
	}
	return nil
}
