# Spec Delta

## MODIFIED Requirements

### Requirement: Part of the day in the due order
While day parts are on, ordered by Due date, the tasks of one day SHALL be listed by part of the day: Morning, Afternoon and This Evening, then the tasks with neither a part, a due time nor a calendar slot last. A task's part SHALL be its stored part or, without one, the part its due time falls in or, without a time, the part its calendar slot's start falls in. Within a part, tasks with a due time (or a slot's start) SHALL come by time, then those without, then by the existing tie-breaks. This SHALL apply in Upcoming's days, in Today under every grouping and in Earlier (each day apart). In Upcoming, Manual order SHALL keep the part as the first key within a day. It SHALL apply only while day parts are on; with them off, the order SHALL be as before. The order is computed on the device without writes and follows synced changes live.

#### Scenario: Upcoming's Thursday
- **WHEN** day parts are on and Thursday holds an Evening task, an untimed task without a part, a Morning task without a time and a task due at 09:00
- **THEN** Upcoming lists the 09:00 task, the Morning task, the Evening task and the untimed task, in that order

#### Scenario: Today by project
- **WHEN** day parts are on, Today is grouped by Project and ordered by Due date, and "Work" holds a task due at 19:00 and a Morning task
- **THEN** "Work" lists the Morning task first

#### Scenario: Day parts off
- **WHEN** day parts are off
- **THEN** Upcoming orders Thursday's tasks by due date as before

#### Scenario: A slot at lunchtime
- **WHEN** day parts are on and Today holds a task due at 09:30, two tasks in a 12:30 slot and a task with no time
- **THEN** Today lists the 09:30 task, the slot's two tasks, then the task with no time
