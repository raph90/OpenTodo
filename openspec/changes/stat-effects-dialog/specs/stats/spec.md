## MODIFIED Requirements

### Requirement: Stats tab and a stat's page
The Goals space SHALL have a Stats tab next to Goals and Measures, on every screen width and on the phone.

**The tab:**
- one row per stat, in the owner's order when score sorting is off, with its icon, title, level, band, change over the period and a sparkline;
- the period SHALL be the Goals space's period switch (1, 4 or 12 weeks), shared with Measures;
- New stat;
- with no stats: one line and a link to the Stats guide.

**A stat's page:**
- its level, band and change over the period;
- a chart of its level over the period, with the bands as stripes behind;
- for an effort stat, an “Effects” button instead of inline controls. It SHALL open a modal named “Effects” on desktop and phone, even with no effects. The owner SHALL be able to add, edit and remove effects there, with each source, trigger and points value shown. These changes SHALL work offline and converge under the existing effect rules after sync;
- "What moved it": for each day of the period with points, each action and its points, newest day first, and the drift over the period in one line;
- Edit (title, icon, colour, baseline, how long it lasts, bands) and Delete, with Undo.

The tab and the page SHALL work offline and SHALL stay within the interface budget: one scroller, no more than two rows of chrome above the first row.

#### Scenario: The Stats tab
- **WHEN** the owner has Nutrition at 62 (+4 over 4 weeks) and Focus at 38
- **THEN** the Stats tab shows Nutrition, Good, +4, and Focus, Bad

#### Scenario: What moved it
- **WHEN** the owner logged two pizzas on Friday and went to the gym on Saturday, and Nutrition has "Pizza −3"
- **THEN** Nutrition's page lists Friday: Pizza ×2 −6, and the drift over the period

#### Scenario: On a phone
- **WHEN** the owner opens the Goals space on a phone
- **THEN** it has the Stats tab, and a stat opens as its page

#### Scenario: Empty
- **WHEN** the owner opens the Stats tab with no stats
- **THEN** it shows one line and a link to the Stats guide

#### Scenario: Add an effect offline
- **WHEN** the owner opens “Effects” on an effort stat with no effects while offline
- **THEN** the owner can search for a source, set points and choose “Add” without leaving the modal
- **AND** reopening the modal shows the saved effect

#### Scenario: Dismiss one layer at a time
- **WHEN** the owner presses Escape in the open source picker
- **THEN** the picker closes and the effect editor stays open
- **AND** pressing Escape again closes the modal and returns focus to “Effects” without adding a draft

#### Scenario: Dismiss while editing existing points
- **WHEN** the owner dismisses “Effects”, including by pressing Escape while an existing effect’s Points field has focus
- **THEN** the editor SHALL save a valid change to those points, even offline, and converge under the existing effect rules after sync
- **AND** it SHALL discard any unfinished Add draft

#### Scenario: Ordering rows by score
- **WHEN** the owner turns on score sorting
- **THEN** the tab SHALL show the roots by current numeric level, highest first, a composite among the other stats by its own level
- **AND** it SHALL order each composite’s members by current level without moving any member out of its parent
- **AND** the top-level list and each composite's member list SHALL each be ordered on its own: within a list, ties SHALL retain their previous default order, and rows without a reading SHALL come after every numeric score in that list, including zero

#### Scenario: Returning to default order
- **WHEN** the owner switches score sorting off after folding a composite and selecting a stat for the chart
- **THEN** the tab SHALL restore its default row order without changing folds, selection or chart order

#### Scenario: Sorting offline
- **WHEN** a score changes locally or arrives through sync while score sorting is on
- **THEN** the tab SHALL reflect the new score order using local data, without writing stat positions
- **AND** devices with the same data and score order selected SHALL agree on the ranking

### Requirement: Over time on the Stats tab
The Stats tab SHALL show one chart of the levels of the stats the owner ticks, over the chosen period, above the rows and in the same scroller.
- Each stat SHALL have its own line in its colour.
- The default band stripes SHALL be behind the lines.
- With none ticked, the chart SHALL be hidden.
- The ticks SHALL be remembered on the device.

Composites SHALL be listed first, unless the owner turns on score sorting: then the rows SHALL follow "Ordering rows by score".

#### Scenario: Ticking two stats
- **WHEN** the owner ticks Health and Nutrition on the Stats tab
- **THEN** one chart above the rows shows both, and it is still there after a reload
