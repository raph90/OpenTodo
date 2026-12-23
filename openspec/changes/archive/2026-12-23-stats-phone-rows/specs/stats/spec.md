## MODIFIED Requirements

### Requirement: Members sit a level in on the Stats tab
On the Stats tab, an unfolded composite's members SHALL sit in from both edges of the list, by the same amount at each of the first three levels, so a member's score and chart are visibly under its composite's and not aligned with them.

Every row SHALL keep to one line at every width: the tick, icon, name and band on the left, the score, sparkline and breakdown chevron on the right, never wrapped under the name. On a phone the name MAY take two lines and the band and change MAY wrap under it, never into the score; the sparkline SHALL be narrower, and the arrow after the name, the breakdown's chevron and a member's default icon SHALL be hidden, the whole name still opening the stat and the sparkline still opening the breakdown. On a 320 px phone a member three levels deep SHALL keep room for its name. In a list where any stat has members, and in every list of members, a row without members SHALL keep an empty fold column, so the ticks of one list line up and a member starts right of its composite.

#### Scenario: Unfolded composite
- **WHEN** the owner unfolds Health on the Stats tab
- **THEN** each member's score and chart sit further in from the end than Health's

#### Scenario: Three levels on a phone
- **WHEN** the owner opens the Stats tab on a 390 px phone with Health made of Body Fat and Strength, and Strength made of Squat, all unfolded
- **THEN** each row reads on one line with its score and sparkline at its end, and Squat's tick sits right of Strength's
