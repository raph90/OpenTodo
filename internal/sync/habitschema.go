package sync

import "maps"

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
