# Spec Delta

## ADDED Requirements

### Requirement: A habit's change over time
A habit SHALL show its change in kept rate (days kept over days due, failed days due and not kept, skipped and rest days counting for neither and today only once kept) this week so far against the same days of last week, and this month so far against the same days of last month, in points, with a green up arrow for a rise and a red down arrow for a fall. With no day due in either span, the change SHALL not show. The habit's page SHALL show both; the Habits list and Today's habit cards SHALL show the week's.

#### Scenario: Better than last week
- **WHEN** a daily habit is kept Monday and Tuesday of this week, and on Wednesday last week was kept Monday, skipped Tuesday and missed Wednesday
- **THEN** its week's change reads up 50 points on last week
