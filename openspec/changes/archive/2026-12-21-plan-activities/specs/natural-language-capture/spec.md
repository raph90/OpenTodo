## ADDED Requirements

### Requirement: Activity token
In the web app's quick add, an `&name` token that names no member of the line's target project SHALL name an activity: the one whose name or first word is the name, else the only one whose name starts with it. The token SHALL leave the title and show as an Activity chip with the activity's name, and the new task SHALL be linked to log the activity when completed. A member of the target project SHALL take precedence; a name that matches neither SHALL stay in the title.

#### Scenario: Run tomorrow
- **WHEN** the owner types "Run by the river &morning +45m tomorrow" with an activity Morning run
- **THEN** the task "Run by the river" is due tomorrow with a 45 minute estimate and is linked to Morning run
