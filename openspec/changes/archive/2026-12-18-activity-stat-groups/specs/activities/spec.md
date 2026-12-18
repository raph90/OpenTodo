## MODIFIED Requirements

### Requirement: Activities tab and an activity's page
The Habits space SHALL switch between Habits and Activities with a tab control in its header. The choice SHALL be remembered on the device.

**The Activities tab** SHALL show:
- by default, one row per activity with its icon, name, usual serving, its effects in one line ("+£14 Takeaway spend · +1,200 kcal ≤ 600 treat kcal") and today's total;
- under them, today's and yesterday's totals per activity, each one editable;
- New activity in the header;
- when there are no activities, one line and a link to the Activities guide.

The owner SHALL be able to group the list by stat. Each activity SHALL appear once under every live effort stat to which it adds or subtracts points and every live measured estimate it holds. The list SHALL omit empty groups, follow the stats' display order, and keep activity order and row actions within each group. Activities without a qualifying effect SHALL appear under “No stat” at the end. Changing grouping SHALL NOT change either day's totals.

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
