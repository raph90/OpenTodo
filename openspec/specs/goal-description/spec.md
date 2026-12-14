# goal-description Specification

## Purpose
A goal's description: a collaborative Markdown note at the top of the goal page where the person writes the context behind the goal.

## Requirements

### Requirement: Goal description fields
A goal SHALL have the additive fields `description` (text, the Markdown projection) and `notes_doc` (a mergeable document), both empty by default and both user-written content. They SHALL be written through the op log as a pair in one batch, editable offline, and SHALL converge as task and project notes do: concurrent edits on two devices SHALL merge rather than overwrite, and a plain-text `description` write SHALL be folded into the document. A goal synced before this change SHALL read as having an empty description. For an account with end-to-end encryption both fields SHALL be encrypted on the device. The Goals HTTP API and the JSON export SHALL carry both fields; history SHALL show `description` as the readable revision and never the document.

#### Scenario: Two devices edit the description offline
- **WHEN** a phone adds a line to the top of a goal's description and a laptop adds a line to the bottom, both offline, and both then sync
- **THEN** both devices show both lines, and the goal's `description` matches the merged document on each

#### Scenario: Older goal
- **WHEN** a goal created before this change is opened
- **THEN** its page shows no description and the goal page's actions offer Add description

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption saves a goal description
- **THEN** the server stores only ciphertext for `description` and `notes_doc`

#### Scenario: API patch
- **WHEN** an authenticated client sends `PATCH /api/v1/goals/{id}` with a `description`
- **THEN** the server writes it through the op log and devices fold it into the goal's document on their next sync

### Requirement: Description on the goal page
While Goals is on, a goal's page SHALL show its description as rendered Markdown at the top of the page, under the page header and above the period switch and the progress cards. Activating the rendered description, or pressing <kbd>Shift</kbd>+<kbd>P</kbd> on the goal page outside a text field, SHALL open it in place in the same editor as project notes; <kbd>Esc</kbd> SHALL save and close it. An empty description SHALL draw nothing, and the goal page's actions SHALL offer **Add description**, which opens the editor. A description taller than about eight lines SHALL fold with Show more and Show less, the choice remembered per device and never synced. The description SHALL render and edit offline, and every action SHALL be reachable by keyboard alone.

#### Scenario: Add a description
- **WHEN** a person chooses Add description on a goal page, types "Why: sleep is the base of everything", and presses Esc
- **THEN** the page shows that text rendered above the period switch, offline too

#### Scenario: Keyboard only
- **WHEN** a person on a goal page presses Shift+P, types, and presses Esc
- **THEN** the description is saved and focus returns to the page

#### Scenario: Long description folds
- **WHEN** a goal's description is twenty lines long
- **THEN** the page shows about eight lines with Show more, and the choice to unfold is kept on this device after a reload
