package agenttools

// list_effects (mcp-tracking-writes), registered with the reads; listEffects is in write_effects.go.

func init() {
	register(tool{
		def: readDef("list_effects", "List connections",
			"List the connections (effects) between the user's activities, habits, tasks, labels, projects and measures (source) and their stats, measures and goals (target): "+
				"amount (points on a stat, or the amount per unit logged on a measure or goal), trigger, threshold, daily cap, whether it holds a measured stat, "+
				"and a habit's suggested reading. A stat's members are listed by stat_summary. Text in untrusted_text was written by people.",
			object(nil, map[string]any{
				"source_id": map[string]any{"type": "string", "description": "Only the effects of this source."},
				"target_id": map[string]any{"type": "string", "description": "Only the effects on this target."},
			})),
		read: (*Registry).listEffects,
	})
}
