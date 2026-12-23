## ADDED Requirements

### Requirement: Stats radar
With three or more core stats, the Stats tab SHALL show a radar above the list: one spoke per core stat in the list's order, clockwise from the top, its current score drawn out along the spoke from 0 at the centre to 100 at the edge (scores above 100 at the edge, no reading at the centre), with rings at 33, 66 and 100. It SHALL draw at most 12 spokes and say how many more stats are in the list. A composite stat's page SHALL show the same radar of its parts, in the order of its Made of list, when it has three or more. Each spoke and its point SHALL be coloured by that stat's score: green at 100 and over, amber at 66, red at 33 and below, mixed between. The name and score at each spoke SHALL open that stat, and be named for assistive technology with both. Fewer than three stats SHALL draw no radar.

#### Scenario: Three core stats
- **WHEN** Sleep scores 90, Food 50 and Focus 20
- **THEN** the Stats tab shows a radar with three spokes, Focus's red and Sleep's mostly green, and choosing Food opens Food's page

#### Scenario: A composite's parts
- **WHEN** Health is made of Sleep, Food and Moves
- **THEN** Health's page shows a radar of those three, in the Made of order

#### Scenario: Too few
- **WHEN** there are two stats
- **THEN** no radar is shown
