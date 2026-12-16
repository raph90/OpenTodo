---
title: Stats
summary: "Scores from 0 to 100 for areas of your life, such as nutrition or focus, that what you do moves and that fade back when you stop."
audience: user
section: Guides
specs: [stats]
screens: [goals/stats]
order: 55
---
# Stats

<picture><source srcset="images/goal-stats-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/goal-stats-light.webp" alt="The Stats tab: Nutrition 59, OK, up 4; Cardio fitness 47, OK, up 2; Focus 38, Bad; each with a small line of its last weeks."></picture>

A stat is a score from 0 to 100 for an area of your life that you keep up rather than finish: Nutrition, Cardio fitness, Focus, Organisation. What you do moves it, and it drifts back to where it rests when you stop. Open **Goals → Stats**.

To reach a number by a date, use a [goal](goals.md); to record a number such as your weight, use a [measure](measures.md). [Goals, stats and measures](goals-stats-measures.md) compares the three.

## Make one

**New stat** asks for:

- a **name**, an icon and a colour;
- where it **rests at**: 50 unless you change it;
- how long **effort lasts**: **Days**, **Weeks** or **Months**;
- where the **bands** start: Bad at 20, OK at 40, Good at 60, Excellent at 80. Below Bad is Very bad.

## What moves it

On a stat's page, **Effects** lists what adds or takes away points. Pick what moves it, then the points:

| From | When | Points are |
|---|---|---|
| An [activity](activities.md) | each time you log it | per usual serving |
| A [habit](habits.md) | done, tiny or missed | per day; tiny is half of done unless you set it; an amount habit scales by how much of its goal you did; missed lands on the next day |
| A task | when you complete it | once |
| A label or project | a task in it is done, or overdue | per task; overdue counts each whole day it stays late; sub-projects count |
| A [measure](measures.md) | it reads over or under a number | per day |

A **cap** limits what one effect can add or take away in a day: Salad +2 a serving, cap +4, so a salad-only day adds at most 4.

## How it fades

Every day the score moves part of the way back to where it rests. Half of what you add fades quickly, in about five days; the other half fades at the speed of **Effort lasts**. So one pizza dents Nutrition for a few days, and months of runs keep Cardio fitness up for weeks after you stop. A score never goes below 0 or above 100.

## What moved it

A stat's page shows its chart with the bands behind it and, under **What moved it**, each day of the period with points: "Dec 14 · Pizza ×2 −6". The last line is the drift: what fading did over the period. The period (1, 4 or 12 weeks) is in the menu, shared with Measures.

## Two examples

**Nutrition**, resting at 55, effort lasts weeks:

- Pizza −3 a serving;
- Salad +2 a serving, cap +4;
- the habit "Cook dinner" +3 when done, −2 when missed.

**Organisation**, resting at 50, effort lasts days:

- #admin overdue −1 a task, cap −5;
- the project Home done +1 a task;
- the measure "Inbox" over 20 −2 a day.

## Assistants, the API and the command line

Assistants connected with [MCP](mcp.md) read stats with `list_stats` and `stat_summary`; the [REST API](api.md#stats) and [`ot stats`](cli.md#stats) do the same. Stats are made and changed in the app. On an account with end-to-end encryption, ask for a stat by id rather than by name.
