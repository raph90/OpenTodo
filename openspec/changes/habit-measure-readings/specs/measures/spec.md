## ADDED Requirements

### Requirement: Optional measure readings at each habit check-in

In the habit editor the owner SHALL be able to link multiple existing read or counted measures. Each link SHALL have an optional preset. Every completed instance in the web app SHALL offer one editable field per linked measure, even when the habit repeats within a day or week. An empty field SHALL leave its measure unchanged. The owner SHALL be able to skip all readings without losing the check-in.

Saving SHALL record the selected values together on the instance's date using each measure's format: a reading for a read measure, an addition for a counted measure. Existing habit values and goals using them SHALL remain unchanged. Editing a preset SHALL NOT rewrite history.

Links and readings SHALL work offline and remain private to the measure owner. After sync, devices SHALL agree on the links and readings. Replaying a submission SHALL NOT duplicate its readings; distinct instances SHALL retain their separate readings.

#### Scenario: Accept, change or skip a suggestion
- **WHEN** a check-in suggests 30 training minutes and the owner changes it to 20, enters 18.5 for body fat, and leaves weight blank
- **THEN** training increases by 20 minutes, body fat records 18.5 percent, and weight has no new reading

#### Scenario: Two scheduled instances on the same day
- **WHEN** the owner completes the morning and evening instances of a habit and accepts a preset for both
- **THEN** the measure has two separate entries for that day

#### Scenario: A weekly target
- **WHEN** the owner checks in a weekly habit on Monday and again on Thursday
- **THEN** each check-in offers readings, without changing when the habit is due or how its target is counted

#### Scenario: No readings
- **WHEN** the owner dismisses the readings without saving
- **THEN** the habit instance remains complete and none of its measures change

#### Scenario: Sync after offline use
- **WHEN** a phone saves two readings for one check-in offline and sends the same changes twice after reconnecting
- **THEN** the owner's devices show exactly those two readings, and another member of a shared project cannot see the links or readings
