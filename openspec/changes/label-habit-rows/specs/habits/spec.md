# Spec Delta

## ADDED Requirements

### Requirement: A habit on a label's page
While Habits is on, a label's page in its list layout SHALL draw an open habit carrying the label once, as its habit row, in its place among the page's tasks, and SHALL leave out the records that row stands for (entries moved to another day, done or skipped days), as a project's list does.

#### Scenario: Stretch under health
- **WHEN** Stretch, a daily habit labelled health whose yesterday entry was moved to tomorrow, is on the health label's page
- **THEN** the page shows Stretch once, as its habit row with a check button, and checking it in keeps today
