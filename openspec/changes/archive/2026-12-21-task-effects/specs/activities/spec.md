## ADDED Requirements

### Requirement: A task's effects on its page
A task page SHALL show an Effects line when completing the task logs an activity or moves a stat. The line SHALL name the activity and each stat with its points. Activating a part SHALL open the task's Effects dialog: its activity, and its stats with their points, Remove and Add. The task panel, the task page and the phone task page SHALL show the same Effects. The task page's Add menu SHALL offer Activity while Habits is on and an activity exists, for a task that is not a habit and has no activity, and Stat while Goals is on, a stat exists and the task moves none. The activity shows only while Habits is on, and stats only while Goals is on. A repeating task's occurrence SHALL show and edit the effects of its series, deciding by the series whether it is a habit or finished; under This and following, and on a projected occurrence shown as This occurrence, the effects SHALL read as text, since an edit there would bypass the series split. A viewer SHALL see the line without a control.

#### Scenario: Points for a stat from the task
- **WHEN** a person chooses Add → Stat on a task, picks Energy and enters 5
- **THEN** the task's Effects line reads "+5 Energy", and Add no longer offers Stat

#### Scenario: Linking an activity from Add
- **WHEN** Habits is on and a person chooses Add → Activity and picks Walk
- **THEN** the Effects line names Walk, and its part opens the Effects dialog
