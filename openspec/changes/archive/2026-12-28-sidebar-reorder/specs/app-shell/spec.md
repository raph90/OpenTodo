## ADDED Requirements

### Requirement: Habits and stats as primary destinations
Habits and Activities SHALL be primary destinations while the Habits space is on, and Stats, Goals and Measures while the Goals space is on, each opening its screen directly. In the default order they SHALL follow Projects, in that order. A person whose stored destination order does not name them SHALL find each right after the destination before it in the default order. The sidebar SHALL have no "Habits and stats" group. The goals themselves SHALL be listed on the Goals screen, not in the sidebar.

#### Scenario: Default order
- **WHEN** the Habits and Goals spaces are on and the person has never reordered destinations
- **THEN** Primary lists Inbox, Today, Upcoming, Anytime, Projects, Habits, Activities, Stats, Goals, Measures, Calendar and Views, and no Habits and stats group shows

#### Scenario: An order stored before
- **WHEN** the person had moved Calendar above Inbox before this change
- **THEN** Primary lists Calendar, Inbox, Today, Upcoming, Anytime, Projects, Habits, Activities, Stats, Goals, Measures and Views

#### Scenario: Habits only
- **WHEN** the Habits space is on and the Goals space is off
- **THEN** Primary lists Habits and Activities after Projects, and not Stats, Goals or Measures

#### Scenario: Measures from Notes
- **WHEN** Goals is on and a person selects Measures in the sidebar or drawer on the Notes page
- **THEN** Measures opens directly, without first visiting Stats

### Requirement: Reorder the sidebar by dragging
A person SHALL be able to drag a row to a new place within its group: a primary destination, a favourite, a project, a label or a saved view. A person SHALL also be able to drag a group by its header to a new place among the groups: Primary, More while it is a group, Favourites, Projects, Labels and Views.

With a mouse, a drag SHALL start once the pointer moves. On touch, it SHALL start once the finger has held still for the touch hold time and then moves. A tap SHALL still open the row or fold the group. A hold released without moving SHALL still open the row's menu.

While dragging, a line SHALL show where the item will go. Dropping it SHALL put it there at once, on this device. The order SHALL reach the person's other devices after sync, and SHALL be stored even while the device is offline.

Alt+↑ and Alt+↓ on a focused group header SHALL move the group one place, and announce its new place. The groups SHALL be drawn in the stored order: groups missing from it follow in the default order, and names a client does not know are kept.

Where More is a menu (from 768 px with a fine pointer), it SHALL stay the row after the primary destinations.

#### Scenario: Drag a destination
- **WHEN** the person drags Activities above Inbox with a mouse
- **THEN** Primary lists Activities first on this device at once, and on their phone after sync

#### Scenario: Drag on a phone
- **WHEN** the person in the phone drawer holds Goals still, then moves it below Views and lets go
- **THEN** Goals is listed after Views, and no menu opens

#### Scenario: Tap still opens
- **WHEN** the person taps Habits in the drawer
- **THEN** the Habits screen opens and nothing moves

#### Scenario: Drag a group
- **WHEN** the person drags the Projects header above Favourites
- **THEN** Projects is drawn before Favourites on every screen, and after a reload

#### Scenario: Group by keyboard
- **WHEN** the Labels header has focus and the person presses Alt+↑
- **THEN** Labels moves one place up, and its new place is announced

#### Scenario: Sections without dragging
- **WHEN** the person opens Settings → Appearance and chooses Move up in the Labels row of Sidebar sections
- **THEN** Labels moves one place up in the sidebar, and its new place is announced

#### Scenario: A tap closes the drawer
- **WHEN** the phone drawer is open on Goals and the person taps Goals
- **THEN** the drawer closes and focus returns to the menu button

#### Scenario: A favourite and a view
- **WHEN** the person drags the third favourite to the top, and a saved view below the next one
- **THEN** both groups show the new order, and the person's other devices show it after sync

#### Scenario: Offline
- **WHEN** the device is offline and the person drags Measures above Habits
- **THEN** the sidebar shows the new order at once, and the order syncs when the device is back online

## MODIFIED Requirements

### Requirement: Sidebar structure
The sidebar SHALL show, top to bottom: the workspace control (the current workspace's picture and name, opening the workspace switcher, see "Workspace picture") with a search button beside it (search and commands), pinned at the top; from 768 px with a fine pointer the search button SHALL instead be a search field under the workspace control, as wide as the sidebar's rows, reading "Search" with the palette's shortcut (⌘K, Ctrl K elsewhere) at its end and opening the same palette, and a New task button SHALL take the search button's place beside the workspace control; then, in one scroller, the primary destinations Inbox, Today, Upcoming, Anytime, Projects (opening All projects), Habits and Activities while the Habits space is on, Stats, Goals and Measures while the Goals space is on (see "Habits and stats as primary destinations"), Calendar (Day, Week, Month, Quarter or Plan, as last used), Views and Notes while enabled, then a "More" group collapsed by default (Templates, Completed, Review, Statistics, Focus, Updates when a project is shared, Locations, Routines, Trash, New view, Ask when available, then Add features while the current workspace has a feature off, opening Settings → Features), the Favourites group when the user has pinned anything in the current workspace, then Projects, Labels and Views (this is the default order of the groups; the person's own order replaces it, see "Reorder the sidebar by dragging"), each collapsible with its state remembered on the device and its item count on the header while collapsed; then one pinned footer row holding the account (avatar and name, opening the account menu), the assistant launcher when the assistant is available, notifications; then, under it, the brand line (see "Brand line in the sidebar footer"), whose place the sync status takes while it needs attention (see "Sync status is quiet"). Every group, row and count SHALL be those of the current workspace. On a device that has not stored a state for a group, Projects SHALL start open and Labels and Views SHALL start closed. From 768 px with a fine pointer, More SHALL instead be a row after the primary destinations that opens a menu of those destinations, carrying the same marker on the row. On a desktop window from 768 px wide, while pinning them leaves the scroller at least 200 px (at least 640 px tall before the sidebar is measured), the space switch and the primary destinations (with the More row when More is a menu) SHALL also be pinned, under the workspace control, so that only the part from Favourites down scrolls; the More group, when it is a group, and the sidebar's find field SHALL stay in the scroller. On a shorter window and in the phone drawer, only the workspace control, and the footer with the day's schedule above it, SHALL be pinned, so promoted destinations never take the scroller's room. On a screen where everything fits, nothing scrolls. The Views group SHALL be shown only once the user has a saved view in the current workspace and the Labels group only once the user has a label there; an empty group shows nothing, not a placeholder sentence.

The primary destinations SHALL be the same set in every "How you work" mode, within the interface budget of thirteen (`web/src/app/budget.json`), and SHALL be listed in the user's destination order (`appearance-preferences` "Primary destination order"); the list above gives the default order. All projects SHALL also open from the Projects group's "All" action and `g Shift+P`. Waiting, Someday and Assigned to me are built-in views on the Views page (`custom-views` "Built-in views"), pinned to Favourites like any view; the Loop home, Next, the Daily check and the Calendar's Year are not destinations (their addresses open Today, Anytime, Today and Month).

Counts SHALL follow the user's sidebar counts preference (`appearance-preferences` "Sidebar counts preference").

With the default (Inbox and Today):
- counts SHALL be visible at all times on Inbox, Today and collapsed group headers only;
- a project's count SHALL be visible while its row is hovered or focused, and at all times on a coarse pointer;
- favourites follow the rule of their own kind;
- view rows and label rows SHALL show no count.

With every count on:
- project, label and saved-view rows and their favourites SHALL show their open-task count at all times, and no number while the count is zero; dashboards show none;
- on a fine pointer, while such a row is hovered or focused, its menu button SHALL take the count's place without the row growing.

Every row that has a count SHALL carry it in its accessible name. The unread badges of shared projects and of Updates are governed by `activity-feed` and are unchanged. The workspace control SHALL carry one accent dot while another workspace has unread updates, with the workspace names in its tooltip and accessible name.

Promoted destinations (`appearance-preferences` "Sidebar destinations preference") SHALL follow the default destinations and leave the More group. The workspace control is not a destination and SHALL not count against the thirteen. A stored promotion or order entry naming a destination that no longer exists SHALL be ignored and kept in the row unchanged.

#### Scenario: Default sidebar
- **WHEN** a user with projects, labels, saved views and no favourites opens the app on a 1280×800 screen on a device that never stored a group state
- **THEN** the workspace control with New task beside it, the search field with its shortcut, primary destinations and the More group are visible above Projects (open), Labels (closed, "Labels 3") and Views (closed, "Views 2"), no Favourites group is shown, the footer is one row that is visible without scrolling, and only the part between the workspace control and the footer scrolls when the project tree is long

#### Scenario: One workspace
- **WHEN** an account that never created a workspace opens the app
- **THEN** the control shows the picture "P" and "Personal" on one line and opens the switcher with the one workspace, "New workspace" and "Manage workspaces"

#### Scenario: Groups follow the workspace
- **WHEN** the user switches from "Personal" (4 projects, 2 labels, 1 filter) to "Work" (6 projects, no labels, no filters)
- **THEN** the Projects group lists Work's six projects, no Labels or Views group is shown, the Favourites group shows Work's pinned items or nothing, and Inbox and Today show Work's counts

#### Scenario: Only two numbers at rest
- **WHEN** the same user has 8 Inbox tasks, 10 due today, projects with open tasks, labels in use and saved views with matches, and nothing is hovered or focused
- **THEN** the only visible counts in the sidebar are "8" on Inbox and "10" on Today (plus the item counts on the closed Labels and Views headers), and the Upcoming and Anytime rows show no number

#### Scenario: Labels are reachable
- **WHEN** the user has forty projects and three labels
- **THEN** scrolling the middle part of the sidebar reaches the Labels group, and nothing inside it scrolls separately

#### Scenario: Promote a destination
- **WHEN** the user turns on "Show in sidebar" for Completed in Settings → Appearance
- **THEN** Completed appears after the primary destinations on every device of that user after sync, and leaves the More group

#### Scenario: Collapse a group
- **WHEN** the user has six saved views and collapses the Views group, then reloads the app on the same device
- **THEN** the Views header reads "Views 6" with no rows under it, and on the user's other devices the Views group keeps its own state

#### Scenario: Stored state wins over the default
- **WHEN** the user opened the Labels group on this device before this version, so the device stores it as open, and the app is updated
- **THEN** the Labels group is still open on this device, and a device that never stored a state shows it closed

#### Scenario: Two groups closed
- **WHEN** the user collapses Views and Labels
- **THEN** the Projects group has the whole height of the scroller, and its "All" and add actions still work on the collapsed groups' headers

#### Scenario: More open on a phone
- **WHEN** a user with 25 projects opens the drawer on a 390×640 phone, opens More and swipes up on the drawer
- **THEN** the drawer's scroller, which holds the primary destinations, More and the groups below it, scrolls and reaches the last project, the workspace control and the footer stay in place, and the page behind the drawer does not move

#### Scenario: More on a desktop
- **WHEN** a user on a 1280×600 screen with a mouse selects More
- **THEN** a menu lists the More destinations below the row, the projects keep their place in the scroller, choosing Completed opens it and closes the menu, and the More row is marked current while Completed is open

#### Scenario: No empty groups
- **WHEN** a new account with no saved view and no label opens the app
- **THEN** the sidebar shows no Views or Labels group and no placeholder sentence, and saving a first view brings the Views group back, closed, with its All action and "Views 1" on its header

#### Scenario: Favourites first
- **WHEN** the user has pinned a project, a label and a saved view
- **THEN** the Favourites group is the first group of the scroller, above Projects, the pinned project's count appears on hover and the pinned label and view show no count, and the Labels and Views groups are collapsed on a device that never stored a group state

#### Scenario: Open Loops first sidebar
- **WHEN** a user picks Open Loops first and opens the app on a 1280×800 screen
- **THEN** the primary destinations are Inbox, Today, Upcoming, Anytime, Calendar and Views, as in every mode, and the Review entry is in the More group with its rhythm marker as a dot

#### Scenario: Promotions kept across modes
- **WHEN** a user who promoted Completed switches to Open Loops first and later back to Companion
- **THEN** Completed follows the primary destinations in both modes, on every device after sync, and the stored promotion list is unchanged

#### Scenario: A removed destination was promoted
- **WHEN** a user had promoted Loop home, Next and Someday before this version and opens the app
- **THEN** the primary destinations include Notes when enabled, Someday is listed in the Favourites group as a pinned built-in view, nothing names the Loop home or Next, and the stored promotion list is unchanged

#### Scenario: Unread in another workspace
- **WHEN** the user is in "Personal" and a shared project in "Work" receives activity the user has not seen
- **THEN** the workspace control shows one accent dot, its tooltip reads "Updates in Work", and the dot leaves once the user has seen the updates

#### Scenario: Locations in More
- **WHEN** the user opens the More group, in any "How you work" mode
- **THEN** Locations is listed after Updates and before Trash, and it is never a primary destination

#### Scenario: Rules in More
- **WHEN** the user opens the More group, in any "How you work" mode
- **THEN** Rules (OpenSpec `automation-rules`) is listed after Locations and before Trash, and it is never a primary destination

#### Scenario: Every count on
- **WHEN** the user chose "Every list" for sidebar counts and has "Website launch" (5 open tasks), the label "errand" (3), the view "Waiting" (2), a project with nothing open, and nothing hovered
- **THEN** the rows read "Website launch 5", "errand 3" and "Waiting 2", the empty project shows no number, and each accessible name still states its count

#### Scenario: Menu in the count's place
- **WHEN** every count is on and the user points at "Website launch" with a mouse
- **THEN** the "5" is replaced in the same place by the row's ⋯ button, the row does not grow, and the number comes back when the pointer leaves

#### Scenario: Collapsed parent totals
- **WHEN** every count is on and the user collapses "Home" (2 open tasks) whose sub-projects hold 3 and 4
- **THEN** the "Home" row reads 9, and expanding it shows 2 on "Home" and 3 and 4 on its sub-projects

#### Scenario: Reordered destinations
- **WHEN** a user moved Today above Inbox and Views above Upcoming in Settings → Appearance
- **THEN** the primary destinations read Today, Inbox, Views, Upcoming, Anytime, Calendar on every device after sync, in every "How you work" mode

#### Scenario: Many destinations on a short screen
- **WHEN** a user who promoted every destination, pinned favourites and has fourteen projects, labels and saved views opens the app on a 1024×600 screen with a mouse, or opens the drawer on a 390×640 phone
- **THEN** scrolling the sidebar moves the destinations up with the groups and reaches the last favourite and the last project, each can be clicked, the workspace control and the footer stay on screen, and the page itself does not scroll

#### Scenario: Destinations pinned on a desktop
- **WHEN** a user with forty projects opens the app on a 1280×800 window with a mouse and scrolls the sidebar to the last project
- **THEN** the workspace control stays pinned while the destinations, More, Favourites and Projects scroll together, and the sidebar still has one scroller

#### Scenario: Projects under Anytime
- **WHEN** a user with the default destination order opens the app
- **THEN** Projects follows Anytime in the primary destinations, and choosing it opens All projects

### Requirement: Sidebar spaces
The sidebar SHALL show direct navigation instead of a space switch, and the same groups on every screen: the screens of Notes, Habits, Activities, Stats, Goals and Measures SHALL NOT replace or remove the primary destinations, More, Favourites, Projects, Labels or Views. Notes SHALL follow Views, or appear at the end of the primary list if Views is absent. The sidebar SHALL list no habits of the day and no goals: those are on the Habits and Goals screens. Pinned notes SHALL be in the Favourites group with the other pins. Disabled features SHALL stay hidden. The workspace selector SHALL stay pinned. All workspaces SHALL retain its restricted destinations.

#### Scenario: Switch to Notes
- **WHEN** the user in Today selects Notes below Views
- **THEN** the Notes page opens, and the sidebar keeps the same destinations and groups, with Notes current

#### Scenario: Back to Tasks
- **WHEN** the user whose start view is Today selects Today while a note is open
- **THEN** Today opens and the sidebar is unchanged but for Today being current

#### Scenario: Switch to Habits
- **WHEN** the user has "Run" (Morning, done today) and "Read" (This Evening, due today) and selects Habits among the primary destinations
- **THEN** the Habits screen opens, Habits is current, and the sidebar lists neither Run nor Read and still shows Projects, Labels and Views

#### Scenario: A habit from the sidebar
- **WHEN** the user wants Read's habit page
- **THEN** they open it from the Habits screen, the sidebar holding no habit rows

#### Scenario: A link to a task
- **WHEN** the user on a note follows a link to a task
- **THEN** the task opens and the sidebar is unchanged; Back returns to the note

#### Scenario: A note from the palette
- **WHEN** the user opens a note from the search and command palette
- **THEN** the note opens and the sidebar is unchanged

#### Scenario: A habit in a task list
- **WHEN** the user checks in a habit from Today's habits strip
- **THEN** the sidebar is unchanged

#### Scenario: Settings keeps the space
- **WHEN** the user on the Habits screen opens Settings
- **THEN** the sidebar shows the same groups as on every screen

#### Scenario: Remembered on the device
- **WHEN** a device stored a sidebar space before this change and the app reloads at `/settings`
- **THEN** the stored space is ignored and the sidebar shows the same groups as everywhere

#### Scenario: A stored space that is off
- **WHEN** the user turned Habits off
- **THEN** there is no Habits link and the sidebar is otherwise unchanged

#### Scenario: Pinned and recent
- **WHEN** the user has pinned the notes "Wi-Fi" and "Packing list"
- **THEN** both are in the Favourites group in the pinned order on every screen, and a pin made on another device appears after sync

#### Scenario: A check-in on another device
- **WHEN** the user checks in Read on the phone while the laptop shows the Habits screen
- **THEN** the Habits screen shows the check-in after sync, and the sidebar is unchanged

#### Scenario: Goals keeps the sidebar
- **WHEN** the user has the goal "Get fit" and selects Goals among the primary destinations
- **THEN** the Goals screen opens with "Get fit", and the sidebar shows no Active goals and still shows Projects, Labels and Views

#### Scenario: Phone drawer
- **WHEN** the user on a 390 px phone opens the drawer on the Habits screen
- **THEN** the drawer offers the same navigation and groups as on Today, with Notes below Views while enabled

#### Scenario: Offline
- **WHEN** the device is offline and the user moves from Today to Notes, then to Habits
- **THEN** the sidebar shows the same groups from local data with no request

#### Scenario: The switch stays in reach
- **WHEN** a user with forty projects scrolls the sidebar, or the phone drawer, to the last project
- **THEN** the workspace control stays pinned and the shared navigation scrolls with the groups

## REMOVED Requirements

### Requirement: Habits and stats in every space
**Reason**: Its destinations are primary destinations ("Habits and stats as primary destinations").
**Migration**: The group's fold state is no longer read; the destinations follow Projects in the destination order.
