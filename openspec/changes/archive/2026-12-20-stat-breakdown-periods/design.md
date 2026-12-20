# Design

## D1. Read from the worked-out view

`rangeBreakdown(view, views, effects, range, today)` uses what `statViews` already computed: the levels and, for an effort stat, its points by day. The change is the level at the period's end (today at the latest) less the level the day before it starts (the baseline, or the first reading, when the stat is newer). An effort stat sums each source's points in the period and leaves the rest to drift; a measured stat has one part named after its measure; a composite scales each member's breakdown over the same period by its share, as the rolling breakdown does. `breakdown()` merges parts and computes the rounding leftover.

## D2. Layout

A heading with a Day / Week / Month segmented control, then a card: ‹ period name ›, rows sorted by size with the points right-aligned and coloured, Fading muted, and the change last. Week is the default. The next arrow stops at the current period, the previous one at the stat's first day.
