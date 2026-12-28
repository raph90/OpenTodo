## MODIFIED Requirements

### Requirement: Stats radar
With three or more core stats, the Stats tab SHALL show a radar above the list: one spoke per core stat in the list's order, clockwise from the top, its current score drawn out along the spoke from 0 at the centre to 100 at the edge (scores above 100 at the edge, no reading at the centre), with rings at 33, 66 and 100. It SHALL draw at most 12 spokes and say how many more stats are in the list. A composite stat's page SHALL show the same radar of its parts, in the order of its Made of list, when it has three or more. Each spoke and its point SHALL be coloured by that stat's score: green at 100 and over, amber at 66, red at 33 and below, mixed between. Each spoke's tip SHALL name its stat and show its score, outside the plot, the label growing away from it (to the side for a spoke on either side, centred at the top and bottom), each label opening that stat; a long name SHALL wrap to two lines within the room to the card's edge, then be cut; a stat with no reading SHALL show a dash, read as "No reading"; there SHALL be no legend. No two labels' tap areas, nor their text, SHALL overlap: the radar SHALL draw as many spokes, up to 12, as fit its width at the person's text size, and count the rest as in the list. With more than 8 spokes the plot SHALL draw smaller, so the labels keep their room, and the labels SHALL be one line of text rather than buttons, since neighbouring tips sit closer than a tap target, or two lines, is tall: the list under the radar opens each stat. Each way in SHALL be named for assistive technology with both name and score. On the Stats tab, a mouse over the radar SHALL pick the spoke nearest its direction from the centre, none close to the centre: that spoke and its point SHALL draw thicker, and a card over the point, inside the radar's box, SHALL give the stat's name (a long one wrapping), score, band and change over the tab's period, coloured as in the list. A touch SHALL not show the card. A composite's radar SHALL take the same parts as its Made of list, a part without a reading at the centre. Fewer than three stats SHALL draw no radar.

#### Scenario: Three core stats
- **WHEN** Sleep scores 90, Food 50 and Focus 20
- **THEN** the Stats tab shows a radar with three spokes, Focus's red and Sleep's mostly green, each named with its score at its tip, and choosing Food's label opens Food's page

#### Scenario: A composite's parts
- **WHEN** Health is made of Sleep, Food and Moves
- **THEN** Health's page shows a radar of those three, in the Made of order

#### Scenario: Too few
- **WHEN** there are two stats
- **THEN** no radar is shown

#### Scenario: Hover the radar
- **WHEN** the owner points a mouse between the centre and Energy's tip on the Stats tab
- **THEN** Energy's spoke draws thicker and a card over its point reads Energy 71, Good, +21 over 4 weeks

### Requirement: Members sit a level in on the Stats tab
On the Stats tab, an unfolded composite's members SHALL sit in from the list's start, by the same amount at each of the first three levels, under their composite; their band, change, score, chart and chevrons SHALL keep the same column at the end as every other row's.

Every row SHALL keep to one line at every width: the tick, icon, name and band on the left, the score, sparkline and breakdown chevron on the right, never wrapped under the name. On a phone the name MAY take two lines and the band and change MAY wrap under it, never into the score; the sparkline SHALL be narrower, and the arrow after the name and the breakdown's chevron SHALL be hidden, the whole name still opening the stat and the sparkline still opening the breakdown. On a 320 px phone a member three levels deep SHALL keep room for its name. A row SHALL start with its tick. A composite's fold SHALL stand where a stat's icon does, after the tick, so no row keeps an empty column and every name in a list starts in one place; on touch the fold SHALL keep a whole 44 px target.

#### Scenario: Unfolded composite
- **WHEN** the owner unfolds Health on the Stats tab
- **THEN** each member's name sits further in from the start than Health's, and its score and chart line up with Health's

#### Scenario: Three levels on a phone
- **WHEN** the owner opens the Stats tab on a 390 px phone with Health made of Body Fat and Strength, and Strength made of Squat, all unfolded
- **THEN** each row reads on one line with its score and sparkline at its end, and Squat's tick sits right of Strength's

#### Scenario: No empty column
- **WHEN** the list holds the composite Wellbeing and the stat Energy
- **THEN** Wellbeing's row reads its tick, its fold and its name, Energy's its tick, icon and name, and both names start in one place
