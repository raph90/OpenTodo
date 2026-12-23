package httpapi

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// trackerSectionTabs are the lists a tracker section can belong to (OpenSpec
// change tracker-sections): the app shows a section only in one of these.
var trackerSectionTabs = []string{"activities", "measures"}

// trackerSectionWriteOK refuses a REST write whose tab names no list, which
// would make a section neither tab shows. The op schema stays permissive.
func trackerSectionWriteOK(w http.ResponseWriter, body map[string]json.RawMessage) bool {
	raw, has := body["tab"]
	if !has {
		return true
	}
	var v string
	if json.Unmarshal(raw, &v) != nil || (v != trackerSectionTabs[0] && v != trackerSectionTabs[1]) {
		writeError(w, http.StatusBadRequest, "invalid_input", `tracker_section.tab must be one of "activities", "measures"`)
		return false
	}
	return true
}

// trackerSectionDeleteOps moves the section's activities and measures to "No
// section" in the same batch as its deletion, as deleting it in the app does.
func (s *Server) trackerSectionDeleteOps(ctx context.Context, uid, sectionID string, ts int64) ([]opsync.Op, error) {
	var ops []opsync.Op
	for _, entity := range []string{"task", "measure"} {
		rows, err := s.sync.List(ctx, uid, entity, false)
		if err != nil {
			return nil, err
		}
		for _, row := range rows {
			if idOf(row["tracker_section_id"]) != sectionID {
				continue
			}
			ops = append(ops, opsync.Op{ID: ids.New(), Entity: entity, EntityID: idOf(row["id"]), Field: "tracker_section_id",
				Value: json.RawMessage("null"), TS: ts, Device: serverDevice})
		}
	}
	return ops, nil
}
