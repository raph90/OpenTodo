## MODIFIED Requirements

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

## ADDED Requirements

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
