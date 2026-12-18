## MODIFIED Requirements

### Requirement: Stats tab and a stat's page
The Goals space SHALL have a Stats tab next to Goals and Measures, on every screen width and on the phone.

**The tab:**
- one row per stat, in the owner's order by default, with its icon, title, level, band, change over the period and a sparkline;
- the period SHALL be the Goals space's period switch (1, 4 or 12 weeks), shared with Measures;
- New stat;
- with no stats: one line and a link to the Stats guide.

**A stat's page:**
- its level, band and change over the period;
- a chart of its level over the period, with the bands as stripes behind;
- its effects, each with its source, trigger and points, added, edited and removed in place;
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

#### Scenario: Ordering rows by score
- **WHEN** the owner turns on score sorting
- **THEN** the tab SHALL keep composite roots before other roots and show the highest current numeric level first within each group
- **AND** it SHALL order each composite’s members by current level without moving any member out of its parent
- **AND** ties SHALL retain their previous default order, and rows without a reading SHALL come after all numeric scores, including zero, in their group

#### Scenario: Returning to default order
- **WHEN** the owner switches score sorting off after folding a composite and selecting a stat for the chart
- **THEN** the tab SHALL restore its default row order without changing folds, selection or chart order

#### Scenario: Sorting offline
- **WHEN** a score changes locally or arrives through sync while score sorting is on
- **THEN** the tab SHALL reflect the new score order using local data, without writing stat positions
- **AND** devices with the same data and score order selected SHALL agree on the ranking
