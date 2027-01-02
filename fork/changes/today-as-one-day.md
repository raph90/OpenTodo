# Today as one day

**What differs:** While Today follows the clock, timed calendar events and habits with a time or part of the day are rows among its tasks; **Up next** names the next task, habit or event (phone card, desktop line under the title). Display options' **Calendar events in the list** (`today_events_inline`) turns the events part off; habit rows use the task row's 20 px circle and columns. A habit kept today goes back to the strip as a filled card, and one skipped today stays a card showing the skip (upstream drops a skipped habit from the strip). On the phone screens a habit row is a phone row (`PhoneRow`'s anatomy, in the list's card). Upstream specs `today-agenda`, `habits-home` D3 and `today-habits-cards` keep them above the list

**Why:** Today read as tasks only, with the day's events and habits beside it

**Upstream:** Issues #2677 (slots) and #2680 (habit times) are related; to propose
