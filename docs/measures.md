---
title: Measures
summary: "Numbers you track over time, such as body weight or savings: readings, running totals, numbers recorded from your tasks and your habits' numbers, with a chart and a history."
audience: user
section: Guides
specs: [measures]
screens: [measures]
order: 53
---
# Measures

<picture><source srcset="images/measures-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/measures-light.webp" alt="The Measures tab: Body weight, Savings, Squat 1RM, Sleep and Overdue tasks, each with its change over four weeks, a small chart and its value."></picture>

A measure is a number you track over time: your body weight, your savings, the tasks in your Inbox. Open **Goals and stats → Measures**. A [goal](goals.md) can read a measure, so one number can serve several goals.

## Kinds

- **Reading**: the latest reading is the value, such as body weight or a one-rep max.
- **Running total**: amounts add up, such as savings; [activities](activities.md) can add to one each time you log them. **Add** puts an amount on it (negative to take one off); **Set** gives the total outright, and later amounts add to that.
- **From tasks**: OpenTodo records one reading a day, so there is nothing to type. It counts tasks in the Inbox, due on earlier days, open, completed in the last 7 days, the share of the week's completed tasks, or the time tracked in the last 7 days, in all tasks, a project, a label or a saved view; or the days since you last kept a habit, optionally only logs whose note contains a word. It records missed days, up to a week back, once the server runs again.

A measure has a unit (kg, km, £, steps; a currency symbol goes before the number), decimal places (0 to 3), a format (a number, hours and minutes shown as `7h 20m`, or a percent) and which way is better, so a fall in weight shows as an improvement.

## The Measures tab

Each measure shows its value, its change over the period and a small chart of it. The change is green when it moves the better way. Choose 1, 4 or 12 weeks in the page menu; this device remembers it, and which tab you last used.

Add labels when creating or editing a measure. In **More actions**, sort by name or choose **Group by category**. Measures appear under each visible label or **Uncategorised**. Choose **Ungrouped** for one list. This device remembers your choices.

Your habits' numbers appear under **From habits** once a goal reads one: a habit's streak, strength, kept rate over 4 weeks, and its amount or value. OpenTodo computes them from your check-ins, so they have no input.

In the [habit](habits.md) editor, open **Measures at check-in** and search by name under **Add measure**. Each linked measure has an optional preset. A read measure records the value; a counted measure adds the amount. Both appear in measure history. Automatic measures do not accept these readings.

## A measure's page

Type a reading in the measure's terms (`81.6`, `£50`, `7h 20m`, `40%`), with a day up to today and an optional note. The page shows the value and its change over 4 weeks, the goals that read it, a chart of the last 90 days and every reading. **Edit** on a reading corrects or deletes it; a deleted reading or measure comes back with **Undo**. Deleting a measure hides its readings from the goals that read it.

## In a goal

In a goal's form, **Measure** picks an existing measure or one of a habit's numbers, so the goal's unit and readings come from it. A new goal with its own unit makes a measure of its name. Values logged on the goal's page are readings of its measure.

## Assistants, the API and the command line

Assistants connected with [MCP](mcp.md) read measures with `list_measures` and `get_measure`, record with `record_measure` (by name: "squat 92.5") and add one with `create_measure`; the [REST API](api.md#measures) and [`ot measures`](cli.md#measures) do the same. A measure from tasks refuses a reading, as does a day after today.
