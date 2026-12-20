## Decisions

**D1. A set is an entry.** A hand-set level reuses `goal_metric_entry` (mode "set", the measures' own word) with a new `stat_id`, so it syncs and undoes like a reading. In the level loop the day's points apply first, then both parts become half of (value − baseline), so the set fades at the stat's own speeds. The Go twin `LevelsSet` and a shared vector keep both sides equal.

**D2. A one-off is an activity.** Effects, logs, measures, goals and stats already read activities, so a one-off is an activity with `habit_one_off`. `isOpenActivity` still counts it; the new `isListedActivity` (Go `IsListedActivity`) is what lists, pickers and name matches use. The task, its effects and its log are one batch, so one Undo removes all of it.

**D3. Heat ramp from the text colour.** Each hue's text colour already clears the surface at 4.5:1 in both themes; 45, 62, 80 and 100 % of it in the surface keep the least step at 2:1 or more against the surface and an empty day for all twelve hues (lowest: light yellow, 2.27 and 2.08).
