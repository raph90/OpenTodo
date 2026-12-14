# Spec Delta

## ADDED Requirements

### Requirement: A habit page returns where it was opened from
A habit's page opened from the Calendar or Today SHALL offer Back to that view, named for it ("Calendar", "Today"), and SHALL return to it as it was (its mode and date). Opened from anywhere else, Back SHALL open the Habits screen as before.

#### Scenario: From the calendar
- **WHEN** the user double-clicks a habit's block in the Week and then selects Back on the habit's page
- **THEN** the Week opens again on the same week
