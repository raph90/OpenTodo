# today-pins Specification

## Purpose
Charts pinned to Today: Pin to Today on the pages of stats, measures, activities, habits and goals, and the Pinned strip on Today that shows each with its reading.

## Requirements

### Requirement: Pin a chart to Today
The menu of a stat's, a measure's, an activity's, a habit's and a goal's page SHALL offer **Pin to Today**, and **Unpin from Today** while it is pinned. A stat, measure, activity or habit pinned to Today SHALL be kept in `user_prefs.today_pins` as "kind:id", in the order it was pinned; a goal SHALL be pinned by its own `pinned_to_today`. Pinning SHALL be one synced op that works offline and reaches the user's other devices. An entry this version cannot read SHALL be skipped and kept.

#### Scenario: Pin a measure
- **WHEN** the user chooses Pin to Today in the measure Weight's menu
- **THEN** Weight is pinned to Today on every device after sync, and the menu then offers Unpin from Today

#### Scenario: An unknown pin
- **WHEN** another client stored a pin of a kind this version does not know and the user pins a habit
- **THEN** the unknown pin is kept and the habit is added after it

### Requirement: Pinned on Today
While anything is pinned, Today SHALL show a Pinned strip above its list, in place of its Goals strip: the pinned goals' cards as before (title, progress, the week's change, on pace), then a card for each other pin in the pinned order, with its name and reading. A stat SHALL read its level and a trend, a measure its latest reading (or "No reading") and a trend, an activity today's amount, and a habit the days kept this week and a trend of the days kept in each of the last eight weeks. A card SHALL open its page. A pin whose item is gone, or whose feature is off, SHALL be left out. With nothing pinned the strip SHALL not be drawn, and no goal or habit data SHALL be read for it. The strip SHALL render from local data and work offline.

#### Scenario: A habit and a measure
- **WHEN** the user has pinned the measure Weight and then the habit Read, and kept Read on three days this week
- **THEN** Today's Pinned strip shows Weight, then Read with "3 days this week"

#### Scenario: Nothing pinned
- **WHEN** nothing is pinned to Today
- **THEN** Today shows no Pinned strip

#### Scenario: A feature turned off
- **WHEN** the habit Read is pinned and the user turns Habits off
- **THEN** Today's Pinned strip leaves Read out
