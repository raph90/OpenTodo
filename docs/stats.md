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

Open **Goals and stats → Stats** to track an area of life over time. Choose **New stat**, pick a kind and give it a name. You can edit the name, colour, icon and band boundaries later. The kind stays fixed.

## Effort stats

Choose where your score rests and how long effort lasts. Open **Effects**, search for a source, set points and choose **Add**. Closing saves valid changes to existing points but discards unfinished additions. A salad might add 2 to Nutrition and a pizza subtract 3. A daily cap of +4 counts only the first two salads.

If you remove an effect, choose **Undo** in **Effects** to restore the last removal before you close the dialog.

| From | When | Points are |
|---|---|---|
| An [activity](activities.md) | each time you log it | per usual serving |
| A [habit](habits.md) | done, tiny or failed | per day; tiny is half of done unless you set it; an amount habit scales by how much of its goal you did; marking failed counts immediately, an unattended day counts the next day |
| A task | when you complete it | once |
| A label or project | a task in it is done, or late | per task; late counts each whole day it stays late; sub-projects count |
| A [measure](measures.md) | it reads over or under a number | per day |

An effort score stays between 0 and 100. Half the points fade in about five days. The rest fade over days, weeks or months, depending on **Effort lasts**. As the points fade, your score returns towards its resting level.

## Measured stats

Pick a measure or a habit number. Enter the readings worth zero and 100 points, or copy a goal’s start and target. Later edits to the goal leave the range alone. If lower is better, enter the higher number first. Measured scores can exceed 100. Until you log a reading, the score stays blank.

For Strength, set zero to 60 kg and 100 to 90 kg. An **Estimate** starts at your latest test. After seven days without a test or a holding action, it fades towards the floor, initially 60 kg. Choose **Held by** to add Gym. A workout recovers a fifth of the gap to your test and restarts the seven days.

Choose **7-day average** to smooth out readings. If the week has no readings, the previous average carries forward. Automatic measures and habit numbers always use the latest value.

## Composite stats and what changed

Core stats sit at the top. Use the arrow beside a composite to fold or reveal its members.

Choose **More actions → Sort by score** to see the highest scores first. Composites stay above other stats, and each composite sorts its own members. Stats without a reading come last in their group. Turn sorting off to return to the original order.

**Made of** shows each member's score beside its name. Weights of 3 and 2 give Nutrition and Fitness 60% and 40% of Health. Scores above 100 count as 100; members marked **No reading** sit out.

Tick stats to compare their lines **Over time**. Your device remembers your choices. Use the menu to switch between 1, 4 and 12 weeks. Open a row’s sparkline to see which actions contributed to the change. Drift shows the effect of fading. Open the stat for details by day.

## Assistants, the API and the command line

Read scores with [MCP](mcp.md) tools `list_stats` and `stat_summary`, the [REST API](api.md#stats) or [`ot stats`](cli.md#stats). On an encrypted account, use the stat ID. Make changes in the app.
