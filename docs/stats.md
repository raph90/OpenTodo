---
title: Stats
summary: "Follow an area of life with a score based on effort, measurements or other scores."
audience: user
section: Guides
specs: [stats]
screens: [goals/stats]
order: 55
---
# Stats

<picture><source srcset="images/goal-stats-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/goal-stats-light.webp" alt="The Stats tab: Nutrition 59, OK, up 4; Cardio fitness 47, OK, up 2; Focus 38, Bad; each with a small line of its last weeks."></picture>

Open **Stats** in the sidebar to track an area of life over time. Choose **New stat**, pick a kind and name it. Later you can edit everything but the kind.

## Effort stats

Choose where your score rests and how long effort lasts. In **Effects**, search for a source, set points and choose **Add**; closing saves changed points. A salad might add 2 to Nutrition and a pizza subtract 3. **±** makes points negative. A daily cap of +4 counts only the first two salads.

In **Effects**, **Undo** restores the last effect you removed.

| From | When | Points are |
|---|---|---|
| An [activity](activities.md) | each time you log it | per usual serving |
| A [habit](habits.md) | done, tiny or failed | per day; tiny is half of done unless you set it; an amount habit scales by how much of its goal you did; a failed or unticked day counts on that day |
| A task | when you complete it | once |
| A label or project | a task in it is done, or late | per task; late counts each whole day it stays late; sub-projects count |
| A [measure](measures.md) | it reads over or under a number | per day |

Effort scores stay between 0 and 100. Each change fades in two halves: one loses half its value in about five days, and **Effort lasts** sets how long the other half takes. **Set level…** sets a day's score. It still fades towards the resting level.

## Measured stats

Pick a measure, habit number or activity. Enter values for zero and 100, higher first if lower is better. Copying a goal's range doesn't link future edits. Scores can exceed 100 and stay blank without a reading.

An **Estimate** starts at your latest test. After seven days without a test or holding action, it fades towards the floor. Add Gym under **Held by**: a workout recovers a fifth of the gap and restarts the seven days.

**7-day average** smooths readings; a week without any carries the last average forward. Automatic measures and habit numbers use the latest value.

For activities, choose how many days to average. Weekly rates multiply the daily average by seven. **Confirm days with** counts only full habit check-ins, including zeroes. Otherwise finished days count, plus today once logged.

**Breakdown** shows the amounts behind a rate even when the score hasn't changed. Two occasions on one confirmed day give a rate of 14 per week, not 14 actual occasions. Logs marked **Not counted** are excluded.

## Composite stats and what changed

Core stats sit at the top. The arrow in a composite's icon place folds its members.

**More actions → Sort by score** puts the highest first, each level separately; stats without a reading come last.

**Made of** shows each member's score beside its name. Weights of 3 and 2 give Nutrition and Fitness 60% and 40% of Health. Scores above 100 count as 100; members marked **No reading** sit out.

The radar shows core scores or a composite's parts. Hover for band and change. Tick stats to compare them **Over time** across 1, 4 or 12 weeks. Open a sparkline for details. **Day**, **Week** and **Month** control the chart and **Breakdown**. In **Breakdown**, choose a row to open what moved the stat; an activity's row opens that day's logs, each editable. Composites show members' changes.

## Assistants, the API and the command line

Read scores with [MCP](mcp.md) (`list_stats`, `stat_summary`), [REST](api.md#stats) or [`ot stats`](cli.md#stats). Use IDs on encrypted accounts. MCP also sets up every kind of stat and what moves it (`add_effect`).
