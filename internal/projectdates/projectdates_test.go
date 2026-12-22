package projectdates

import (
	"strings"
	"testing"
)

func TestCheck(t *testing.T) {
	q1 := Dates{"2027-01-01", "2027-03-31"}
	cases := []struct {
		name     string
		own      Dates
		parent   *Dates
		children []Child
		want     string // a fragment of the refusal, "" when allowed
	}{
		{"undated", Dates{}, &q1, nil, ""},
		{"inside", Dates{"2027-01-10", "2027-02-28"}, &q1, nil, ""},
		{"on the edges", q1, &q1, nil, ""},
		{"start after deadline", Dates{"2027-02-01", "2027-01-01"}, nil, nil, "on or before"},
		{"starts early", Dates{"2026-12-31", "2027-02-01"}, &q1, nil, "2027-01-01 to 2027-03-31"},
		{"ends late", Dates{"", "2027-04-01"}, &q1, nil, "parent"},
		{"only a start, past the parent's deadline", Dates{"2027-04-01", ""}, &q1, nil, "parent"},
		{"undated parent", Dates{"2020-01-01", "2030-01-01"}, &Dates{}, nil, ""},
		{"parent with only a start: no end bound", Dates{"2027-02-01", "2029-01-01"}, &Dates{Start: "2027-01-01"}, nil, ""},
		{"parent with only a start: start bound", Dates{"", "2026-12-01"}, &Dates{Start: "2027-01-01"}, nil, "from 2027-01-01"},
		{"parent with only a deadline", Dates{"2026-01-01", ""}, &Dates{Deadline: "2027-01-01"}, nil, ""},
		{"holds its children", q1, nil, []Child{{Name: "Site", Dates: Dates{"2027-01-10", "2027-02-28"}}, {Name: "Open"}}, ""},
		{"leaves a child out", Dates{"2027-01-01", "2027-02-01"}, nil, []Child{{Name: "Site", Dates: Dates{"2027-01-10", "2027-02-28"}}}, `"Site"`},
		{"cleared dates hold any child", Dates{}, nil, []Child{{Name: "Site", Dates: Dates{"2027-01-10", "2027-02-28"}}}, ""},
	}
	for _, c := range cases {
		var parent *Child
		if c.parent != nil {
			parent = &Child{Dates: *c.parent}
		}
		got := Check(c.own, parent, c.children)
		if (c.want == "") != (got == "") || !strings.Contains(got, c.want) {
			t.Errorf("%s: Check = %q, want %q", c.name, got, c.want)
		}
	}
}
