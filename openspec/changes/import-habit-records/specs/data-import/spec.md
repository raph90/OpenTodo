# Spec Delta

## ADDED Requirements

### Requirement: Own export restores habit records
Importing an own export SHALL recreate its habit tallies and habit instances with their original ids and fields, after the tasks, when their habit series is in the file or in the importing account; a record whose habit is in neither SHALL be an error row and SHALL not be written. Undoing the import SHALL remove them with the rest.

#### Scenario: Glasses of water come back
- **WHEN** an own export holds "Drink water" (3 glasses a day) with a tally of 2 for today and an instance of "Stretch" checked in at 10:00, and it is imported into an empty account
- **THEN** today shows 2 of 3 glasses for Drink water and Stretch's 09:00 instance reads done at 10:00

#### Scenario: A record without its habit
- **WHEN** a tally in the file names a habit that is neither in the file nor in the account
- **THEN** the preview lists it as an error and nothing is written for it
