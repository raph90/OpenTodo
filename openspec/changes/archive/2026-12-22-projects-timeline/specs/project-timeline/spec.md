## ADDED Requirements

### Requirement: All projects on a timeline
The Projects page's menu SHALL offer Show as timeline while the page shows a table, and Show as table while it shows a timeline; the choice SHALL be kept on the device. As a timeline, the page SHALL draw each project the table would list, in the table's order and folding, as a row with a bar from its start to its deadline, a sub-project indented under its parent, and a project without dates SHALL be a row without a bar. Bars SHALL move and resize as sub-project bars do on a project's timeline, through the project-dates rule, for a person whose role on that project allows changing its fields. A project whose stored dates sit outside its parent's SHALL carry the clash mark in its row's name. Opening a row SHALL go to that project.

#### Scenario: Show as timeline
- **WHEN** Launch runs from 1 November to 31 December, its sub-project Ads from 5 November to 10 January, and the owner chooses Show as timeline on the Projects page
- **THEN** Launch and Ads are rows with bars, Ads indented under Launch and named as outside the parent project's dates, and the page opens as a timeline next time
