# Proposal

## Why

A goal measured by habits ignores today and, with a window, the whole current week, so checking in tonight's "Eat a home-cooked dinner" changes nothing on the Eat Well goal until next Monday. A skipped day is left out of the score like a rest day, so a week of three kept and three skipped dinners reads 100%. People log habits to see how they are doing now; the goal should move the moment they check in or skip.

## What Changes

- **The day and week in progress count as soon as they are settled.** For a goal measured by linked habits, today counts once it is checked in (done or tiny: kept) or skipped (missed); an unchecked today is left out until it ends. A habit with a weekly or monthly target counts its current period as kept as soon as the target is reached, and leaves it out until then.
- **A skipped day counts as missed in goals.** In a goal's score, a skipped habit day counts against the goal like a missed one. Days inside the person's current away period stay out. The habit's own streak and strength are unchanged.
- **Rolling windows end today.** A window of N weeks on a goal measured by linked items covers the last 7×N days up to today, not the last N finished weeks.
- **Average goals per week count the current week when it helps.** The week in progress joins the average once including it raises the value (lowers it for Below), so the window then covers it and the N−1 weeks before. Per-day Average goals already count today once it has a value; the fill never applies to today.
- The chart, status and a parent goal's total follow the same rules, so they move at once too.

Out of scope:
- Habit streak, strength and history views.
- Projects, labels and sub-goals measured by metrics, which already update live.
- Remembering away periods older than the current one (only the current one is stored).

ROADMAP: no row; follows `goal-average-metric`. No op-format change. No new environment variable.
