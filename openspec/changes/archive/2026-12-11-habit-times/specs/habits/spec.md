## ADDED Requirements

### Requirement: Habit times
A habit SHALL have times: zero or more distinct times of the day, at most 6, kept sorted, the first being its due time. A habit with zero or one time SHALL behave as before this change. With two or more times, each time SHALL be an instance of each scheduled day. A habit without saved times SHALL read its times from its reminders, as before.

#### Scenario: One time
- **WHEN** a habit has one time, 08:00
- **THEN** one check-in keeps the day, as before

#### Scenario: Reading old habits
- **WHEN** a habit saved before this change has reminders at 10:50, 14:00 and 18:00
- **THEN** its times are 10:50, 14:00 and 18:00 until it is saved again

### Requirement: Instances
For a habit with two or more times, each instance SHALL be checked in, done tiny or skipped on its own. The day SHALL be kept when every instance is done, as tiny when any instance was tiny. A skipped instance SHALL mean the day is not kept. Skip this day SHALL still excuse the whole day. A partly done day SHALL show its share, and SHALL count as missed for streaks and strength once it is over. Done, Tiny, Skipped and Clear on a whole day SHALL set every instance of it. An amount habit SHALL keep counting its amount, its times placing only its rows and reminders. Instances SHALL never appear as tasks.

#### Scenario: All done
- **WHEN** a habit has times 09:00, 13:00 and 18:00 and all three are checked in
- **THEN** the day is kept and the habit's card is full

#### Scenario: Partly done
- **WHEN** two of three instances are checked in and the day ends
- **THEN** the day shows 2 of 3 and is missed for the streak

#### Scenario: Skipping an instance
- **WHEN** one instance is skipped and the other two are done
- **THEN** the day is not kept

#### Scenario: Tiny
- **WHEN** every instance is done and one was the tiny version
- **THEN** the day is kept as tiny

### Requirement: Moving and slotting an instance
An instance SHALL be movable to another time of its own day, for that day only, by dragging its row or calendar block or with Move to…, with Undo. An instance SHALL be addable to and removable from a calendar slot of its day, and SHALL be drawn under that slot.

#### Scenario: Move
- **WHEN** today's 14:00 instance is dragged to 16:30
- **THEN** its row and block are at 16:30 today, and tomorrow's instance is at 14:00

#### Scenario: Slot
- **WHEN** today's 14:00 instance is dropped on a 14:00–15:00 slot row
- **THEN** it is listed under the slot and checking it in there counts it

### Requirement: Reminders follow the times
A habit SHALL have one reminder setting for all its times: off, at the time, or 5, 10, 15 or 30 minutes before. A reminder SHALL not fire for an instance that is done or skipped, and SHALL fire at a moved instance's new time.

#### Scenario: Done early
- **WHEN** the 14:00 instance is checked in at 13:00 with reminders at the time
- **THEN** no reminder fires at 14:00 that day

#### Scenario: Moved
- **WHEN** today's 14:00 instance is moved to 16:30 with reminders 10 minutes before
- **THEN** its reminder fires at 16:20 today, not at 13:50

### Requirement: Drawing instances
Today SHALL list a row per pending instance at its time and keep the habit's card, filled by the day's share and showing done of total; the card SHALL check in the next pending instance. The calendar SHALL draw a block per instance. The Habits page SHALL draw a partly done day as a share-filled mark.

#### Scenario: Today
- **WHEN** a habit with times 09:00, 13:00 and 18:00 has the 09:00 instance done
- **THEN** Today lists rows at 13:00 and 18:00 and the card shows 1/3, a third filled
