# Spec Delta

## ADDED Requirements

### Requirement: An overdue habit stands on today
The calendar's Day, Week, Month and Plan, its density marks and the sidebar schedule SHALL draw an open habit that is not graduated and whose current occurrence is before the logical today on today, at its time, as Today lists it. The stored task SHALL not change; a drag of its block SHALL move today's time as for a habit due today.

#### Scenario: Drink water at noon
- **WHEN** "Drink water" (3 glasses a day, at 12:00) was not met yesterday and today's Week is open
- **THEN** its block stands on today at 12:00
