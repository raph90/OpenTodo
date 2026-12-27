## Decisions

### D1. Four kinds, one grammar
The address stays `?<kind>=<id>` with the same id characters, so older clients keep the text and a plain-text write becomes a link as before. Kinds: `goal`, `stat`, `measure`, `activity`. An activity is a task (`habit_activity`); its own kind lets the link open Activities and read as an activity while an older link to the same task stays a task link.

### D2. Offered while the switch is on
Goals, stats and measures need Goals on; activities need Habits on. A stored link still resolves and opens with the switch off, as its page does.

### D3. Rank
They share the picker's ranking and its 8 rows; grouped after projects in the order goals, stats, measures, activities. In a shared project's note they are not offered (they are personal).

### D4. Go
`notelinks` learns the kinds; `get_note` fills a goal's, stat's or measure's title from the caller's own rows, an activity's from the task snapshot.
