## ADDED Requirements

### Requirement: Links to goals, stats, measures and activities
A note SHALL also link to a goal, a stat, a measure or an activity, stored as link formatting whose address is `?goal=<id>`, `?stat=<id>`, `?measure=<id>` or `?activity=<id>` (an activity's task id), read by the same rules as the other links. The `[[` picker SHALL offer the live goals, stats and measures while Goals is on and the live activities while Habits is on, ranked with the other items and grouped after projects as Goals, Stats, Measures and Activities; an activity SHALL be offered as an activity and not also as a task; none of them SHALL be offered in a note of a shared project. A link to one the device can read SHALL read as its current title with its kind's mark and SHALL open its page (the goal; the stat or the measure in Goals; the activity in Activities); a deleted one SHALL read muted and open nothing. The MCP `get_note` SHALL list these links with their kind and, when the caller can read the target, its title.

#### Scenario: Link a goal from a plan
- **WHEN** the user types `[[run` in a note with Goals on and presses Enter on the goal "Run a half marathon"
- **THEN** the note shows a link reading "Run a half marathon" with the goal mark, stored as `[Run a half marathon](?goal=<id>)`, and choosing it opens the goal's page

#### Scenario: An activity
- **WHEN** the user types `[[walk` with Habits on and the activity "Walk after lunch" exists
- **THEN** the picker lists it once, under Activities, and the link opens it in Activities

#### Scenario: Switch off
- **WHEN** Goals is off and the user types `[[`
- **THEN** no goal, stat or measure is offered, and an existing goal link in the note still reads its title

#### Scenario: Deleted stat
- **WHEN** a note links to a stat that is then deleted
- **THEN** the link reads its stored text, muted, and opens nothing
