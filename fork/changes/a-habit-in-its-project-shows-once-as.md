# A habit in its project shows once, as its habit row

**What differs:** While Habits is on, a project's list draws an open habit as Today's habit row (its circle with the day's share, kept or skipped; project, estimate and streak; the check-in, which adds a step for an amount habit; the title opens the habit), in the series task's own place: it still drags within its section and opens the task's menu on a right-click or hold. The habit's occurrence records (moved entries, done or skipped days) are not listed, also with completed tasks shown (`lib/projectHabits.ts`, `ProjectHabitRow`, `HabitEntryRow`'s binding). Upcoming, Anytime and search are unchanged

**Why:** A habit showed as a task row beside its moved entry and records

**Upstream:** Fork only
