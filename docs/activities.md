---
title: Activities
summary: "Things you log in amounts whenever they happen, such as a takeaway or 20 g of chocolate, and the measures and goals they move."
audience: user
section: Guides
specs: [activities]
screens: [activities]
order: 54
---
# Activities

<picture><source srcset="images/activities-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/activities-light.webp" alt="The Activities tab: Chocolate, Takeaway, Coffee and Saved, each with what it moves and today's amount, then today's and yesterday's totals."></picture>

An activity is something you log whenever it happens: a takeaway, a coffee, 20 g of chocolate, £50 saved. A [habit](habits.md) is something you mean to do on a schedule, and it has a streak; an activity has neither. Open **Habits → Activities**.

## Make one

**New activity** asks for a name, the usual amount **+** logs, and a unit. For example:

- **Chocolate**, 20, g
- **Doomscrolling**, 30, min
- **Takeaway**, 1, no unit

## Log one

Add labels when creating or editing an activity. In **More actions**, sort by name or group by category (each label) or stat (each stat it moves or holds). **Uncategorised** or **No stat** comes last. Daily totals count each log once. This device remembers your choices.

- Tap an activity to open its page without logging.
- Tap **+** beside its name to log the usual amount. **Undo** in the message takes it back.
- **Long press**, right-click or press the context-menu key to enter an amount, day and optional note. You can also open an activity and choose **Log**.
- **Log activity…** in the command menu takes a name and an amount: `choc 45`.
- On the Habits screen, the activities under the days work the same way, including on phones.

Open an activity to see this month and the last 53 weeks. Stronger shades mean larger amounts. Tap a square or use the arrow keys to read the day's total.

Read your notes in **History**. Each new app log has its own entry. Older logs stay grouped by day. Logs made offline add up when they sync. Tap a day's total under **Today** or **Yesterday**, or a day in an activity's history, to correct it. Reducing the total adjusts the newest entries from this device first.

Tap a **History** entry beside the pencil to change the amount, day or note. Choose **Delete** to remove just that entry. **Undo** restores the previous log. Earlier logs can be corrected as a group for each device and day.

## What an activity moves

On an activity's page, **Moves** says what each unit logged adds:

- **To a running total** ([Measures](measures.md)): each Takeaway adds £14 to Takeaway spend. The measure's history shows "Takeaway ×2 · +£28" on the days you had one.
- **To a goal from activities** ([Goals](goals.md)): an Average goal whose daily value is the sum of what its activities add, such as "≤ 600 treat kcal a day" with Chocolate at 5.3 kcal a gram. A day with nothing logged counts as 0. Pick the activities in the goal's form under **From activities**.

An activity can also move a [stat](stats.md) by points a serving. A negative amount takes away. Deleting an activity removes its amounts from every measure and goal, and **Undo** brings them back.

## Assistants, the API and the command line

Assistants connected with [MCP](mcp.md) list activities with `list_activities`, add one with `create_activity` and log one with `log_activity` (by name: "takeaway"); the [REST API](api.md#activities) and [`ot log`](cli.md#activities) do the same. A day after today, an amount of zero and a name that matches more than one activity are refused. On an account with end-to-end encryption, log by id rather than by name.
