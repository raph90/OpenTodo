## ADDED Requirements

### Requirement: Project time sectors
A project SHALL have an optional time sector, the additive op field `sector`: an ISO week (`YYYY-Www`), a month (`YYYY-MM`) or a quarter (`YYYY-Qn`) valid as a task's sector is, absent or empty meaning none. A project's sector and its start date and deadline MAY be set together; setting one SHALL NOT clear the other, and where both are set the dates SHALL place the project. The project-dates rule SHALL read a project's span from its dates, or, when it has neither date, from its sector's first and last day; a project with no dates and no sector has no span and always fits. A sub-project's span SHALL sit inside its parent's span read the same way, and the app, the REST API and the MCP tools SHALL refuse a write that breaks it and say why, naming the parent's period when its sector bounds it. Dates… SHALL offer a Planned for choice of the six relative periods, later weeks, months and quarters, and none, while the Time sectors switch is on or the project has a sector. The project header SHALL show the sector as a task's reads ("Next month", "Q1 2027", "From week 43" once ended) when the project has no dates. The roadmap SHALL draw a project without dates as a bar over its sector's period. The REST project body, `POST /api/v1/projects/{id}/dates-check` and the MCP tools `create_project`, `update_project` and `list_projects` SHALL carry `sector` (null when none); a value that is not a period, a relative word included, SHALL be refused with `invalid_input` and nothing written.

#### Scenario: Plan a sub-project for a month
- **WHEN** the owner chooses Planned for: March 2027 in a sub-project's Dates… and saves
- **THEN** `sector` is written as `2027-03` in one operation, the header reads "March 2027", and the roadmap draws its bar from 1 to 31 March

#### Scenario: A month inside a quarter
- **WHEN** a sub-project of a parent planned for 2027-Q1 is planned for 2027-02
- **THEN** the write is accepted

#### Scenario: A period outside the parent
- **WHEN** a sub-project of a parent planned for 2027-Q1 is planned for 2027-04
- **THEN** the write is refused with the parent's period in the reason, and nothing is written

#### Scenario: Dates and sector together
- **WHEN** a project planned for 2027-03 gets a start of 3 March and a deadline of 28 March
- **THEN** both are kept, the header reads the dates, and the roadmap bar runs from 3 to 28 March

#### Scenario: Not a period
- **WHEN** an assistant calls `update_project` with `sector: "next month"`
- **THEN** the call is refused with `invalid_input` and the project is unchanged

#### Scenario: The switch off
- **WHEN** Time sectors is off and a project has no sector
- **THEN** Dates… shows only the start date and deadline
