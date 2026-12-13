---
title: Goals
summary: "Dated personal goals whose progress is derived from linked habits, projects, labels, sub-goals and optional manual metrics, with on-pace tracking, charts and optional Today and Habits trackers."
audience: user
section: Reference
specs: [goal-calculation]
screens: [goals, features/goals]
order: 52
---

# Goals

A goal is a target ("Run a half marathon by June", "Keep sleep above 7 hours") whose progress updates automatically from the habits, projects and labels you already track in OpenTodo, plus an optional hand-logged metric for quantities no task can measure.

## Describe a goal

Write why the goal matters, what done looks like or the plan behind it in the goal's description. Choose **Add description** on the goal's page, or press <kbd>Shift</kbd>+<kbd>P</kbd>, and write in the same editor as project notes. Press <kbd>Esc</kbd> to save and close it.

The description sits at the top of the page, above the period and the progress cards. A long description folds after about eight lines; **Show more** opens it, and the choice is kept on this device. Edits made on two devices at once merge, offline too, and an encrypted account encrypts the description like the goal's title.

## Set a success target

For a goal measured by linked items, set **Success target (%)** to a whole percentage from 1 to 100. For example, with a target of 80%, four completed items out of five equally weighted items reach the target. The chart shows a horizontal line at 80% and progress stays at 80%. You can still mark the goal done yourself.

Clear the percentage to restore the usual pace line. Manual metrics use their own targets.

## Check the calculation

Choose a period and open **Calculation** beside **Progress**. Each item's contribution in percentage points is its score multiplied by its weight and divided by the combined weight. The final percentage uses unrounded contributions. An item without a score yet still counts towards the combined weight.

For daily ratings, choose **Average of entries**, set the start to 0 and the target to 10. Logging 7 and 9 gives 8 out of 10, or 80%. Days without a rating add nothing to the count. Two ratings on one day both count.

An ongoing goal based on habits and ongoing **Average of entries** or **Total** subgoals charts the cumulative percentage for the selected period. Habit days count once they close. Weekly and monthly habit targets count after the period ends. The chart uses current links, weights and records, so editing them can change earlier points.

## Score a day from habits

Choose **Daily rating (0–10)** and set the **Daily baseline**. The default is 5. Under **Habit points**, choose a habit, enter a signed amount and select **Add**. Choose the same habit again to edit its points. Each goal has its own rules. A daily rating uses only daily scores. If you switch an existing goal to this metric, its ordinary weighted links and child contributions become inactive.

For example, a salad worth +2.5 and a drink worth −3 give a day 4.5 out of 10. The same drink could subtract 1 from another daily rating. To use the result within a wider goal, create a daily rating subgoal and enable **Counts towards parent**.

Each full check-in counts once per habit per day. Skips, tiny versions and partial check-ins add nothing. Manual ratings replace the baseline for that day, using their mean if there are several. The final score stays between 0 and 10. Days without a full linked check-in or manual rating are excluded. A recorded zero counts.

Open a date under **Daily scores** to see how it adds up. Editing rules or clearing check-ins recalculates past days. The original manual ratings remain editable under **Metric history**.

## Turn Goals on or off

**Settings → Features → Goals** turns Goals on or off for your account on every device. It is off by default and independent of Habits. Off hides the Goals space and trackers without deleting any goal.

## Goals space and trackers

- **Goals space**: open from the sidebar space switch to see active goals, their progress, dates and pace, or open any goal's dashboard. Goals without a target date show **Ongoing**. Use the arrow beside a goal to fold or expand its sub-goals. Each device remembers which goals you folded.
- **Today trackers**: enable **Pin tracker to Today** on a goal to show a compact progress tracker on Today.
- **Habits overview trackers**: when both Habits and Goals are on and at least one open goal links to a habit, the Habits screen shows compact trackers for those habit-linked goals.

## Track time

Select a manual metric and turn on **Hours and minutes**. Enter hours and minutes separately for the start, target and each reading. For example, enter 7 hours and 30 minutes for sleep, or just 45 minutes for reading. Totals can exceed 24 hours.

Time goals store whole minutes. You can also switch an existing goal measured in `min` to this display if the readings, start and target are nonnegative whole minutes. Other units with recorded readings keep their numeric format.

## Correct a metric entry

In **Metric history**, choose a date, enter the value and an optional note, then select **Log entry**. The date defaults to today. To correct an earlier reading, select **Edit** beside it, change the date, value or note and select **Save**. To remove it, select **Edit** and then **Delete** and confirm.

## How progress is calculated

- **Habits**: share of completed periods kept between the window's start and end dates, using the habit's own kept rule (no carry-over, current period excluded until it ends).
- **Projects and labels**: completed tasks divided by completed plus open tasks.
- **Metrics**: total (entries add up), latest value (towards target, up or down), average of entries (mean of the logged values), or running average (periods kept above or below a threshold).
- **Sub-goals**: child goals with **Counts towards parent** enabled contribute their progress to the parent. Under **Breakdown** on the parent's page, change the child's **Weight** and select **Save weight**. The default is 1. A weight of 2 gives the child twice the influence of a sibling with weight 1. Narrowing a parent's dates clamps its sub-goals' dates to fit.

**Week** (Monday start), **Month**, **Quarter** and **Year** show calendar periods. For a dated weight or total, the pace line follows the full goal. December ends at the weight needed by 31 December, even if the deadline is in February.

**Running average** connects each reading. The dotted line shows the mean of the displayed readings. The dashed line marks the target. Weekly scores stay separate.

## Milestones in ongoing goals

For a target like a 90 kg deadlift, choose **Reach a target**, set your start and target, and enable **Counts towards parent**. The best reading towards that target counts, even if a later reading is lower. Choose **Latest value** to track what you maintain instead. For either, a contributing sub-goal can still record progress after its deadline.

An ongoing parent uses a dated child's whole progress even in a weekly or monthly view. A child with an 80% success target contributes half its weight at 40% and its full weight at 80% or higher. Its own page still shows the actual percentage.
