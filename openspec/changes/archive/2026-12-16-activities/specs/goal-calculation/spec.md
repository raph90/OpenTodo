## ADDED Requirements

### Requirement: Average goals from activities
An Average goal SHALL be able to take its values from activities ("From activities"): each day's value is the sum, over the activities with an effect on the goal, of the day's total × the effect's amount.

- Group, combine, window, target and direction SHALL work as for any Average. A day with no logs SHALL count as 0.
- The goal's page SHALL show today's value against the target ("Today 420 / 600 kcal") above the Average's usual value.
- The goal's unit SHALL be the one the owner gives it.
- Choosing "From activities" in the goal form SHALL let the owner add effects from activities in place.
- The assistant, REST and `ot` SHALL report the same progress as the app.

**Offline and sync.** Values SHALL be worked out from logs and effects on each device, so they follow both as they sync.

#### Scenario: Treat calories a day
- **WHEN** "≤ 600 treat kcal a day" takes its values from activities, Chocolate has +5.3 per g and Takeaway +1,200, and the owner logs 45 g of Chocolate today
- **THEN** today's value is 239 kcal (rounded) and the goal is on target for today

#### Scenario: A week over
- **WHEN** "≤ £40 takeaways a week" groups by week with Sum, Takeaway has +£14, and the owner logs 4 Takeaways this week
- **THEN** this week's value is £56 and the goal shows it over target
