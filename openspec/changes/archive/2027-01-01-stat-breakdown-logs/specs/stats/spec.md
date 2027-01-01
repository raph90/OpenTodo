## ADDED Requirements

### Requirement: Breakdown rows open their sources and logs
On a stat's page, a Breakdown row SHALL open its source: an activity or habit its page, a project or label its list, a task its panel, and a measure its page (a habit's number the habit, another stat that stat). What lives in another workspace SHALL open there. An activity's row on a day SHALL instead fold open to that day's logs of the activity, newest first, each with its time, amount and note; choosing a log SHALL open the log dialog to edit it, and a last line SHALL open the activity. A row whose source is gone SHALL show as before and open nothing.

#### Scenario: An activity's logs
- **WHEN** Pizza was logged at lunch and at dinner on Friday and the user opens Pizza's row under Friday
- **THEN** both logs show, dinner first, with their notes, and choosing lunch opens it to edit

#### Scenario: A habit's row
- **WHEN** the user chooses Walk's row in the Breakdown
- **THEN** Walk's habit page opens
