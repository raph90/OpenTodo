# What this fork changes

Changes that differ from upstream OpenTodo. A fix that also went upstream is listed with its upstream pull request until upstream releases it; then its row goes.

| Change | What differs | Why | Upstream |
| --- | --- | --- | --- |
| Fly.io deploy (`fly.toml`, `fork/`, `fork-*.yml`) | The fork deploys itself; every 6 hours it merges a new upstream release and its tag, and merges that pull request once every check passes | Self-hosting the fork, always on upstream's latest release | Fork only |
| Slot tasks sort at their slot's start | Today and Upcoming order a slotted task by its slot's start (OpenSpec `slot-list-order`) | Rows showed 13:30 above 08:00 | Issue #2608; pull request not yet opened |
| No strip under the status bar in the iPhone app | `data-native-shell` on `<html>`, the backdrop transparent there (OpenSpec `native-shell-edges` D1) | A visible seam under the clock | Plan in draft #2584 |
| Tab bar lower in the iPhone app | `--tab-bar-bottom` follows the home indicator (`native-shell-edges` D2); measured on one simulator only | It sat about 22 pt higher than system tab bars | Plan in draft #2584 |
| Three tabs, Search in the top bar | The tab bar holds Inbox, Today and Upcoming; Search is an icon in the phone top bars. Upstream's app-shell "Phone navigation" keeps Search in the bar (spec not changed here); `docs/sidebar-counts-and-order.md` updated | Four tabs beside the add button were cramped (72 px each) | To propose (see #2089, #1711) |
| Habit cards as wide as their content | Today's wide habit cards get one column each, from 8.5 rem to their content (at most 16 rem), not an even grid (`stripColumns`; upstream `today-habits-cards` D2) | Titles and counts were cut off beside empty columns | Issue #2682; pull request not yet opened |
| Hide calendar events | **Hide this event** / **Hide every …** in an event's popover (click, long press, right-click), **Calendars › Hidden events** to show them again; new `user_prefs.events_hidden`; a single event lapses 7 days after its day | Out-of-office, cancelled and optional events crowded Today and the calendar | Issue #2679 (asks for Today only); translations of the 7 new strings are unreviewed drafts |
| Today as one day | While Today follows the clock, timed calendar events and habits with a time or part of the day are rows among its tasks; **Up next** names the next task, habit or event (phone card, desktop line under the title). Upstream specs `today-agenda`, `habits-home` D3 and `today-habits-cards` keep them above the list | Today read as tasks only, with the day's events and habits beside it | Issues #2677 (slots) and #2680 (habit times) are related; to propose |
