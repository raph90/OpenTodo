# Design

## D1: Settled, not finished
The rule for the period in progress is "counts as soon as it is settled, never against the person before then". A day is settled when it has a check-in (done, tiny, skipped). A weekly-target period is settled as kept once its target is met; it cannot be settled as missed before it ends. An Average week is settled in the person's favour once it raises the value. This keeps the earlier promise that an unfinished period never lowers a goal, while showing progress at once.

## D2: Skips are misses in goals
People use Skip on habits like "Eat a home-cooked dinner" to say "not today". Goals count it as missed (`scoreHabitForGoal`), past and present. The away period writes skips too, so a skipped day inside the `away` pref's range stays out. Earlier away periods are not stored, so their skips count; accepted, noted in the docs.

## D3: Rolling window
`evaluateGoal`'s window for linked-item goals becomes `[today − 7N + 1, today]`, clipped to the goal's dates. Weekly-target habits keep calendar-week buckets inside it.

## D4: Average week
`averageOf` computes the value over finished weeks; if the current week has values and adding it moves the value toward the target's direction, it is added and the window start moves one week later so it still spans N weeks. The chart's last bucket is then the current week.
