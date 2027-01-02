package agenttools

// list_activity_logs (mcp-tracking-writes), registered with the reads; read in write_activity_logs.go.

func init() {
	register(tool{
		def: readDef("list_activity_logs", "List an activity's logs",
			"List an activity's logs (see list_activities) from from to to (default: the last 30 days), newest first: id, log_id (the id it keeps when moved, as link_activities names it), date, amount, note and, "+
				"for a log another activity writes through a link, that activity (from_activity), which is changed there. Text in untrusted_text was written by people.",
			object([]string{"id"}, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Activity id."},
				"from":     map[string]any{"type": "string", "format": "date"},
				"to":       map[string]any{"type": "string", "format": "date"},
				"timezone": timezoneProp,
			})),
		read: (*Registry).listActivityLogs,
	})
}
