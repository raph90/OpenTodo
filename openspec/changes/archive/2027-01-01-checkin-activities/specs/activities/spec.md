## ADDED Requirements

### Requirement: Activities inside a habit check-in
An activity log SHALL be able to belong to a habit check-in, by the check-in record's id in the log's `checkin_id`. Such a log SHALL be an ordinary log of its activity on the check-in's day, counted in the activity's totals, effects, stats and goals as any other, and moving its day SHALL keep the tie.

A kept check-in's dialog SHALL list under **Activities** the logs tied to it, each with its activity, amount and note, choosing one opening the log dialog to edit it, and SHALL offer **Add activity**: an activity, an amount (its usual serving to start) and a note, logged on the check-in's day and tied to it as one undoable change. An activity's History SHALL name a tied log's habit as "from {habit}".

Taking back, clearing, skipping or failing a check-in SHALL keep its tied logs, and when it has any, the toast SHALL offer **Remove activities**, which removes them as one more undoable change.

The assistant's `log_activity` SHALL accept `habit`, a habit's id: the log SHALL be tied to that habit's kept check-in on the log's day, and refused when the day has none. `get_habit` SHALL list, for each day it returns, the activities logged inside that day's check-in.

#### Scenario: A salad bar's parts
- **WHEN** Salad bar is checked in today and the user opens its check-in, chooses Add activity, Fish, 150 g, then Protein, 35 g
- **THEN** the check-in lists Fish 150 g and Protein 35 g, Fish's History shows today's 150 g "from Salad bar", and Fish's stats move as for any log

#### Scenario: Taking the check-in back
- **WHEN** the user takes back Salad bar's check-in
- **THEN** Fish and Protein stay logged and the toast offers Remove activities, which removes both with one Undo

#### Scenario: The assistant logs inside a check-in
- **WHEN** the assistant calls log_activity for Fish, 150, with habit Salad bar and Salad bar is checked in that day
- **THEN** the log is tied to that check-in; with no check-in that day the call is refused
