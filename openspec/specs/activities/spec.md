# activities Specification

## Purpose
Things a person logs in amounts whenever they happen (a takeaway, 20 g of chocolate), not habits: their screens and logging, what they add to counted measures and Average goals, and their assistant, REST and command-line surfaces.

## Requirements

### Requirement: Activities
The owner SHALL be able to create activities: things they log whenever they happen, each with a name, an icon, a unit and a usual serving (the amount one tap logs, default 1).

**Not a habit.** An activity SHALL have no schedule, streak, strength, kept rate, reminders, check-ins, tiny version or failed days. It SHALL never appear in a habit view: the Habits list and board, the overview, Today's habit strip and deck, the week at a glance, the calendar, the weekly review, habit pickers or habit numbers. It SHALL never be offered as a habit to the assistant (`list_habits`, `get_habit`, `log_habit`).

**Offline and sync.**
- Creating, editing and deleting an activity SHALL be ops, so they work offline.
- An activity edited on two devices SHALL converge field by field.
- Deleting an activity SHALL move it to the Trash with its logs and effects. Restoring it SHALL bring them back.

#### Scenario: An activity stays out of habit views
- **WHEN** the owner has the habit Gym and the activity Takeaway
- **THEN** the Habits list, Today's strip and `list_habits` show Gym and not Takeaway

#### Scenario: Created offline
- **WHEN** the owner creates the activity Chocolate (g, usual serving 20) on a phone with no connection, then reconnects
- **THEN** Chocolate appears on their other devices with the same unit and serving

### Requirement: Logging an activity
The owner SHALL be able to log an activity on any day up to today: the usual serving in one action, or an amount they give. An amount SHALL be greater than zero.

**Where:**
- On the Activities tab, activating an activity row SHALL open its page without logging. A separate “+” button SHALL log exactly one usual serving without navigating. Both actions SHALL work by touch, mouse and keyboard.
- The Habits screen SHALL list no activities: they are logged from the Activities tab, an activity's page and "Log activity…".
- A long press, right-click or the context-menu key on an activity row SHALL ask for an amount and a day without also opening the page or logging a serving.
- "Log activity…" in the command menu SHALL take a name and an optional amount, optionally followed by the unit (`choc 45`, `choc 45g`, `takeaway`).

**Undo.** Every log SHALL show a toast with Undo. Undo SHALL take back that log's amount.

**Totals.** A day's total for an activity SHALL be the sum of every amount logged for that day, on every device. The owner SHALL be able to change or clear a day's total; a total SHALL never go below zero.

**Offline and sync.**
- Logging SHALL work offline.
- Logs from two devices on the same day SHALL both count once they sync, and SHALL never overwrite each other.

**Name matching.** A name SHALL match an activity whose name, ignoring case, equals it, starts with it, or has a word starting with it. An exact match SHALL win. Otherwise exactly one match logs it; more than one SHALL be refused, naming the matches; none SHALL be refused saying so.

#### Scenario: Open from the tab
- **WHEN** the owner selects Coffee on the Activities tab
- **THEN** the Coffee page opens and its history is unchanged

#### Scenario: Keyboard logging
- **WHEN** the owner focuses Coffee’s “+” on the Activities tab and presses Space
- **THEN** the tab stays open and today’s Coffee total increases by one usual serving

#### Scenario: No chips on the Habits screen
- **WHEN** the owner has activities and opens the Habits screen
- **THEN** no activities are listed there

#### Scenario: One tap
- **WHEN** the owner taps “+” beside Chocolate (usual serving 20 g) on the Activities tab
- **THEN** 20 g is logged for today, today's total shows 20 g and a toast offers Undo

#### Scenario: An amount by name
- **WHEN** the owner runs "Log activity…" with `choc 45`
- **THEN** 45 g of Chocolate is logged for today

#### Scenario: An ambiguous name
- **WHEN** the owner has Chocolate and Chores and logs `ch 1`
- **THEN** nothing is logged and the message names Chocolate and Chores

#### Scenario: Two devices offline
- **WHEN** a phone logs 20 g of Chocolate and a laptop logs 45 g for the same day while both are offline, and both then sync
- **THEN** the day's total is 65 g on both

#### Scenario: Undo
- **WHEN** the owner logs a Takeaway and taps Undo
- **THEN** today's Takeaway total is what it was before

#### Scenario: Zero refused
- **WHEN** the owner logs Chocolate with amount 0
- **THEN** nothing is logged and the field says the amount must be more than zero

### Requirement: Effects
An activity SHALL be able to have effects. Each effect SHALL name a target and an amount per unit logged, which MAY be negative. Targets SHALL be:
- **a counted measure:** each log adds its amount × the effect's amount to the measure (see `measures`);
- **an Average goal "From activities":** each log counts its amount × the effect's amount towards the goal's values (see `goal-calculation`);
- **a stat:** the effect's amount is points per usual serving, so each log moves the stat by its amount ÷ the usual serving × the points (see `stats`).

An effect SHALL apply to every log of its activity, including logs made before the effect was added. Removing an effect SHALL stop it applying to every log.

Effects SHALL be personal, like measures and goals. An effect whose target is deleted SHALL do nothing and SHALL be shown as "Deleted" on the activity's page; restoring the target SHALL bring it back.

**Offline and sync.** Adding, editing and removing an effect SHALL be ops. Two devices adding effects offline SHALL keep both.

#### Scenario: One log, two effects
- **WHEN** Takeaway has the effects "+14 Takeaway spend (a counted measure, £)" and "+1,200 towards ≤ 600 treat kcal a day", and the owner logs one Takeaway
- **THEN** Takeaway spend rises by £14 and today's treat kcal rises by 1,200

#### Scenario: An effect added later
- **WHEN** the owner logged 3 Takeaways last week, then adds the effect "+14 Takeaway spend"
- **THEN** Takeaway spend includes £42 for last week

#### Scenario: A deleted target
- **WHEN** the owner deletes the measure Takeaway spend
- **THEN** logging Takeaway still works, and its page shows the effect as Deleted

#### Scenario: An effect on a stat
- **WHEN** Pizza has the effect "−3 Nutrition" and its usual serving is 1, and the owner logs one Pizza
- **THEN** Nutrition takes −3, and Pizza's page lists "−3 Nutrition" among its effects

### Requirement: Activities tab and an activity's page
The Habits space SHALL switch between Habits and Activities with a tab control in its header. The choice SHALL be remembered on the device.

**The Activities tab** SHALL show:
- by default, one row per activity with its icon, name, usual serving, its effects in one line ("+£14 Takeaway spend · +1,200 kcal ≤ 600 treat kcal") and today's total, which opens the correction of today's total;
- under the list, only while a one-off was logged today or yesterday, "One-offs": each such one-off with its day and total, each total editable;
- New activity in the header;
- when there are no activities, one line and a link to the Activities guide.

The tab SHALL NOT list activities a second time by day: a grouped list shows only its groups.

The owner SHALL be able to group the list by stat. Each activity SHALL appear once under every live effort stat to which it adds or subtracts points and every live measured estimate it holds. The list SHALL omit empty groups, follow the stats' display order, and keep activity order and row actions within each group. Activities without a qualifying effect SHALL appear under “No stat” at the end. Changing grouping SHALL NOT change any day's totals.

**Offline and sync.** The device SHALL remember the grouping without syncing it. Groups SHALL work offline and reflect changes to local activities, stats and effects as they sync.

**An activity's page** SHALL show:
- its total over the last 4 weeks, with a chart of its totals by day;
- a "Moves" group listing its effects, each one editable and removable in place, and Add effect;
- its history by day, each day's total editable;
- Edit (name, icon, unit, usual serving) and Delete in its menu.

The screens SHALL stay within the interface budget: no new chrome row on the Habits screen, one vertical scroller per screen.

#### Scenario: Switch tab
- **WHEN** the owner chooses Activities in the Habits space and comes back later on the same device
- **THEN** the Activities tab is shown

#### Scenario: Add an effect
- **WHEN** on Takeaway's page the owner adds an effect on the measure Takeaway spend with +14
- **THEN** the row reads "+£14 Takeaway spend" and the Activities tab shows it in Takeaway's line

#### Scenario: One activity in two groups
- **WHEN** Gym has two point effects on Fitness and holds Strength, and the owner groups by stat
- **THEN** Gym appears once under Fitness and once under Strength; logging either row changes the same activity total

#### Scenario: No live stat
- **WHEN** Coffee affects only a measure and its former stat is in the Trash
- **THEN** the grouped list shows Coffee under No stat

#### Scenario: Grouped by section, no day blocks
- **WHEN** the list is grouped by section and Chocolate was logged today and Water yesterday
- **THEN** the list shows only the sections and No section, Chocolate once with 1 in its Today cell, and no Today or Yesterday block

#### Scenario: Correct today's total
- **WHEN** the owner taps Chocolate's Today cell showing 65 g and saves 30
- **THEN** today's total for Chocolate is 30 g

#### Scenario: A one-off today
- **WHEN** the owner logged the one-off Wedding today
- **THEN** One-offs lists Wedding with Today and its total, and tapping it opens the total's correction

### Requirement: Activities for the assistant, REST and ot
The assistant (MCP), REST and `ot` SHALL list activities with today's total and their effects, create an activity with effects, and log an activity by id or by name.

**MCP:** `list_activities` (read), `create_activity` and `log_activity` (writes). User-written names and units SHALL be returned as untrusted text. The in-app assistant SHALL NOT offer them until its disclosure names activities.

**REST:**

| Route | Purpose |
|---|---|
| `GET /api/v1/activities` | List activities |
| `POST /api/v1/activities` | Create an activity |
| `POST /api/v1/activities/{id}/log` | Log an activity |
| `POST /api/v1/activities/log` | Log by name |

**Rules:**
- Every route SHALL require a signed-in user or an agent token with the right scope. Writes SHALL go through the op log with the caller as author.
- A log SHALL refuse a day after today, an amount of zero or less, and an unknown or ambiguous name, with 400 or 404 and a message.
- On an account with encrypted content, logging by name SHALL be refused saying to log by id.

**`ot`:** `ot activities` lists them; `ot log <name> [amount] [--date]` logs one.

#### Scenario: Log by name over REST
- **WHEN** a signed-in client posts `{"name": "choc", "amount": 45}` to `/api/v1/activities/log`
- **THEN** 45 g of Chocolate is logged for today and the answer has the day's new total

#### Scenario: Not signed in
- **WHEN** a request without a session or token calls `GET /api/v1/activities`
- **THEN** it is refused with 401

#### Scenario: Unknown name
- **WHEN** `ot log pizza` runs and no activity matches "pizza"
- **THEN** nothing is logged and the message says no activity matches "pizza"

#### Scenario: From the assistant
- **WHEN** the assistant calls `log_activity` with name "takeaway"
- **THEN** one usual serving of Takeaway is logged, recorded in history as made by the assistant

### Requirement: Activity amount maps
An activity's page SHALL show square days for the current month and the last 53 weeks through today. Both maps SHALL respect the chosen start of the week. Each day SHALL show the same total as History for this activity. Larger amounts SHALL use stronger shades of the activity's colour, with neutral squares for days without logs. In every palette colour, in light and dark, the shades SHALL run one way in lightness, and the least SHALL have a contrast of at least 2:1 against both the page and a day without logs. The date and amount with its unit SHALL be available without relying on colour or a mouse. The maps SHALL work offline and converge with History after sync.

#### Scenario: Daily amounts rather than entry counts
- **WHEN** the owner logs 10 g twice on Monday and 80 g once on Tuesday, with nothing on Wednesday in the current month
- **THEN** both maps expose 20 g on Monday and a stronger shade for 80 g on Tuesday, with Wednesday neutral

#### Scenario: Offline correction
- **WHEN** the owner removes the only entry for today while offline
- **THEN** both maps immediately show today as neutral and other devices show the same after sync

#### Scenario: A small amount in yellow
- **WHEN** a yellow activity logged its smallest amount on Monday, in the light theme
- **THEN** Monday's square reads at 2:1 or more against both the page and an empty day

### Requirement: Activities guide
The app SHALL include an "Activities" guide of under 600 words, opened with `?` from the Activities tab and an activity's page. It SHALL explain when to use an activity rather than a habit, how to make one, how to log one (tap, amount, `choc 45`, phone, offline), and effects on measures and goals.

#### Scenario: Help from the tab
- **WHEN** the owner presses `?` on the Activities tab
- **THEN** the Activities guide opens

### Requirement: Activity log entries
Each activity addition in the app SHALL have a distinct history entry. The amount dialog SHALL accept an optional note. The activity page SHALL show logged amounts and notes by day. One-tap logging and Undo SHALL remain available.

#### Scenario: Activity log entries
- **WHEN** two runs are logged on one day and only the second has a note
- **THEN** both amounts contribute and the note stays with the second run.

### Requirement: Editing activity entries
The owner SHALL be able to edit an entry’s amount, date and note or remove the entry with Undo. Changes SHALL update daily totals and the effects derived from them.

#### Scenario: Editing activity entries
- **WHEN** one of two runs moves to yesterday and its distance changes
- **THEN** the other remains intact and Undo restores the original run and both totals.

### Requirement: Time controls for activities
When Time tracking is on, each activity row SHALL offer Start or Stop separately from logging. Its page SHALL offer the same control, a time total, entry history and manual addition, editing and removal of time. Time changes SHALL work offline, converge like task time entries and never log amounts, trigger activity effects or check in a habit.

#### Scenario: Log independently
- **WHEN** someone starts timing a run, taps its row once to log 5 km and stops tracking
- **THEN** the distance is 5 km and only the timer controls changed the recorded time

#### Scenario: Add past time offline
- **WHEN** someone adds 30 minutes offline from an activity page and reconnects
- **THEN** the total grows by 30 minutes on both devices and no amount is logged

### Requirement: Activities linked to habits
A person SHALL be able to link a habit privately to an activity. Meeting the full goal for a day SHALL log one usual serving on that day, not one per step or reminder. Partial, skipped and failed days SHALL NOT count. Taking back completion or using Undo SHALL remove only the generated log. Linking SHALL NOT backfill earlier days.

Each link SHALL offer “Also check in this habit”, off by default. When enabled, a direct or task-generated activity log SHALL complete the whole habit on the log date without producing another log. Undo SHALL restore the previous progress. Logging again SHALL preserve completed days and all independent entries.

Links and check-ins SHALL work offline. Devices SHALL converge on the same link settings and one generated entry per full day per link, even when the last steps sync from different devices. Web and Go writes SHALL respect the caller’s existing permissions and never expose private links to collaborators.

#### Scenario: Finish a day across devices
- **WHEN** two offline devices each record one of the two required check-ins and sync
- **THEN** the completed day adds one usual serving on both devices

#### Scenario: Complete the whole day from a log
- **WHEN** a person enables the option and logs yesterday’s activity with one of three steps already done yesterday
- **THEN** all three steps are done yesterday, only the direct amount is logged and Undo restores one step

#### Scenario: No reverse action by default
- **WHEN** the person logs an activity with a new link
- **THEN** the habit stays unchanged until the person opts in and logs again

#### Scenario: Correct a day
- **WHEN** a person reduces a completed amount below its goal after logging the activity separately
- **THEN** the generated serving disappears and the separate log remains

### Requirement: Activities linked to tasks
A person SHALL be able to mark a task privately as an instance of an activity. Completing it SHALL add one usual serving on the logical day of completion, once per completed occurrence for a repeating task. Reopening or undoing completion SHALL remove only that completion’s generated entry. Logging an activity SHALL NOT complete tasks. Linking SHALL NOT backfill history.

Linking and completion SHALL work offline. Devices SHALL converge on the same links and count a completion once even after offline retries. Web and Go writes SHALL respect caller permissions. A collaborator SHALL NOT see the private link or generate a log for someone else.

#### Scenario: Complete a repeating task
- **WHEN** a person completes two different occurrences today and undoes the second
- **THEN** one serving remains for the first occurrence today

#### Scenario: Reopen after an independent log
- **WHEN** a person reopens a task after completing it and separately logging the same activity
- **THEN** only the separate log remains and recording another serving leaves the task open

#### Scenario: Two devices complete the same task
- **WHEN** the same person completes one linked task on two devices offline and syncs
- **THEN** both devices show one generated serving

#### Scenario: A task also completes a habit
- **WHEN** a task adds a serving to an activity linked to a habit
- **THEN** the log SHALL complete the full day only if “Also check in this habit” is enabled, without adding another serving
- **AND** Undo SHALL restore prior habit progress and leave independent logs alone

### Requirement: Organising activities
The owner SHALL be able to add or remove multiple labels when creating or editing an activity, choosing from the same suggestions as Measures or creating a label. Changes SHALL work offline and converge as one label list per activity, independent of other fields.

Activities SHALL offer no grouping (default), grouping by label or grouping by stat. Label groups SHALL show one row per activity per live label, with headings in alphabetical order and “No label” last for activities without a live label. Empty groups SHALL be omitted. The list SHALL offer the existing order (default), A–Z and Z–A within any grouping. These preferences SHALL work offline and persist on this device only, preserving existing stat grouping and an earlier choice of grouping by category as grouping by label. Groups SHALL reflect label changes after sync.

#### Scenario: One log from two categories
- **WHEN** Run has Fitness and Outdoors and the owner logs it once under Outdoors
- **THEN** both rows reflect the same log, today's totals count it once and switching off grouping shows one Run

#### Scenario: Independent order
- **WHEN** the owner selects Z–A while grouped by stat and reopens Activities offline
- **THEN** stat groups retain their order and each lists Run before Gym

#### Scenario: Named by label
- **WHEN** the owner opens More actions on Activities
- **THEN** it offers Group by label, and an activity without a live label sits under No label

### Requirement: Activity links across task splits

When an editor splits a recurring task, the new series SHALL inherit only that editor’s active private task link. The split SHALL leave the original link and existing logs unchanged. This SHALL work offline and through the API. Devices splitting at the same occurrence SHALL converge on one link per editor. Undo of the split SHALL remove the copy with the new series.

#### Scenario: Complete after a split
- **WHEN** a person chooses “This and following” on a task linked to an activity and completes an occurrence in the new series
- **THEN** the activity gains one usual serving on the day of completion
- **AND** undoing completion removes only that serving

#### Scenario: Undo a split offline
- **WHEN** a person splits a linked task offline and undoes the split
- **THEN** only the original series and its link remain after sync, with no new serving

#### Scenario: No active link for the editor
- **WHEN** an editor who removed their link splits a task that another person has linked
- **THEN** the editor gets no link and their completion adds no serving for either person

### Requirement: Signed amounts on a touch keypad
Every field for an effect's amount, points or threshold SHALL offer a ± control inside the field that flips the sign of the typed number. The control SHALL keep focus in the field, so a phone's decimal keypad stays open and the field does not save until the person leaves it.

#### Scenario: Pizza on an iPhone
- **WHEN** the owner types 3 in Points for Pizza on Nutrition on an iPhone and taps ±
- **THEN** the field reads −3 with the keypad still open, and adding the effect saves −3

#### Scenario: Back to positive
- **WHEN** the field reads −1.5 and the owner taps ±
- **THEN** it reads 1.5

### Requirement: Search and log activities
The Activities tab SHALL show a search field above its list on every width. Typing SHALL filter activities by name, ignoring case and accents, best match first (exact, then every word a word prefix, then fuzzy), as a flat list without groups or day totals. Enter in the field SHALL log the usual serving of the top match, offer Undo and clear the field; a result's + SHALL log it in one tap. Escape SHALL clear the search. With no match, the tab SHALL say so and Enter SHALL log nothing.

#### Scenario: Log chocolate from the search
- **WHEN** the owner types "choc" with Chocolate, Hot chocolate and Coffee listed and presses Enter
- **THEN** Chocolate is listed first, its usual serving is logged with Undo, and the field is empty again

#### Scenario: A phone
- **WHEN** the owner types "cofe" on a phone and taps the + of Coffee
- **THEN** one serving of Coffee is logged

### Requirement: One-off activities
Activities SHALL offer Log a one-off, which takes a name, a day no later than today, and any number of effects, each a live effort stat, counted measure or Average goal with a signed amount. It SHALL save, as one undoable action, an activity marked one-off with those effects, logged once on that day. A one-off SHALL count wherever a log counts: the day's totals on Activities, measures, goals and a stat's levels and breakdown, under its name. No list, picker, chip row, search or name match, in the app or for the assistant, SHALL offer a one-off, it SHALL have no page of its own, and its effects SHALL NOT be listed among the rules on a stat's Effects. It works offline.

#### Scenario: A wedding
- **WHEN** the owner logs a one-off "Wedding" yesterday with Mood −6
- **THEN** yesterday's totals list Wedding, Mood's breakdown shows "Wedding −6", and Wedding is not in the Activities list, the chip row or Mood's Effects

### Requirement: Scheduling activities from the planning list
The planning list SHALL offer an **Activities** source listing the live activities by name. Dropping an activity on a time of Day, Week or Days, on a day of Month or Plan, or on a slot, and pressing s on one and placing it, SHALL create a new task named as the activity, due at that time or on that day, with the activity's estimate, linked to log the activity when completed; a drop on a slot SHALL also put the task in the slot. The activity itself SHALL NOT change. Each scheduling SHALL be one step with Undo.

#### Scenario: Schedule a walk
- **WHEN** the owner picks Activities in the planning list on Day and drags Walk onto 07:30
- **THEN** a task Walk is due today at 07:30, and completing it logs a serving of Walk

#### Scenario: Undo
- **WHEN** the owner presses Undo after scheduling Walk
- **THEN** the task is gone and Walk is as it was

### Requirement: A task's effects on its page
A task page SHALL show an Effects line when completing the task logs an activity or moves a stat. The line SHALL name the activity and each stat with its points. Activating a part SHALL open the task's Effects dialog: its activity, and its stats with their points, Remove and Add. The task panel, the task page and the phone task page SHALL show the same Effects. The task page's Add menu SHALL offer Activity while Habits is on and an activity exists, for a task that is not a habit and has no activity, and Stat while Goals is on, a stat exists and the task moves none. The activity shows only while Habits is on, and stats only while Goals is on. A repeating task's occurrence SHALL show and edit the effects of its series, deciding by the series whether it is a habit or finished; under This and following, and on a projected occurrence shown as This occurrence, the effects SHALL read as text, since an edit there would bypass the series split. A viewer SHALL see the line without a control.

#### Scenario: Points for a stat from the task
- **WHEN** a person chooses Add → Stat on a task, picks Energy and enters 5
- **THEN** the task's Effects line reads "+5 Energy", and Add no longer offers Stat

#### Scenario: Linking an activity from Add
- **WHEN** Habits is on and a person chooses Add → Activity and picks Walk
- **THEN** the Effects line names Walk, and its part opens the Effects dialog

### Requirement: Activities as a table
The Activities tab SHALL list activities as a table, in each group and in search results, with one row per activity and these columns: the activity (its tile, name and usual serving), its total today, this week (by the user's week start) and this month, a trend line of its weekly totals over the last eight weeks, its labels, and what it moves (its effects). The row SHALL end with Start or Stop tracking while time tracking is on, then Schedule a task, then its +.

- Activating the name SHALL open the activity's page; the + and a long press, right-click or the context-menu key SHALL log as before.
- A period with nothing logged SHALL read as a dash, today included.
- Grouped, the column names SHALL stand once above the groups and stay in view under the page's header while the list scrolls, their rule inset like the rows, whenever the rows show their totals; each group's heading SHALL give its count. Totals SHALL be aligned to the end of their columns.
- As the table narrows the columns SHALL drop from the end, effects first, then labels, trend, month and week. Effects SHALL then show under the name. On a phone a row SHALL show only the activity's tile and name, wrapping rather than cut, its effects under it, and a menu at its end with Log its usual serving, Log an amount…, Start or Stop tracking while time tracking is on, and Schedule a task; the column names SHALL not show.

#### Scenario: The columns
- **WHEN** Run (km, label Sport) has 2 km today, 3 km earlier this week, 4 km earlier this month and 5 km last month
- **THEN** its row reads 2 km today, 5 km this week and 9 km this month, with a trend line and the Sport label, and its last control is +

#### Scenario: Nothing logged today
- **WHEN** Swim has nothing logged today
- **THEN** its Today cell reads a dash, like an empty week or month

#### Scenario: Column names in each section
- **WHEN** activities are grouped by section
- **THEN** each section shows its heading, then the column names, then its rows

#### Scenario: On a phone
- **WHEN** the owner opens Activities on a phone
- **THEN** each row shows the tile and the whole name, wrapping, with its effects under it, and a menu at its end that logs the usual serving, asks for an amount and schedules a task

### Requirement: Activities sections
The owner SHALL be able to sort activities into named sections of their own on the Activities tab, separate from labels. A section SHALL belong to one tab (activities or measures) and SHALL have a name and a place in order. On the Activities tab:
- "Add section" SHALL make a section.
- Group by section SHALL list each section under its header, in order, then the activities in none. It SHALL be the default grouping once a section exists.
- A section's header menu SHALL rename it, move it up or down, or delete it.
- Deleting a section SHALL move its activities to none and offer undo.

A activity's form SHALL offer its section. The assistant's `list_activities` SHALL give each activity's `section_id`. A section SHALL sync as an op like any other entity.

#### Scenario: Grouped by section
- **WHEN** the owner adds the section Morning and puts two activities in it
- **THEN** the Activities tab, grouped by section, lists Morning with those two, then the rest

#### Scenario: Deleting a section
- **WHEN** the owner deletes Morning from its header menu
- **THEN** its activities move to none, and undo brings the section and their place in it back

### Requirement: Several activities at once
The Activities table SHALL offer a selection, as the All projects table does: Ctrl or ⌘+click, Space or x on a row ticks it, Shift+click and Shift+arrows extend the range in the order the list shows, Ctrl or ⌘+A ticks every row while one is ticked, and Escape clears. "Select activities" and "Select all" in the page's menu SHALL show the boxes, so a tap ticks instead of opening. While the boxes show, a row's box SHALL stand where its icon is.

While activities are ticked, the selection bar SHALL show their count and Actions with:
- **Log**: each ticked activity's usual serving, today;
- **Move to section**: a section, or No section; offered while the tab has a section;
- **Labels**: a label, added to every ticked activity, or removed from all when all have it.

Each action SHALL write one batch with one Undo, work offline and clear the selection.

#### Scenario: Log a routine
- **WHEN** the owner ticks Chocolate (20 g) and Water (1) and chooses Log
- **THEN** today's totals rise by 20 g and 1, one toast reads "Logged 2 activities" with Undo, and the ticks clear

#### Scenario: Move to a section
- **WHEN** the owner ticks Chocolate and Cake and moves them to Food
- **THEN** both are in Food, and one Undo puts them back

#### Scenario: Label all
- **WHEN** the owner ticks every activity and picks the label Sweet, which none has
- **THEN** every ticked activity has Sweet

### Requirement: Scheduling a task from an activity's row
Each row of the Activities table SHALL have a Schedule a task button just before its +. It SHALL open the quick-add sheet with a set chip naming the activity and no date. Adding a task from it SHALL link the new task to the activity, as an `&name` in the line does. The chip's × SHALL add the task without the link; an activity named with `&` in the line SHALL be linked instead of the chip's.

#### Scenario: Schedule a linked task
- **WHEN** the owner selects Schedule a task on the Run row, types "Long run saturday" and adds it
- **THEN** a task "Long run" due Saturday is created, linked to Run, so completing it logs a usual serving of Run

#### Scenario: Starts undated
- **WHEN** the owner opens it and adds "Stretch" without a date
- **THEN** the task has no date and is linked to the activity

#### Scenario: Without the link
- **WHEN** the owner removes the activity chip and adds the task
- **THEN** the task is created without a link to the activity

### Requirement: Activities inside a habit check-in
An activity log SHALL be able to belong to a habit check-in, by the check-in record's id in the log's `checkin_id`. Such a log SHALL be an ordinary log of its activity on the check-in's day, counted in the activity's totals, effects, stats and goals as any other, and moving its day SHALL keep the tie.

A kept check-in's dialog SHALL list under **Activities** the logs tied to it, each with its activity, amount and note, choosing one opening the log dialog to edit it, and SHALL offer **Add activity**: an activity, an amount (its usual serving to start) and a note, logged on the check-in's day and tied to it as one undoable change. An activity's History SHALL name a tied log's habit as "from {habit}".

Taking back, clearing, skipping or failing a check-in SHALL keep its tied logs, and when it has any, the toast SHALL offer **Remove activities**, which removes them as one more undoable change.

The assistant's `log_activity` SHALL accept `habit`, a habit's id: the log SHALL be tied to that habit's kept check-in on the log's day, and refused when the day has none. `get_habit` SHALL list, for each day it returns, the activities logged inside that day's check-in.

#### Scenario: A salad bar's parts
- **WHEN** Salad bar is checked in today and the user opens its check-in, chooses Add activity, Fish, 150 g, then Protein, 35 g
- **THEN** the check-in lists Fish 150 g and Protein 35 g, Fish's History shows today's 150 g "from Salad bar", and Fish's stats move as for any log

#### Scenario: Taking the check-in back
- **WHEN** the user takes back Salad bar's check-in
- **THEN** Fish and Protein stay logged and the toast offers Remove activities, which removes both with one Undo

#### Scenario: The assistant logs inside a check-in
- **WHEN** the assistant calls log_activity for Fish, 150, with habit Salad bar and Salad bar is checked in that day
- **THEN** the log is tied to that check-in; with no check-in that day the call is refused
