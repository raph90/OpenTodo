## ADDED Requirements

### Requirement: Section token
In every quick add (the list's line, a section's add row, the phone's sheet, the command bar's Add mode and each line of a multi-line paste), a whitespace-separated token of `/` followed by a letter and then letters, digits, `-` or `_` SHALL name a section of the task's target project: the line's `#project`, else the project the field adds to. A section SHALL be matched by its name with case, accents and spaces ignored; one exact match SHALL win, else one prefix match. The first `/` token that names a section SHALL set the task's section, be removed from the title and be previewed as a dismissible chip reading the section's name; it SHALL win over the section of the row the line was typed in. Every other `/` token SHALL stay in the title. Without a target project, or when the target has no sections, `/` tokens SHALL stay in the title with no chip. A token that names no section of the target, or several, SHALL stay in the title with a grey chip that says so. A `/` inside a word or followed by a digit SHALL be text. Dismissal and double quotes SHALL apply as to every token. Typing `/` at the start of a word SHALL list the target project's sections, narrowed as typed, with no Create entry; picking one SHALL insert a token that names exactly that section. The section SHALL be written as the task's `section_id` in the task's creating batch, offline included. Parsing SHALL be deterministic and offline, and the web and server parsers SHALL agree through the shared vectors.

#### Scenario: Section while adding
- **WHEN** the project "Work" has the sections "Reviews" and "Admin", and the user enters `Read the spec tomorrow /rev` in "Work"
- **THEN** the task "Read the spec" is due tomorrow in "Work" › "Reviews", and the preview showed a chip reading "Reviews"

#### Scenario: The line's project decides
- **WHEN** "Home" has a section "Garden", the user is in the Inbox and enters `#home Rake leaves /garden`
- **THEN** the task goes to "Home" › "Garden", and `/garden #home Rake leaves` gives the same task

#### Scenario: Typed section beats the row's
- **WHEN** the user types `Call the bank /admin` in the add row of the "Reviews" section of "Work"
- **THEN** the task goes to "Work" › "Admin"

#### Scenario: Not a token
- **WHEN** the user enters `Decide and/or plan 30m/2h /2 #Home/Docs` with a project "Home › Docs" that has no sections
- **THEN** the title is `Decide and/or plan /2`, no section is set, and no section chip is shown

#### Scenario: No target project
- **WHEN** the user enters `Buy milk /groceries` in the Inbox
- **THEN** the title is `Buy milk /groceries` and no chip is shown

#### Scenario: Nothing or several match
- **WHEN** "Work" has the sections "Reviews" and "Reading", and the user enters `Slides /re` or `Slides /zz` in "Work"
- **THEN** no section is set, the token stays in the title, and a grey chip says that 2 sections match “re”, or that no section matches “zz”

#### Scenario: Suggestions
- **WHEN** the user types `Slides /r` in "Work"
- **THEN** a list under the field offers "Reviews" and "Reading", and Enter on "Reviews" turns the line into `Slides /Reviews ` with its chip

#### Scenario: Same in both parsers
- **WHEN** a section line of the shared vectors is parsed by the web and the server parsers with the same sections
- **THEN** both give the same title and section

#### Scenario: The command line reads it
- **WHEN** the user runs `ot add --natural "Read the spec /rev" --project Work`
- **THEN** the task is added to "Reviews" in "Work"; with `--section Reading` it goes to "Reading" instead
