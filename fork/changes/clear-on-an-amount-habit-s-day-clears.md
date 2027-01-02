# Clear on an amount habit's day clears its tallies

**What differs:** Clear on a past day of an amount habit (app and `log_habit` state `clear`) also zeroes that day's `habit_tally` rows in the same batch as the record tombstone, so one Undo restores both; a day with tallies and no record can be cleared (`planPastDay`, `habits.PlanClearTallies`)

**Why:** Clear only tombstoned the record, and the day re-read as done from its tallies

**Upstream:** Same bug on `upstream/main`; pull request not yet opened, offered as a follow-up (same commit cherry-picked)
