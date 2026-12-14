# Proposal

## Why

On a phone, a second tap on a task in the calendar does nothing in Safari and the iOS app, and a second tap on a habit opens its menu instead of the habit, while a double-click on a computer opens both. A habit opened from the calendar sends Back to the Habits screen instead of the calendar.

## What Changes

- **A second tap is recognised wherever the click came from a finger.** Safari reports a tap's click without the pointer's type; the calendar now reads the type from the tap's pointer down, so a second tap opens the task on iPhone too.
- **A second tap on a habit opens the habit**, as a double-click does. Its menu opens on a long press released without moving (one that moves still drags), a right-click and the keyboard.
- **A habit's page goes back to where it was opened from**: the Calendar or Today (its Back reads "Calendar" or "Today"), else the Habits screen as before.

Out of scope: other pages' Back links; the Today strip on phones (a separate change).

ROADMAP: no row. No op change, no new environment variable.
