## MODIFIED Requirements

### Requirement: Native Today on Android
Android native Today SHALL match phone Today (`phone-ui` "Today at a glance", "A calm Today on a phone", "A quieter Today and Upcoming on a phone" and "Phone details that say a thing once"): the tiles, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words. A row SHALL complete with a tap on its circle or a long swipe to the right, SHALL select on short right swipes and schedule on long left swipes, SHALL show its actions in a menu on a hold, SHALL be reordered by a drag where the phone allows it, and SHALL open the task's page on a tap. Every change SHALL be an intent the web app applies through its own operations with Undo, as the phone's actions are. Offline, the changes are stored as operations and synced with the next sync, and they converge through the op log like the phone's.

#### Scenario: Select offline
- **WHEN** a person swipes a short distance right on an eligible native task offline and taps a second row
- **THEN** both are selected without a write or sync

#### Scenario: Complete by swipe
- **WHEN** the person swipes "Water the plants" 100 px to the right in the native Today
- **THEN** the circle fills, the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Reschedule the late tasks
- **WHEN** the person taps Reschedule on the Earlier group and chooses Tomorrow
- **THEN** every task of the group moves to tomorrow through the web app, the group leaves, and Undo puts them back

#### Scenario: Undo
- **WHEN** the person completes a task and taps Undo in the message
- **THEN** the task is open again, in its place, as Undo does on the phone screen

#### Scenario: A repeating task
- **WHEN** the person completes a task that repeats every Monday
- **THEN** it moves to next Monday, as on the phone screen

#### Scenario: Open a task
- **WHEN** the person taps a row
- **THEN** the task's page opens as a page of the app, and Back returns to the native Today at the same scroll position

### Requirement: Native lists on Android
Android native Inbox, Upcoming, project List and label screens SHALL match phone lists, in the same order and with the same words: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week of days under its title (drawn as the phone draws it: fixed circles that stay pinned under the header), each Upcoming day's events, a project's colour, sections, folds and completed tasks, and a label's colour. Rows SHALL behave as in the native Today: complete with a tap on the circle or a long swipe right, select on short right swipes and schedule on long left swipes, the row's actions on a hold (Move to project among them), the task's page on a tap, and Undo; reordering these lists stays in the web list. Folding a section SHALL be stored where the web list stores it. Every change SHALL be an intent the web app applies through its own operations, offline included. Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Complete in the Inbox
- **WHEN** the person swipes a task 100 px to the right in the native Inbox
- **THEN** the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Upcoming's week
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day
- **THEN** tomorrow and the third day show one dot each, the other days none; the third day is marked in the accent and the list scrolls until its heading is just under the week, which stays pinned under the header while the list scrolls

#### Scenario: A day with nothing planned
- **WHEN** the person taps a day of Upcoming's week without tasks
- **THEN** the day is marked, "Nothing planned" shows under the week and the list does not move

#### Scenario: A folded section
- **WHEN** the person folds the section "Later" of a project in the native list
- **THEN** its rows hide at once, the heading keeps its count, and the section is still folded the next time the project opens on this phone, natively or in the web list

#### Scenario: Move to a project
- **WHEN** the person holds a row in the native Inbox and chooses Move to project, then picks "Home"
- **THEN** the project picker of the web app opens over the list, the task moves to Home with Undo, and the row leaves the Inbox

#### Scenario: A board
- **WHEN** a project is shown as a board
- **THEN** its web board shows inside the native frame, and switching it back to List shows the native list
