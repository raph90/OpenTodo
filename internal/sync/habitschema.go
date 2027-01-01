package sync

import (
	"encoding/json"
	"errors"
	"maps"
)

// The habit record entities (OpenSpec changes habit-targets D2, habit-times D2), kept out of
// ops.go so it stays within its length. Both live in their habit's scope (habitrecords.go).
var habitSchemas = map[string]map[string]Field{
	// habit_tally: one device's count toward a day of an amount habit (habit-targets D2),
	// id NameID(series_id:date:device); series_id, date and device never change.
	"habit_tally": {
		"series_id":  {Kind: kID, Default: `""`},
		"date":       {Kind: kDate, Default: `null`},
		"device":     {Kind: kString, Default: `""`},
		"count":      {Kind: kNumber, Default: `0`},
		"note":       {Kind: kString, Default: `""`, Content: true},
		"created_at": {Kind: kNumber, Default: `0`},
		"deleted_at": {Kind: kNullableNumber, Default: `null`},
		// Original series dates and occurrence state, stamped with a direct activity completion.
		"activity_restore": {Kind: kActivityRestore, Default: `null`},
		// Date moves replace an immutable tally. Retain one original identity and clock.
		"log_origin":   {Kind: kString, Default: `""`},
		"log_revision": {Kind: kNumber, Default: `0`},
		// The habit check-in this activity log was logged inside (fork change checkin-activities):
		// the check-in record's id; "" for a log of its own.
		"checkin_id": {Kind: kString, Default: `""`},
	},
	// habit_instance: one time of one day of a habit with two or more times (habit-times D2),
	// id NameID(series_id:date:time), time the set time; series_id, date and time never change.
	// outcome is open (moved, not done), done, tiny or skipped; moved_to the time it was moved to that day.
	"habit_instance": {
		"series_id":    {Kind: kID, Default: `""`},
		"date":         {Kind: kDate, Default: `null`},
		"time":         {Kind: kString, Default: `""`},
		"moved_to":     {Kind: kNullableString, Default: `null`},
		"outcome":      {Kind: kString, Default: `"open"`},
		"completed_at": {Kind: kNullableNumber, Default: `null`},
		"created_at":   {Kind: kNumber, Default: `0`},
		"deleted_at":   {Kind: kNullableNumber, Default: `null`},
	},
}

// init adds them to Schema; the op schema generator reads both literals (opschema_gen_test.go).
func init() {
	maps.Copy(Schema, habitSchemas)
}

// A restoration is data, not an arbitrary task patch. Only the fields the
// check-in can own are allowed, with the same constraints as the task.
func checkActivityRestore(raw json.RawMessage) error {
	invalid := errors.New("invalid activity restore snapshot")
	var s Entity
	if len(raw) > 1024 || json.Unmarshal(raw, &s) != nil || len(s) != 5 || checkBool(s["advanced"]) != nil {
		return invalid
	}
	if !validRestoreDue(s["due"]) || s["start"] == nil || s["deadline"] == nil ||
		orNull(checkStart)(s["start"]) != nil || orNull(checkDate)(s["deadline"]) != nil {
		return invalid
	}
	if string(s["record"]) == "null" {
		return nil
	}
	var record Entity
	if json.Unmarshal(s["record"], &record) != nil || len(record) != 5 || !validRestoreDue(record["due"]) {
		return invalid
	}
	if record["completed_at"] == nil || orNull(checkNullableNumber)(record["completed_at"]) != nil ||
		checkBool(record["skipped"]) != nil || checkBool(record["tiny"]) != nil || checkBool(record["failed"]) != nil {
		return invalid
	}
	return nil
}

func validRestoreDue(raw json.RawMessage) bool {
	if string(raw) == "null" {
		return true
	}
	var due Entity
	if checkDue(raw) != nil || json.Unmarshal(raw, &due) != nil {
		return false
	}
	for key := range due {
		if key != "date" && key != "time" && key != "tz" {
			return false
		}
	}
	return true
}
