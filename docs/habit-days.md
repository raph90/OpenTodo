---
title: A habit's days
summary: The tiny version and the anchor, the thread of the last seven days, kept, strength, streaks and total kept days, the year, fixing a past day and graduating a habit.
audience: user
section: Guides
specs: [habits]
screens: []
order: 52
---
# A habit's days

<picture><source srcset="images/habit-page-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/habit-page-light.webp" alt="A habit's page: its title with how often, the part of the day and the anchor, Check in, its notes, the tiny version, strength, kept, streak and best, and the month grid of done days."></picture>

Select a title on the [Habits screen](habits.md) to see its schedule, notes and history. Log today at the top. Choose **⋯ → Edit** to change the habit.

## The tiny version and the anchor

The **tiny version** is a two-minute step for hard days, like reading one page. Reminders include it. A tiny day shows half filled but counts as done.

The **anchor** under the title says when to start, like "After dinner". [Encrypted accounts](e2ee.md) protect both fields.

## The thread and the numbers

The thread shows seven days: filled for done, half for tiny, a dash for skipped, a cross for failed, an empty circle for missed and a ring for today. Unscheduled days are blank. A solid line joins kept days; a dotted line crosses skips. Each mark announces its date and state.

- **Kept**: days done among the last seven scheduled days before today. For weekly habits, the last seven sessions.
- **Strength**: a moving average from 0 to 100 over scheduled days. One miss after a long run costs only a few points.
- **Streaks**: your current and best runs of scheduled days kept.
- **Back on track** shows after a kept day that follows two or more misses.

Offline too, [habits with a time zone](recurrence.md#habits) count toward your local day and targets, using your chosen day start. Notes stay with the original check-in.

## The year

The year shows 53 weeks in the habit's colour, one column per week as in [Statistics](statistics.md). It uses the thread's marks, with a dashed edge for misses.

## Fix a past day

**Edit → Start date** extends history without rescheduling. Unmarked past days count as missed on Build or clean on Avoid. Clear the date to start at the first record or current occurrence, whichever came first. Entries stay intact.

Choose a scheduled day in the thread or month grid. Overdue Build habits allow any day through yesterday.

- **Build:** choose **Done**, **Tiny version**, **Skipped**, **Failed** or **Clear**. Only marking the overdue day moves the habit on. Clearing a past check-in removes it from Completed and the day reads as missed.
- **Avoid:** choose **Slipped** or **Skipped**. **Clear** restores a clean day. None of these actions moves the schedule or logs a serving of a linked activity.
- **Skipped** excuses the day. It neither adds to nor breaks your streak, and it stays out of goals and trends.

**Failed** and **Slipped** break your streak immediately. Each counts once in strength, goals, trends and stats that track misses. Switching modes changes the name, not the record.

**Clear** removes a future entry from the month grid without rescheduling. Other future dates stay read-only. **Undo** works offline.

## Graduate a habit

Choose **⋯ → Graduate** to stop reminders and remove the habit from lists and the calendar without completing or deleting it. **Graduated** keeps its history and total days kept. **Resume** restarts today; the gap stays unscheduled.

Assistants, scripts, the terminal and routines log habits too: [Habits from elsewhere](habits-elsewhere.md).
