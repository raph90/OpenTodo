# Spec Delta

## ADDED Requirements

### Requirement: Goals and stats navigation

The feature setting and space switch SHALL name the space “Goals and stats”. When enabled, its desktop sidebar and phone drawer SHALL offer Stats, Goals and Measures links above Active goals. Each link SHALL select and remember its tab locally, including offline, without syncing the choice. The sidebar SHALL NOT list individual stats or measures.

#### Scenario: Open a tab from the drawer
- **WHEN** the owner chooses Measures from the phone drawer and later reopens the space
- **THEN** Measures opens both times and its link is selected

#### Scenario: Change tabs from the sidebar
- **WHEN** the owner chooses Stats and then Goals in the desktop sidebar
- **THEN** the Stats list opens first and the Goals list opens next, with only the current tab highlighted

#### Scenario: Only a list link can mark its own page as current
- **WHEN** the owner views a goal, stat or measure detail
- **THEN** neither the desktop sidebar nor the phone drawer marks any of the three list links as the current page
- **AND** opening a list marks only its link as the current page

#### Scenario: Feature off
- **WHEN** the owner turns off “Goals and stats” in Features
- **THEN** the space is absent from navigation
