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

## Link a habit

Edit a habit. Choose **Activities at check-in → Add activity**. Reaching the full daily goal logs one usual serving. Taking back the check-in removes only that serving.

Enable **Also check in this habit** to complete the day from an activity log. If you log on two devices offline, both entries stay, but they fill the remaining daily amount only once.

## Link a task

Choose **Task actions → Link activity…**. Completion logs one serving per occurrence and checks in opted-in habits. Reopening removes only that task’s serving. Logging the activity never completes a task.

## Log one

Add labels when creating or editing activities. **More actions** sorts by name or groups by label (category) or each stat the activity moves or holds. **Uncategorised** or **No stat** comes last. Logs count once. This device remembers your choices.

- Tap an activity to open its page without logging.
- Tap **+** to log the usual amount. Tap **Undo** to remove it.
- **Long press**, right-click or press the context-menu key to enter an amount, day and optional note. You can also open an activity and choose **Log**.
- **Log activity…** in the command menu takes a name and an amount: `choc 45`.
- Activities under the days on **Habits** work the same way, even on phones.

Open an activity to see this month and the last 53 weeks. Stronger shades mean larger amounts. Tap a square or use the arrow keys to read the day's total.

**History** shows each new log with its note. Offline logs add up on sync. Tap a day in **History** or a total under **Today** or **Yesterday** to correct it. Reductions affect this device's newest entries first.

Tap an entry beside the pencil to edit its amount, day or note. **Delete** removes that entry. **Undo** restores it. Correct older logs by device and day.

## Track time

Use the timer beside an activity. Add past time under **Time entries** on its page. [Tracking time](time-tracking.md) never logs an amount or checks in a habit.

## What an activity moves

On an activity's page, **Moves** says what each unit logged adds:

- **To a running total** ([Measures](measures.md)): each Takeaway adds £14 to Takeaway spend. The measure's history shows "Takeaway ×2 · +£28" on the days you had one.
- **To a goal from activities** ([Goals](goals.md)): an Average goal whose daily value is the sum of what its activities add, such as "≤ 600 treat kcal a day" with Chocolate at 5.3 kcal a gram. A day with nothing logged counts as 0. Pick the activities in the goal's form under **From activities**.

An activity can also move a [stat](stats.md) by points a serving. A negative amount takes away. Deleting an activity removes its amounts from every measure and goal, and **Undo** brings them back.

## Assistants, the API and the command line

Assistants connected with [MCP](mcp.md) list activities with `list_activities`, add one with `create_activity` and log one with `log_activity` (by name: "takeaway"); the [REST API](api.md#activities) and [`ot log`](cli.md#activities) do the same. A day after today, an amount of zero and a name that matches more than one activity are refused. On an account with end-to-end encryption, log by id rather than by name.
