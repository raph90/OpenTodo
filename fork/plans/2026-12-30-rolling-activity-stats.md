# Rolling activity stats: nutrition over the last 14 days

Plan only. Before implementation, turn this into the OpenSpec change `rolling-activity-stats`.

## What the score should tell us

How closely did my eating match my targets over the last two weeks? An effort stat
adds and subtracts points that fade towards a baseline. Logging more items can change
the score, and it can recover without new evidence. Instead, score the amounts eaten
within a fixed window. Once a day leaves that window, it no longer affects the score.

Use the existing activity list, not a food database or a separate meal logger.
Keep the calculation general enough to use for exercise or spending too.

## Logging a meal

Reuse the "Nutrition" activity section. Log the parts of a meal that matter, not
a rating for the whole plate. For example, beef lasagne with a side salad might
mean one serving each of red meat, refined carbs and vegetables, plus an estimate
of the protein in grams. Use the existing multi-select action for usual amounts
and adjust individual amounts as needed.

| Activity | Unit | Example target |
| --- | --- | --- |
| Red meat | servings | At most 3 per week |
| Protein | grams | At least 120 per day |
| Added sugar | servings | At most 1 per day |
| Refined carbs | servings | At most 1 per day |
| Vegetables | servings | At least 3 per day |

These are examples, not dietary advice or product defaults. Agree on serving sizes
and scoring ranges before setup. Reuse an activity only if its unit matches.
Changing the meaning of an old entry would distort its history.

## Calculating the score

Average goals already support activity totals over several weeks. Measured stats
currently average readings over seven days. A running total would average the
balance, not the amount eaten each day. Let a measured stat read an activity
directly without changing existing measures, goals or stats.

1. Choose an activity, a window in days and a daily or weekly rate. Use the last
   14 local dates for nutrition, including today. Never reach further back to fill gaps.
2. Optionally choose a habit such as "Log nutrition". Share it across all five
   stats. Only a full check-in confirms a day. A confirmed day with no entry for
   a category counts as zero. Ignore unconfirmed days even if partly logged.
3. Divide the total on included days by the number of included days. Multiply
   by seven for a weekly rate. For example, four servings over ten confirmed days
   means 2.8 per week. Show "10 of 14 days logged" alongside the score.
4. Map the rate linearly between configurable values for 0 and 100. Reverse the
   range for limits. Bound each category's contribution to 0 through 100.
   For example, with 0 and 3 servings as the endpoints, 1.5 per day scores 50.

With no confirmed days, show no score, not zero or the last score. Recalculate
when someone corrects a log or undoes a check-in. Without a confirmation habit,
propose counting all finished days, including zeroes, and today once logged.

Combine the five stats in "Quality of Nutrition" with equal weights to start.
Show the breakdown so someone can see which categories explain the result.
This measures progress against personal targets, not overall dietary health.

## Set up and verify everything through MCP

Today MCP can log activities and habits, but it only reads stats. The following
steps must work without opening the app:

- Find activity sections by name and ID, including empty sections. Project board
  columns are not activity sections. Create or edit activities in the chosen
  section, including their unit and usual amount.
- Find or create the daily confirmation habit. Link it to each measured stat.
- Create, inspect and edit the activity source, window, rate and scoring range.
  Read back the calculated rate, coverage and score.
- Create and edit composite stats, including members and weights. Verify the
  new breakdown before replacing the old nutrition member of "Health". Keep
  its weight and all other members unchanged. Keep the old effort stat and logs.
- Use existing write permissions and undo support. Read back by ID so rerunning
  setup does not duplicate activities, habits or stats. Never migrate live data
  as part of a deployment.

## Checks before rollout

- Compare the app and MCP on the same logs across a window boundary. Include
  partial days, explicit zeroes, missing days and corrections made offline.
- Verify both scoring directions and that extra servings in one category cannot
  compensate beyond its weight. Check what happens to historical "Health" scores
  when membership changes before switching over.
- Run the setup twice on a test account. Confirm that a read-only connection
  cannot change anything and that restoring the previous membership works.
