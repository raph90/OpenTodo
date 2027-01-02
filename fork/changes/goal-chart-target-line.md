# Goal chart target line

**What differs:** A goal's chart runs from its start to its target date (start to today or the last entry, at least a week, without one) with a dashed on-pace line: a metric goal in its unit (latest: start value to target; total: cumulative; running average: level at the target), any other goal 0 to 100 %. The solid line is real data only (entries, running sum, individual readings with a separate mean; progress now for linked items), replacing the synthetic ramp; the target's value and date at the right edge, a today marker, a status line ("Today 86 kg · on pace 84.7 kg · 1.3 kg behind pace"), and a tooltip per point on hover, focus or tap. Chart data in `web/src/lib/goalChart.ts` (kept out of the entry chunk), drawn by `GoalChart.tsx`; nothing stored. Edits upstream's `lib/goals.ts`: removes `series`/`GoalPoint` from `evaluateGoal` and the string "Progress {pct}% against expected {exp}%" from every catalog

**Why:** The chart showed a made-up ramp to today, with nothing to track against

**Upstream:** Fork only; to propose upstream
