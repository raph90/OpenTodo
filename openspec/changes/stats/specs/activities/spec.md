## MODIFIED Requirements

### Requirement: Effects
An activity SHALL be able to have effects. Each effect SHALL name a target and an amount per unit logged, which MAY be negative. Targets SHALL be:
- **a counted measure:** each log adds its amount × the effect's amount to the measure (see `measures`);
- **an Average goal "From activities":** each log counts its amount × the effect's amount towards the goal's values (see `goal-calculation`);
- **a stat:** the effect's amount is points per usual serving, so each log moves the stat by its amount ÷ the usual serving × the points (see `stats`).

An effect SHALL apply to every log of its activity, including logs made before the effect was added. Removing an effect SHALL stop it applying to every log.

Effects SHALL be personal, like measures and goals. An effect whose target is deleted SHALL do nothing and SHALL be shown as "Deleted" on the activity's page; restoring the target SHALL bring it back.

**Offline and sync.** Adding, editing and removing an effect SHALL be ops. Two devices adding effects offline SHALL keep both.

#### Scenario: One log, two effects
- **WHEN** Takeaway has the effects "+14 Takeaway spend (a counted measure, £)" and "+1,200 towards ≤ 600 treat kcal a day", and the owner logs one Takeaway
- **THEN** Takeaway spend rises by £14 and today's treat kcal rises by 1,200

#### Scenario: An effect added later
- **WHEN** the owner logged 3 Takeaways last week, then adds the effect "+14 Takeaway spend"
- **THEN** Takeaway spend includes £42 for last week

#### Scenario: A deleted target
- **WHEN** the owner deletes the measure Takeaway spend
- **THEN** logging Takeaway still works, and its page shows the effect as Deleted

#### Scenario: An effect on a stat
- **WHEN** Pizza has the effect "−3 Nutrition" and its usual serving is 1, and the owner logs one Pizza
- **THEN** Nutrition takes −3, and Pizza's page lists "−3 Nutrition" among its effects
