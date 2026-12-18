# Spec Delta

## ADDED Requirements

### Requirement: Activity amount maps
An activity's page SHALL show square days for the current month and the last 53 weeks through today. Both maps SHALL respect the chosen start of the week. Each day SHALL show the same total as History for this activity. Larger amounts SHALL use stronger shades, with neutral squares for days without logs. The date and amount with its unit SHALL be available without relying on colour or a mouse. The maps SHALL work offline and converge with History after sync.

#### Scenario: Daily amounts rather than entry counts
- **WHEN** the owner logs 10 g twice on Monday and 80 g once on Tuesday, with nothing on Wednesday in the current month
- **THEN** both maps expose 20 g on Monday and a stronger shade for 80 g on Tuesday, with Wednesday neutral

#### Scenario: Offline correction
- **WHEN** the owner removes the only entry for today while offline
- **THEN** both maps immediately show today as neutral and other devices show the same after sync
