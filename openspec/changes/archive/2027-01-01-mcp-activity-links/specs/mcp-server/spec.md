## ADDED Requirements

### Requirement: Activity links through MCP

The MCP server SHALL offer `link_activities`, which links one private listed activity to another as the app's "Linked activities" does: the same effect id and `activity_link` config, an amount per log or per `per` units logged, and the same review of past logs. A past log with a same-day log of the target, or an earlier total, SHALL need a choice (`add`, `skip`, or the target log it matches); without one the call SHALL fail with `needs_review`, listing those logs and their candidates, and change nothing. A link that closes a cycle, a non-positive amount, or an activity that is not private and listed SHALL be refused. Changing an existing link SHALL keep its earlier choices unless `past` overrides them.

#### Scenario: A pie counts as a sugar occasion

- **WHEN** an assistant links Mince pie to Processed sugar occasion with amount 1 and no past log needs a choice
- **THEN** the link is saved and each pie log, past and future, adds one occasion

#### Scenario: A same-day log needs a choice

- **WHEN** a pie log shares its day with a sugar occasion log and `past` has no choice for it
- **THEN** the call fails with `needs_review` naming both logs, and nothing changes
- **AND** calling again with `past` matching the pie log to that occasion saves the link without counting it twice

#### Scenario: A cycle is refused

- **WHEN** an assistant links Processed sugar occasion back to Mince pie
- **THEN** the call fails and nothing changes
