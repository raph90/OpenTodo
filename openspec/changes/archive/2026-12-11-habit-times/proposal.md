## Why

A habit's times and its reminders are one thing today. The form's "Remind at" and "Also at" write reminder rows, and the fork draws a habit row and a calendar block at each reminder time (habit-reminder-instances). So a habit done once a day with several nudges looks like several things to do, a habit done several times a day without nudges gets no rows, and only an amount habit counts each time (its tally). A plain habit with four times is kept by one check-in, and none of its times can be moved or put in a slot on its own.

## What changes

A habit gets **times**: one or more times of the day, each an *instance* of that day. Reminders become one setting relative to those times (off, at the time, or 5, 10, 15 or 30 minutes before).

- A habit with no time or one time behaves as it does now.
- With two or more times, each instance is checked in, done tiny or skipped on its own. The day is kept when every instance is done (tiny when any was tiny); a skipped instance means the day is not kept; "Skip this day" still excuses the whole day. A partly done day shows its share ("2/3") and counts as missed once it is over.
- An instance can be moved to another time of its day, or put in a calendar slot, for that day only.
- Today keeps a row per instance still to do and the habit's card with its share; the calendar draws a block per instance; the Habits page draws a partly done day as a share-filled mark.
- A reminder stays quiet for an instance that is done or skipped, and follows an instance that was moved.

## Scope

- In: the `habit_times` field (web, sync, server), instance records, the form's Times and Remind, Today, the calendar, the Habits page, slots, the push service's instance check, desktop and phone.
- Out: MCP tools and `ot` output (they keep reporting days, not instances), moving an instance to another day, a reminder setting per time, nudges between times.

Builds on the fork's habit rows (today-timeline), habit-reminder-instances, today-slot-rows and habits-in-slots. One new synced field (`habit_times`); no new entity, route or dependency. Upstream keeps a habit's extra times as reminders (#2459), so this is a fork-only difference.
