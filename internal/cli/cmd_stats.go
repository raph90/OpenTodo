package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// Stat commands (OpenSpec change stats, D5): list stats with their level,
// band and change, and show one stat's summary, through /api/v1/stats. The
// numbers are the server's, the same as every device's.

const statsUsage = "ot stats [--weeks 1|4|12]\not stats <id|name> [--weeks 1|4|12]"

// statRow is a stat as the stats route returns it.
type statRow struct {
	ID        string `json:"id"`
	Untrusted struct {
		Title string `json:"title"`
		Unit  string `json:"unit"`
	} `json:"untrusted_text"`
	Level                   *float64        `json:"level"`
	Band                    string          `json:"band"`
	Change                  float64         `json:"change"`
	Raw                     json.RawMessage `json:"-"`
	Kind, Read              string
	Estimate, Tested, Value *float64
	TestedOn                string `json:"tested_on"`
	Members                 []struct {
		Weight, Share float64
		Text          struct{ Title string } `json:"untrusted_text"`
	}
}

// statDetail is one stat's summary.
type statDetail struct {
	statRow
	Holds []struct {
		Text struct{ Source string } `json:"untrusted_text"`
	}
	Breakdown struct {
		Parts []struct {
			Points, Count float64
			StatID        string                        `json:"stat_id"`
			Text          struct{ Source, Stat string } `json:"untrusted_text"`
		}
		Drift, Other float64
	}
	Effects []struct {
		Trigger   string   `json:"trigger"`
		Points    float64  `json:"points"`
		Cap       *float64 `json:"cap"`
		Untrusted struct {
			Source string `json:"source"`
		} `json:"untrusted_text"`
	} `json:"effects"`
	Moved []struct {
		Date  string  `json:"date"`
		Total float64 `json:"total"`
	} `json:"moved"`
	Drift float64 `json:"drift"`
	Weeks int     `json:"weeks"`
}

func (s statRow) levelText() string {
	if s.Level == nil {
		return "—"
	}
	return strconv.FormatFloat(*s.Level, 'f', 0, 64)
}

func (d statDetail) changeLine() string {
	var parts []string
	for _, p := range d.Breakdown.Parts {
		if p.Points == 0 {
			continue
		}
		name := p.Text.Source
		if p.Count > 1 {
			name += " ×" + signed(p.Count)
		}
		name += fmt.Sprintf(" %+.0f", p.Points)
		if p.StatID != d.ID {
			name += " " + p.Text.Stat
		}
		parts = append(parts, name)
	}
	if d.Breakdown.Other != 0 {
		parts = append(parts, fmt.Sprintf("other %+.0f", d.Breakdown.Other))
	}
	if d.Breakdown.Drift != 0 {
		parts = append(parts, fmt.Sprintf("drift %+.0f", d.Breakdown.Drift))
	}
	return strings.Join(parts, " · ")
}

func bandLabel(b string) string {
	switch b {
	case "very_bad":
		return "Very bad"
	case "ok":
		return "OK"
	}
	if b == "" {
		return ""
	}
	return strings.ToUpper(b[:1]) + b[1:]
}

func signed(n float64) string {
	if n == 0 {
		return "0"
	}
	return strconv.FormatFloat(n, 'f', -1, 64)
}

func (c *client) stats(ctx context.Context, query string) ([]statRow, error) {
	raw, _, err := c.do(ctx, http.MethodGet, "/stats"+query, nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		Stats []json.RawMessage `json:"stats"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode stats: %w", err)
	}
	rows := make([]statRow, len(page.Stats))
	for i, r := range page.Stats {
		_ = json.Unmarshal(r, &rows[i])
		rows[i].Raw = r
	}
	return rows, nil
}

// resolveStat finds a stat by id, or by its name or the start of a word in it.
// On an encrypted account the server cannot read names, so a name is refused.
func resolveStat(rows []statRow, ref string) (*statRow, error) {
	q := strings.ToLower(strings.TrimSpace(ref))
	var hits, exact []*statRow
	encrypted := false
	for i := range rows {
		r := &rows[i]
		if r.ID == ref {
			return r, nil
		}
		// The table shows ids cut short: a unique start of one is enough.
		if strings.HasPrefix(r.ID, ref) {
			hits = append(hits, r)
			continue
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
			return nil, usageErr("this account uses end-to-end encryption, so names cannot be matched: use the id (see `ot stats --json`)")
		}
		return nil, usageErr("no stat matches %q (see `ot stats`)", ref)
	case 1:
		return hits[0], nil
	}
	names := make([]string, len(hits))
	for i, h := range hits {
		names[i] = h.Untrusted.Title
	}
	return nil, usageErr("%q matches more than one stat (%s); use more of its name or its id", ref, strings.Join(names, ", "))
}

func (r statRow) reading() string {
	if r.Estimate != nil && r.Tested != nil {
		return fmt.Sprintf("≈ %g %s (tested %g %s, %s)", *r.Estimate, r.Untrusted.Unit, *r.Tested, r.Untrusted.Unit, r.TestedOn)
	}
	if r.Value != nil {
		return fmt.Sprintf("%g %s", *r.Value, r.Untrusted.Unit)
	}
	if r.Kind == "measured" {
		return "No reading"
	}
	var names []string
	for _, m := range r.Members {
		names = append(names, fmt.Sprintf("%s %g (%.1f%%)", m.Text.Title, m.Weight, 100*m.Share))
	}
	return strings.Join(names, ", ")
}

func cmdStats(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("stats", g)
	weeks := fs.Int("weeks", 4, "the period the change is over: 1, 4 or 12 weeks")
	pos, err := a.parse(g, fs, "stats", args)
	if err != nil {
		return a.helpOr("stats", err)
	}
	if *weeks != 1 && *weeks != 4 && *weeks != 12 {
		return usageErr("--weeks must be 1, 4 or 12")
	}
	if len(pos) > 0 && (pos[0] == "list" || pos[0] == "ls") {
		pos = pos[1:]
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	query := a.habitQuery(url.Values{"weeks": {strconv.Itoa(*weeks)}})
	rows, err := c.stats(ctx, query)
	if err != nil {
		return err
	}
	if len(pos) == 0 {
		if g.json {
			list := make([]json.RawMessage, len(rows))
			for i, r := range rows {
				list[i] = r.Raw
			}
			return a.printJSON(list)
		}
		if len(rows) == 0 {
			fmt.Fprintln(a.Stdout, "No stats.")
			return nil
		}
		tbl := newTable("ID", "STAT", "LEVEL", "BAND", "CHANGE", "KIND", "READ", "VALUE OR MEMBERS")
		for _, r := range rows {
			tbl.add(cell{text: shortID(r.ID), style: styleCyan}, plain(r.Untrusted.Title), plain(r.levelText()),
				plain(bandLabel(r.Band)), plain(signed(r.Change)), plain(r.Kind), plain(r.Read), plain(r.reading()))
		}
		tbl.render(a.Stdout, a.color())
		return nil
	}
	s, err := resolveStat(rows, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	raw, _, err := c.do(ctx, http.MethodGet, "/stats/"+url.PathEscape(s.ID)+query, nil, nil)
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var d statDetail
	if err := json.Unmarshal(raw, &d); err != nil {
		return fmt.Errorf("decode stat: %w", err)
	}
	fmt.Fprintf(a.Stdout, "%s  %s  %s  (%s over %d weeks)\n", d.Untrusted.Title, d.levelText(), bandLabel(d.Band), signed(d.Change), d.Weeks)
	if line := d.changeLine(); line != "" {
		fmt.Fprintln(a.Stdout, line)
	}
	if info := d.reading(); info != "" {
		fmt.Fprintln(a.Stdout, info)
	}
	for _, h := range d.Holds {
		fmt.Fprintf(a.Stdout, "  Held by %s\n", h.Text.Source)
	}
	for _, e := range d.Effects {
		line := fmt.Sprintf("  %s %s", signed(e.Points), e.Untrusted.Source)
		if e.Trigger != "" {
			line += " (" + e.Trigger + ")"
		}
		if e.Cap != nil {
			line += fmt.Sprintf(", cap %s a day", signed(*e.Cap))
		}
		fmt.Fprintln(a.Stdout, line)
	}
	for _, m := range d.Moved {
		fmt.Fprintf(a.Stdout, "%s  %s\n", m.Date, signed(m.Total))
	}
	fmt.Fprintf(a.Stdout, "drift  %s\n", signed(d.Drift))
	return nil
}
