# Spec Delta

## ADDED Requirements

### Requirement: Habits timed in a slot
On Day and Week, a timed habit whose start falls inside a slot of that day (today's habit, one of its instances, another day's occurrence, or a day's check-in record) SHALL be listed in the slot after its tasks, with its time, and SHALL NOT be drawn as a block of its own. Its circle SHALL check in today's habit or a pending instance of today, and SHALL read done or skipped as recorded otherwise. A habit's block or instance dropped on a slot SHALL land at that time of the grid.

#### Scenario: Stretch in Admin
- **WHEN** Admin runs 16:00–19:00 today and Stretch, a daily habit, is due at 16:30
- **THEN** Admin lists Stretch with 16:30 after its tasks, no separate Stretch block is drawn, and ticking its circle checks Stretch in for today

#### Scenario: An instance dropped on a slot
- **WHEN** Stretch's 13:00 instance is dragged onto Admin at 16:15
- **THEN** the instance moves to 16:15 and is listed in Admin
