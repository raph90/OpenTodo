# Design

## D1. Web only

The tab reads the device's tasks, as a goal's plan does, and judges each item with `planStatus`. A period's figures therefore match the goal pages' weeks. No Go twin: plan scores are web-only by the goal-plans design.

## D2. Periods

A period is a calendar day, the user's week (`weekStartOf`) or a calendar month. `planPeriod(range, goals, tasks, ctx)` in `lib/goalPlan.ts` returns the period's items by goal and by day, each goal's kept, counted and pending, and the totals, where an item on two plans counts once. The period and the grouping are device preferences; the period's position is not stored, so the tab opens on the current period.

## D3. Rows

A row is the goal plan's item row: the round tick (`completePlanned`), the title, "Missed" or "Away", and a menu. The menu offers Move to today for a missed item (`movePlanned`) and the goal's page. By goal, a row in Week or Month names its day; by day, it names its goals.

## D4. Goals shown

Goals with an end date whose plans have an item in the period, in the Goals list's order. Every workspace's tasks count, as on a goal's plan.

## D5. Planning from the tab

The tab reuses the goal page's panel. Without a goal of its own the panel shows a For picker, and its keyboard days are the shown period's. The tab has no goal per day, so while the panel is open it lists every day of the period by day, and a drop plans for the panel's goal.
