# Design

## Context

`statViews` supplies the current numeric level or `null`. `StatsTab` builds a hierarchy with shared members and recovers roots for cycles. `GoalsScreen` already provides a menu on desktop and phone.

## Goals / Non-Goals

Change the rendered row order only. Leave the model, cycle recovery, chart lines, APIs and saved stat positions alone.

## Decisions

- Add a checked score-sort choice to the existing Stats menu. Use device storage like the period choice, with sorting off by default. No extra chrome, shortcut, sidebar item, scroll area or task property is needed.
- Build the default hierarchy first, then stably sort copies of its sibling lists. Rank the roots by score alone, a composite among the rest (the owner asked for strict score order on 2026-12-22). Within each composite, rank the members without changing their membership. Sorting model inputs instead could change cycle recovery, line colours and other consumers.
- Compare `summary.level` rather than period change, band or formatted text. A missing reading is not zero. Return equal for ties so existing sibling order wins.

## Risks / Trade-offs

- Sharing a member or folding a branch could change what the chart shows if chart data were sorted too. Keep selection and chart inputs independent of row sorting.
- Two distinct levels may display the same rounded number. Rank by the underlying numeric level, not the display precision.

No new dependency, data field or migration is needed.
