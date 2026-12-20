## MODIFIED Requirements

### Requirement: Sidebar spaces
The sidebar SHALL have up to three spaces, Tasks, Notes and Habits, in that order, each shown only while its feature is on (Tasks always), chosen with the space switch under the workspace control, pinned with it above the sidebar's scroller so that scrolling the sidebar never moves it, which is not a destination and does not count against the six primary destinations; with fewer than two spaces on, the switch SHALL NOT be shown. In the Tasks space the sidebar SHALL be as "Sidebar structure" describes. In the Notes space the primary destinations and the groups SHALL be replaced by **All notes** (opening `/notes`), a **Pinned** group listing the user's pinned standalone notes of the current workspace in the favourites order, and a **Recent** group listing the five most recently changed standalone notes that are not pinned; each note row SHALL show the note icon and the title (when the title is empty, the note's first line of words without its Markdown, and "Untitled note" when it has none) and open the note. In the Habits space they SHALL be replaced by **Habits** (opening `/habits`), **Activities** (opening `/habits/activities`, current on Activities and not on Habits), one group per part of the day that has an open habit (Morning, Afternoon, This Evening, then Any time), and a folded **Graduated** group when a habit has graduated; each habit row SHALL show the habit's colour, its title on one line and a mark for today's check-in (done, or due today, or nothing when today has no occurrence), and SHALL open the habit's page. The workspace control, search, the schedule and the footer SHALL be the same in every space. Choosing a space SHALL open its home (Tasks: the device's start view; Notes: `/notes`; Habits: `/habits`); choosing the space already shown SHALL do nothing. The space SHALL be kept on the device only, never synced; when storage is unavailable it SHALL hold for the visit, and a stored space that is off SHALL read as Tasks. Opening the Notes page or a note, by any means, SHALL show the Notes space; opening the Habits screen or a habit's page SHALL show the Habits space; opening a task, a project, a label, a view or any other task screen SHALL show the Tasks space; Settings, Help, Import, the theme editor, the Assistant page and the Trash SHALL keep the space as it was. In the icon rail the switch SHALL be one icon per space, stacked and named in their tooltips; in the phone drawer it SHALL be at the top, under the workspace control; the phone tab bar SHALL be the same in every space. Every space reads local data only, so it works offline, and its rows follow pins, renames, new notes, new habits and check-ins from other devices after sync.

#### Scenario: Switch to Notes
- **WHEN** the user in Today selects Notes in the sidebar's switch
- **THEN** the Notes page opens, the sidebar shows All notes, Pinned and Recent instead of the task destinations and projects, and the workspace control and footer stay where they were

#### Scenario: Back to Tasks
- **WHEN** the user whose start view is Today selects Tasks while a note is open
- **THEN** Today opens and the sidebar shows the task destinations and groups as before

#### Scenario: Switch to Habits
- **WHEN** the user has "Run" (Morning, done today), "Read" (This Evening, due today) and a graduated "Floss", and selects Habits in the switch
- **THEN** the Habits screen opens, and the sidebar shows Habits, a Morning group with Run marked done, a This Evening group with Read marked due, and a folded Graduated group with Floss

#### Scenario: A habit from the sidebar
- **WHEN** the user in the Habits space selects Read in the sidebar
- **THEN** Read's habit page opens and the Habits space stays shown

#### Scenario: A link to a task
- **WHEN** the user in the Notes space follows a link in a note to a task
- **THEN** the task opens and the sidebar shows the Tasks space; Back returns to the note and the Notes space

#### Scenario: A note from the palette
- **WHEN** the user in the Tasks space opens a note from the search and command palette
- **THEN** the note opens and the sidebar shows the Notes space

#### Scenario: A habit in a task list
- **WHEN** the user in the Tasks space checks in a habit from Today's habits strip
- **THEN** the sidebar still shows the Tasks space

#### Scenario: Settings keeps the space
- **WHEN** the user in the Habits space opens Settings
- **THEN** the sidebar still shows the Habits space

#### Scenario: Remembered on the device
- **WHEN** the user leaves the app in the Notes space on a laptop and reloads it at `/settings`
- **THEN** the sidebar shows the Notes space on the laptop, and the user's phone keeps its own space

#### Scenario: A stored space that is off
- **WHEN** the device stored the Habits space and the user then turned Habits off
- **THEN** the sidebar shows the Tasks space and the switch has no Habits option

#### Scenario: Pinned and recent
- **WHEN** the user has pinned "Wi-Fi" and "Packing list" and edited "Trip" a minute ago
- **THEN** the Notes space lists "Wi-Fi" and "Packing list" under Pinned in the pinned order and "Trip" first under Recent, and a pin made on another device appears after sync

#### Scenario: A check-in on another device
- **WHEN** the user checks in Read on the phone while the laptop shows the Habits space
- **THEN** Read's row on the laptop shows the done mark after sync

#### Scenario: Phone drawer
- **WHEN** the user on a 390 px phone opens the drawer
- **THEN** the switch is at the top of the drawer under the workspace control, and the tab bar below the page reads Inbox, Today, Upcoming and Search in every space

#### Scenario: Offline
- **WHEN** the device is offline and the user switches to Notes, then to Habits
- **THEN** each space and its home show from local data with no request

#### Scenario: The switch stays in reach
- **WHEN** a user with forty projects scrolls the sidebar, or the phone drawer, to the last project
- **THEN** the space switch stays where it was under the workspace control, and its row lines up with the rows below it

### Requirement: Phone drawer
Below 768 px, the menu button at the start of the shell's bar SHALL open a drawer from the left edge, at most 85 percent of the viewport width and at most 20 rem, over a scrim that closes it on tap. The drawer SHALL NOT repeat the tab bar's destinations, except Today, Calendar and Upcoming, which it SHALL always list. It SHALL show, top to bottom, in one scroller: the find field, the primary destinations the tab bar does not hold together with Today, Calendar and Upcoming (with the default tabs: Today, Upcoming, Anytime, Calendar and Views, in the user's destination order, in every "How you work" mode), the More group, then Favourites, Projects, Labels and Filters as rows at least 48 px tall following the sidebar's counts and grouping rules; then a pinned footer with the account row (opening Settings, Help, Something isn't working, Keyboard shortcuts and Sign out), the assistant launcher when the assistant is available, notifications and the sync status. Choosing a destination SHALL close the drawer. The drawer SHALL use the sidebar's tones. The page behind the drawer SHALL NOT scroll while it is open.

#### Scenario: No repeated destinations
- **WHEN** a user in Companion mode opens the drawer on a 390 px phone
- **THEN** Today, Upcoming, Anytime, Calendar and Views are the destinations, Inbox is not listed, and the More group follows

#### Scenario: Open Loops first on a phone
- **WHEN** a user in Open Loops first mode opens the drawer
- **THEN** it lists Today, Upcoming, Anytime, Calendar and Views as in every mode, and Inbox is not listed, since the tab bar holds it

#### Scenario: Forty projects
- **WHEN** a user with forty projects opens the drawer and swipes up
- **THEN** the scroller reaches the last project and the Labels and Filters groups, the footer stays in place, and the page behind does not move

#### Scenario: Settings from the drawer
- **WHEN** the user taps the account row in the drawer's footer and chooses Settings
- **THEN** Settings opens and the drawer is closed

#### Scenario: Something isn't working from the drawer
- **WHEN** the user taps the account row in the drawer's footer and chooses Something isn't working
- **THEN** the feedback dialog opens and the drawer is closed

#### Scenario: Today, Calendar and Upcoming always
- **WHEN** a user whose tab bar holds Calendar, Today and Views opens the drawer
- **THEN** it lists Inbox, Today, Upcoming, Anytime and Calendar, and not Views
