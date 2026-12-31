## ADDED Requirements

### Requirement: Private links between activities
The owner SHALL be able to link two distinct private activities, edit the link and remove it with Undo. Each positive original log, including a task or habit serving, SHALL add a fixed amount once by default, or its amount divided by the chosen source quantity times the target quantity. Quantities SHALL be finite and positive. Duplicate pairs and cycles SHALL be refused. After offline edits, readers SHALL ignore every edge in a cycle. Linked amounts SHALL never log another activity or check in a habit.

#### Scenario: Correct a source
- **WHEN** a 150 g log linked to one occasion and 4 units per 50 g moves to yesterday and changes to 50 g
- **THEN** yesterday shows one occasion and 4 units with the same source identity, and today no longer counts them

#### Scenario: Correct the target
- **WHEN** an owner sets the target total below its linked amount
- **THEN** the linked amount remains in history, totals, effects, scores, REST and MCP until the owner changes the source or link

### Requirement: Review earlier logs before linking
The owner SHALL see proposed amounts by date, units and totals before and after linking. Older aggregate logs and overlaps SHALL require explicit review. Matching a target log SHALL suppress the extra amount without changing the target. A stale preview SHALL NOT save. Newly discovered historical overlaps and missing or displaced matches SHALL wait for review without adding a duplicate.

#### Scenario: An existing entry
- **WHEN** a person matches a cake log to an existing sugar log on the same date
- **THEN** sugar counts once and unlinking or undoing cake preserves the original sugar entry

#### Scenario: A changed preview
- **WHEN** a device receives another log while the preview is open
- **THEN** the owner must review the updated amounts before saving
