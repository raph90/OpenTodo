---
title: Calendar events in Today
summary: "Show the day's appointments from your subscribed calendars above Today's tasks: turning it on, what the agenda shows, and how it works offline."
audience: user
section: Guides
specs: [today-agenda, calendar-feeds, task-list-presentation]
screens: []
order: 23
---
# Calendar events in Today

<picture><source srcset="images/today-agenda-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/today-agenda-light.webp" alt="Today with a birthday chip and four timed events from a subscribed calendar above the list of tasks."></picture>

Today can show appointments from [other calendars](other-calendars.md) alongside your tasks.

## Turn it on

Open Today's **More actions** menu (the <kbd>⋯</kbd> button in the header, or the bar's menu on a phone) and choose **Show calendar events**. **Hide calendar events** in the same menu turns it off again.

The option starts off. Your choice works offline and syncs across devices.

The item only appears once you have at least one subscribed calendar, which needs [calendar feeds](calendar-feeds.md) turned on for the server.

## What the agenda shows

Select **Calendar** to fold or reopen the agenda on this device. With the heading focused, press <kbd>←</kbd> to fold or <kbd>→</kbd> to reopen.

- All-day and multi-day events come first, as chips.
- Timed events follow in start order. Each shows its time, title, calendar colour and location.
- Events marked as *free* in their calendar are drawn as an outline only, as in Day and Week.
- Events that have already ended today are dimmed.

When you group Today by **Time of day** and sort by **Due date** from earliest to latest, timed events appear among your tasks instead. Folding **Calendar** leaves them there. To keep all events under **Calendar**, turn off **Calendar events in the list** in **Display options**. The heading appears only when it has events to show.

Click an event, or Tab to it and press Enter, to see its time, location and calendar. Events are read-only, as everywhere in OpenTodo; edit them in their own calendar app.

On a day without events, nothing is shown. Events of a calendar you disabled under **Settings → Integrations → Calendars → Feeds** never show. A calendar you unticked under the **Calendars** button of Day and Week stays hidden here in that workspace; **Show calendar events** in that menu, which hides every calendar on one device, doesn't change Today.


## Hide an event

Open an event (or hold it on a phone) and choose **Hide this event**; a repeating event also offers **Hide every** and its name. It leaves Today, Upcoming and the calendar on all your devices, with **Undo**, and still counts as busy for free time. A single event shows again a week after its day. To restore an event or series earlier, open **Hidden events** from Today’s menu or the calendar’s **Calendars** menu and choose **Show**.

The local hide action affects only Today on this device. Restoring locally hidden events leaves account-wide hides unchanged.

## In Upcoming

Upcoming has the same choice, in its own **More actions** menu, next to **Show repeating occurrences**. It is off until you turn it on, saved with your account, and separate from Today's choice.

Each day with events has its own **Calendar** heading above its tasks. Fold it to hide just that day's events. Tasks and their count stay the same.

All-day events appear as chips, followed by timed events. A day with only events still gets its heading, through the last day Upcoming lists (up to 92 days ahead). Upcoming's filter does not hide them. Calendars hidden with the **Calendars** button are hidden here too. Offline, the list ends with **Calendars as of** and the time of the last refresh.

## Offline

Today uses the events your device keeps for Day and Week, so the agenda shows offline too, as of the last refresh. It then ends with **Calendars as of** and the time of that refresh. Online, Today refreshes the events when they are more than ten minutes old.
