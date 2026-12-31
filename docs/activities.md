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

<picture><source srcset="images/activities-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/activities-light.webp" alt="The Activities tab: a table of Chocolate, Takeaway, Coffee and Saved with today's, this week's and this month's amounts, a trend and what each moves, "></picture>

Activities have no schedule or streak. Log them whenever they happen. Open **Habits → Activities**: a table of amounts today, this week and this month.

## Make one

Choose **New activity**. Enter a name, usual amount and optional unit.

Pick an icon and colour now or in **Edit**. **Automatic** uses the name’s first emoji or initial and assigns a colour.

## Link a habit

Edit a habit. Choose **Activities at check-in → Add activity**. Reaching the full daily goal logs one usual serving. Taking back the check-in removes only that serving.

With **Also check in this habit**, two logs fill the habit once until you undo both.

## Link a task

On the task, choose **Add → Activity**; the task’s **Effects** line then names the activity. For a new linked task, select the calendar on the activity’s row. **Add → Stat** gives the task points on a stat when it is done. Completion logs one serving per occurrence and checks in opted-in habits. Reopening removes only that task’s serving. Logging the activity never completes a task.

## Log one

Add labels and a **Section** in the editor. **More actions** sorts by name or groups by section, label or stat. Grouped by section, **Add section** makes one, and its menu renames, moves or deletes it. This device remembers your choices.

- Tap an activity to open its page.
- Tap **+** to choose the amount, day and optional note. **Log** saves it; **Undo** removes it.
- On a phone, a row's **⋯** menu logs, asks for an amount, tracks time or schedules a task.
- Type in **Search activities**. Enter logs the top match immediately; **+** lets you choose the day.
- **Long press**, right-click or press the context-menu key to enter an amount, day and optional note. You can also open an activity and choose **Log**.
- **Log activity…** in the command menu takes a name and an amount: `choc 45`.
- For something that happens once, choose **More actions → Log a one-off…**: name it, pick the day and what it moved. It stays out of your list but shows under **One-offs** for two days.

## Several at once

Ctrl-click, ⌘-click or press Space to tick activities; on a phone, swipe right. **Actions** logs each usual amount, moves them to a section or labels them, with one **Undo**.

An activity's page maps the last 53 weeks; tap a square to read its total.

**History** shows each new log with its note. Tap today's amount in the table, or a day in **History**, to correct it. Reductions take this device's newest entries first.

The pencil beside an entry edits its amount, day or note, or deletes it.

## Track time

Use the timer beside an activity. Add past time under **Time entries** on its page. [Tracking time](time-tracking.md) never logs an amount or checks in a habit.

## What an activity moves

**Moves** shows what each unit adds:

- **Running total** ([Measures](measures.md)): each Takeaway adds £14 to Takeaway spend. Two add £28.
- **Average goal** ([Goals](goals.md)): choose **From activities** and pick activities. For “≤ 600 treat kcal a day”, Chocolate adds 5.3 kcal per gram. Days without logs count as 0.

Each serving can add or subtract [stat](stats.md) points. Deleting an activity removes its amounts from every measure and goal. **Undo** restores them.

## Assistants, the API and the command line

[MCP](mcp.md) offers `list_activities`, `create_activity` and `log_activity`. See also the [REST API](api.md#activities) and [`ot log`](cli.md#activities). Use a positive amount, a date through today and an unambiguous name. With end-to-end encryption, log by ID.
