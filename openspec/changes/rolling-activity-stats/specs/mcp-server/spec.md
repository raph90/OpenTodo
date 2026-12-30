## ADDED Requirements

### Requirement: Configure rolling stats through MCP
An assistant SHALL be able to discover activity sections including empty ones by ID and name, inspect activities and create or edit their title, section, unit and usual amount. It SHALL be able to use a scheduled habit created through `create_tasks` or an existing habit for confirmation. It SHALL be able to create and edit activity measurements and composites, including all rolling settings, member IDs and weights. `stat_summary` SHALL expose the saved settings, coverage, rate and level for verification.

Reads SHALL reflect only synced, permitted data. All writes SHALL require the existing agent write gate, respect project exclusions and encrypted content rules, support undo and converge through the same operations as offline edits. MCP requires a connection; offline clients SHALL see changes on sync. Reject unavailable references, invalid ranges, duplicate members and cycles without partial writes. Keep unrelated fields, logs and effects intact.

#### Scenario: Repeat setup without duplicates
- **WHEN** an authorized client finds an existing section, creates an activity there and later edits its stat by ID
- **THEN** reading it back returns the new settings on the same stat and no duplicate activity

#### Scenario: Replace one member
- **WHEN** the client swaps a nutrition member of Health for a new composite at the same weight
- **THEN** the other members and weights are unchanged and the previous stat and logs remain readable

#### Scenario: Write refused
- **WHEN** a read-only client asks to edit a stat or activity
- **THEN** no write tool is advertised and the request cannot change data

#### Scenario: Invalid source
- **WHEN** a client selects a habit in an excluded project
- **THEN** the call fails without disclosing the habit or saving any settings
