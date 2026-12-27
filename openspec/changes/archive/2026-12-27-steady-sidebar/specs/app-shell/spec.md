## MODIFIED Requirements

### Requirement: Sidebar structure
The sidebar SHALL show, top to bottom: the workspace control (the current workspace's picture and name, opening the workspace switcher, see "Workspace picture") with a search button beside it (search and commands), pinned at the top; then, in one scroller, the primary destinations Inbox, Today, Upcoming, Anytime, Projects (opening All projects), Calendar (Day, Week, Month, Quarter or Plan, as last used), Views and Notes while enabled, then a "More" group collapsed by default (Templates, Completed, Review, Statistics, Focus, Updates when a project is shared, Locations, Routines, Trash, New view, Ask when available, then Add features while the current workspace has a feature off, opening Settings → Features), the Favourites group when the user has pinned anything in the current workspace, then Projects, Labels and Views, each collapsible with its state remembered on the device and its item count on the header while collapsed; then one pinned footer row holding the account (avatar and name, opening the account menu), the assistant launcher when the assistant is available, notifications; then, under it, the brand line (see "Brand line in the sidebar footer"), whose place the sync status takes while it needs attention (see "Sync status is quiet"). Every group, row and count SHALL be those of the current workspace. On a device that has not stored a state for a group, Projects SHALL start open and Labels and Views SHALL start closed. From 768 px with a fine pointer, More SHALL instead be a row after the primary destinations that opens a menu of those destinations, carrying the same marker on the row. On a desktop window from 768 px wide, while pinning them leaves the scroller at least 200 px (at least 640 px tall before the sidebar is measured), the space switch and the primary destinations (with the More row when More is a menu) SHALL also be pinned, under the workspace control, so that only the part from Favourites down scrolls; the More group, when it is a group, and the sidebar's find field SHALL stay in the scroller. On a shorter window and in the phone drawer, only the workspace control, and the footer with the day's schedule above it, SHALL be pinned, so promoted destinations never take the scroller's room. On a screen where everything fits, nothing scrolls. The Views group SHALL be shown only once the user has a saved view in the current workspace and the Labels group only once the user has a label there; an empty group shows nothing, not a placeholder sentence.

The primary destinations SHALL be the same set in every "How you work" mode, within the interface budget of eight (`web/src/app/budget.json`), and SHALL be listed in the user's destination order (`appearance-preferences` "Primary destination order"); the list above gives the default order. All projects SHALL also open from the Projects group's "All" action and `g Shift+P`. Waiting, Someday and Assigned to me are built-in views on the Views page (`custom-views` "Built-in views"), pinned to Favourites like any view; the Loop home, Next, the Daily check and the Calendar's Year are not destinations (their addresses open Today, Anytime, Today and Month).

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

Promoted destinations (`appearance-preferences` "Sidebar destinations preference") SHALL follow the default destinations and leave the More group. The workspace control is not a destination and SHALL not count against the eight. A stored promotion or order entry naming a destination that no longer exists SHALL be ignored and kept in the row unchanged.

#### Scenario: Default sidebar
- **WHEN** a user with projects, labels, saved views and no favourites opens the app on a 1280×800 screen on a device that never stored a group state
- **THEN** the workspace control, primary destinations and the More group are visible above Projects (open), Labels (closed, "Labels 3") and Views (closed, "Views 2"), no Favourites group is shown, the footer is one row that is visible without scrolling, and only the part between the workspace control and the footer scrolls when the project tree is long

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
- **WHEN** the user has "Run" (Morning, done today) and "Read" (This Evening, due today) and selects Habits in Habits and stats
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
- **WHEN** the user has the goal "Get fit" and selects Goals in Habits and stats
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

### Requirement: Sidebar header row
The top of the sidebar SHALL be one header row holding the workspace control on the left (the current workspace's picture and name, see "Workspace picture"), then the search and commands button, then the Add task button at the row's end, on every screen (see "Add task in the sidebar"). The instance's mark and name SHALL be in the brand line at the sidebar's end, not in the header (see "Brand line in the sidebar footer"). The header row SHALL keep its left part a slot holding the workspace control, while its buttons and everything below the row stay unchanged. On the icon rail the row SHALL show the workspace's picture alone, centred, with the workspace's name as its tooltip and accessible name, and SHALL be followed at the top of the rail by Search and Add task, in that order, each as its mark alone with its name in the tooltip. The workspace's name SHALL be set in the interface typeface at the body size with the strong text tone. The header row SHALL be rendered from local data only and SHALL look the same offline.

#### Scenario: Header at rest
- **WHEN** a user opens the app on a 1280×800 screen in light and in dark
- **THEN** the sidebar starts with the workspace's 20 px picture, its name, the search button and the Add task button in one row of 40 px or less, and no tick-in-a-square image and no app mark is in the header

#### Scenario: Icon rail
- **WHEN** the user collapses the sidebar with `[`
- **THEN** the top of the rail shows the workspace's picture, then Search, then Add task; hovering or focusing the picture reads the workspace's name, and the footer holds no Search button

#### Scenario: Branded header
- **WHEN** the owner set a logo and the name "Acme Tasks"
- **THEN** the header row shows the workspace's picture and name, and the logo and "Acme Tasks" are in the brand line at the sidebar's end

#### Scenario: Replaceable left part
- **WHEN** the workspace control renders in the header's left part
- **THEN** the Add task and search buttons keep their place and shortcuts, the primary destinations start at the same vertical position, and the sidebar's tests for the destinations, groups and footer pass unchanged

#### Scenario: A long workspace name
- **WHEN** the workspace is named "Household and garden projects 2027" in the 256 px sidebar
- **THEN** the name ends with an ellipsis before the search button, the full name is the control's tooltip, and both buttons keep their size

#### Scenario: Notes space
- **WHEN** the Notes page is open
- **THEN** the header row holds the workspace control, Search and Add task, as on Today

### Requirement: Favourites group
The Favourites group of the Tasks space SHALL list the user's pinned projects, labels and saved filters in the user's order, each with the icon or colour and the live open-task count its own group shows, opening the same destination. Pinned standalone notes SHALL be listed in the Notes space's Pinned group instead (see "Sidebar spaces"), and the favourites list SHALL keep their entries unchanged. Items SHALL be reorderable from their menus and by keyboard, and unpinnable from their menus. The group SHALL reflect pins, order and renames from the user's other devices after sync, and SHALL render from local data so it is correct offline.

#### Scenario: Mixed kinds in order
- **WHEN** the user pins "Website launch" (project, 5 open), "Deep work" (filter, 4 matches) and "errand" (label, 3 open) and moves "Deep work" to the top
- **THEN** the group reads "Deep work 4", "Website launch 5", "errand 3" on this device now and on other devices after sync, and each row opens its view

#### Scenario: Pinned item removed
- **WHEN** a pinned project is archived or deleted on another device and this device syncs
- **THEN** it leaves the Favourites group without a reload and reappears if it is restored

#### Scenario: Pinned offline
- **WHEN** the device is offline and the user pins a label
- **THEN** it appears in Favourites at once, survives a reload, and reaches the user's other devices when the network returns

#### Scenario: Pinned note
- **WHEN** the user pins the note "Wi-Fi" and renames it "Home Wi-Fi" on another device
- **THEN** the Favourites group lists "Home Wi-Fi" after sync on every screen, in its place among the other pins, and Move up and Move down move it one place among them

### Requirement: Habits and stats in every space
The Habits and stats group SHALL list Habits and Activities when enabled, and Stats, Goals and Measures when enabled. The group SHALL precede More in the sidebar and drawer. Each link SHALL open the named screen directly. The goals themselves SHALL be listed on the Goals screen, not in the sidebar. The group SHALL hide when neither feature is enabled.

#### Scenario: Stats from Tasks
- **WHEN** the Habits and Goals spaces are on and the owner, on Today, chooses Stats under Habits and stats
- **THEN** the Stats tab opens, and Goals and Measures remain available

#### Scenario: Folded
- **WHEN** the owner folds Habits and stats and reloads
- **THEN** the group is folded

#### Scenario: Habits only
- **WHEN** the Habits space is on and the Goals space is off
- **THEN** Habits and stats lists Habits and Activities only

#### Scenario: Measures from Notes
- **WHEN** Goals is enabled and a person selects Measures from the sidebar or drawer on the Notes page
- **THEN** Measures opens directly without first visiting Stats
