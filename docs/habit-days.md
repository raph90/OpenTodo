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

A habit's page (open it from its title on the [Habits screen](habits.md)) shows how often it repeats, its anchor, notes, tiny version, numbers and month. At its top, **Check in**, **Tiny version** and **Skip** log today. **Edit** in its **⋯** menu changes the habit.

## The tiny version and the anchor

The **tiny version** is the two-minute form of the habit, for hard days ("One page"). Logging it counts as done for every number, and the day shows half filled. A reminder for a habit with a tiny version says so: "Read", with "One page is enough".

The **anchor** is the moment the habit follows ("After dinner", "After coffee"). It shows under the habit's title. Both are set with **Edit** in the habit's menu and are encrypted on an [end-to-end encrypted](e2ee.md) account.

## The thread and the numbers

The thread draws each scheduled day of the last seven: filled for done, half filled for the tiny version, a dash for skipped, a cross for failed, an empty circle for missed and a ring for today. A solid line joins kept days, a dotted line crosses a skip, and a miss has no line; two misses in a row leave only a thin line. Days the habit does not repeat on are blank. Each day is announced by date and state.

- **Kept**: done days (the tiny version included) among the last seven scheduled days before today's occurrence, "6 of 7". For a weekly habit that is its last seven sessions.
- **Strength**, on the habit's page, from 0 to 100: a moving average over the scheduled days, so one miss after a long run lowers it a few points only, and a habit kept three times a week means the same as one kept daily.
- **Streaks**, on the habit's page: the current and best run of scheduled days kept; a skip keeps the chain, a failure ends it.
- **Back on track** shows after a kept day that follows two or more misses.

Offline too, [habits with a time zone](recurrence.md#habits) count toward your local day and targets, using your chosen day start. Notes stay with the original check-in.

## The year

Under the month, the page shows the last 53 weeks as [Statistics](statistics.md) shows a year: a column per week in the habit's colour, filled for done, half for the tiny version, a dash for a skip, a cross for a failure and a dashed edge for a miss.

## Fix a past day

Choose a past scheduled day in the thread or month grid for **Done**, **Tiny version**, **Skipped** (excused), **Failed** (counts against it everywhere) or **Clear** (**Slipped**, **Skipped**, **Clear** when avoiding); for an overdue habit, every day up to yesterday. Only the overdue day moves the habit on. Clearing removes the entry from Completed and the day reads as missed, or clean on an avoidance habit.

To remove a future check-in, skip or open occurrence, pick its date in the month grid, then **Clear**. Other future dates stay read-only. Changes work offline, offer **Undo** and leave the next due date alone.

## Graduate a habit

When a habit has stuck, **Graduate** in its page's **⋯** menu takes it out of every list, the calendar and reminders, and keeps its history. The Habits screen's **Graduated** group lists it with how long it was kept ("Kept for 94 days"). **Resume** brings it back from today: the days in between read as not scheduled, not missed. Graduating never completes or deletes the task.

Assistants, scripts, the terminal and routines log habits too: [Habits from elsewhere](habits-elsewhere.md).
