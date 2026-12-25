# task-templates Specification

## Purpose
Save a private task tree once and create independent, scheduled copies on demand.

## Requirements

### Requirement: Personal task templates
The app SHALL offer Save as template on an accessible task and a keyboard-accessible Templates screen to list, use and delete saved trees. Templates SHALL never count as work, appear in task search or fire reminders. Saving, using and deleting SHALL work offline and sync through ordinary operations with per-field conflict resolution and idempotent replay.

#### Scenario: Save and reuse offline
- **WHEN** a person saves a task offline, changes the original and opens Templates
- **THEN** the saved tree retains its original values and becomes available on their other devices after sync

#### Scenario: Delete a template
- **WHEN** a person deletes a template after using it
- **THEN** the source and all copies remain intact and devices agree on removal after sync

### Requirement: Create from a template
Quick Add SHALL fuzzy-match personal templates after `t:` and require confirmation to create. Each use there or on Templates SHALL create fresh open tasks preserving ordered subtasks, title, description, project, section, labels, priority, energy, estimate, recurrence, activity links and reusable scheduling fields. Dates and reminders SHALL move by the calendar days from save to use. Offline copies SHALL sync as ordinary tasks without duplication on replay.

#### Scenario: Relative schedule
- **WHEN** a template saved Monday with a Wednesday deadline and a Tuesday 09:00 reminder is used on Friday
- **THEN** the copy is due Sunday with a Saturday 09:00 reminder and no inherited completion history

#### Scenario: Cancel Quick Add
- **WHEN** the person dismisses a template suggestion
- **THEN** no task is created

### Requirement: Automation
Authenticated REST, MCP and `ot templates` SHALL offer list, save, use and delete with the same ownership and copy rules. Remote requests require connectivity. Successful writes SHALL converge through ordinary sync including for clients reconnecting from offline use.

#### Scenario: Missing authentication
- **WHEN** an anonymous client requests list, save, use or delete
- **THEN** each request returns 401 without data or mutation

#### Scenario: Inaccessible resource
- **WHEN** a client saves an inaccessible task or uses or deletes another owner's template
- **THEN** the request returns 404 without changes and listing omits foreign templates

#### Scenario: Invalid input
- **WHEN** the save body is malformed or the destination is no longer writable on use
- **THEN** the server returns a client error without creating a partial tree

### Requirement: Find and edit task templates
The app SHALL put Templates first inside More beneath Views in the sidebar and drawer, removing the task template entry from the Projects add menu. Editing SHALL keep the template ID, saved date anchor and untouched properties. Saving SHALL update only the private template through offline operations. Cancel SHALL discard the draft.

#### Scenario: Edit for future copies
- **WHEN** a person chooses Edit, changes the title, estimate and nested steps and saves
- **THEN** Templates and Quick Add use the edited tree and existing tasks and copies stay unchanged

#### Scenario: Cancel an edit
- **WHEN** a person changes a step and cancels
- **THEN** the saved tree remains unchanged

#### Scenario: Concurrent change
- **WHEN** another device has changed or deleted the template since the editor opened
- **THEN** saving the stale draft fails without replacing the newer version

### Requirement: Reusable task setup at every depth
The editor SHALL offer the same reusable task properties including duration and completion effects for a root or any descendant. Editing SHALL keep drafts private until saving. Copies SHALL receive independent task and stat effect identities.
#### Scenario: Nested stat rewards
- **WHEN** a person saves a duration and stat points on a grandchild then creates two copies
- **THEN** each grandchild has its own duration and points setup without changing the source
#### Scenario: Cancel
- **WHEN** a person cancels a draft with new effects
- **THEN** no live tasks or effects are created
