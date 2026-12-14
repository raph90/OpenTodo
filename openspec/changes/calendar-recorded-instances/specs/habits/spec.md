# Spec Delta

## ADDED Requirements

### Requirement: Recorded instances on earlier days
On Day and Week, a habit made of instances SHALL draw its instances on any day in view that has instance records and no day record, each in its recorded state at its recorded or moved time, and SHALL offer no check-in on them.

#### Scenario: Half a Monday
- **WHEN** on Monday Stretch's 09:00 instance was checked in and its 13:00 instance skipped, and on Wednesday the person views the week
- **THEN** Monday shows Stretch done at 09:00 and skipped at 13:00, and neither block offers a check-in
