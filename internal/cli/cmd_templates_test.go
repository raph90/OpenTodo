package cli

import (
	"strings"
	"testing"
)

func TestTemplatesRoundTrip(t *testing.T) {
	h := newHarness(t)
	h.login()
	source := strings.TrimSpace(h.mustRun("add", "Ship a release"))
	id := strings.TrimSpace(h.mustRun("templates", "save", source))
	if got := strings.TrimSpace(h.mustRun("templates")); got != id+"\tShip a release" {
		t.Fatal(got)
	}
	copyID := strings.TrimSpace(h.mustRun("templates", "use", id))
	if copyID == source || h.task(copyID)["title"] != "Ship a release" {
		t.Fatal(copyID)
	}
	h.mustRun("templates", "delete", id)
	if got := strings.TrimSpace(h.mustRun("templates", "list")); got != "" {
		t.Fatal(got)
	}
}
