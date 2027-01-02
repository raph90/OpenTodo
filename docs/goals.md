---
title: Goals
summary: "Dated personal goals whose progress is derived from linked habits, projects, labels, sub-goals and optional manual metrics, with on-pace tracking, charts and optional Today and Habits trackers."
audience: user
section: Reference
specs: [goals, goal-calculation, goal-editing, goal-plans, today-pins]
screens: [goals, features/goals]
order: 52
---

# Goals

To create a sub-goal, hover over a goal in **Goals** or move keyboard focus to its row. Choose **+**. On touch screens the button is always visible. The new goal counts towards that parent with weight 1 unless you change it.

Choose **Progress** when creating a goal. To **Reach a target**, choose a [measure](measures.md) or [stat](stats.md), enter a start and target score and set your dates. The best reading counts. **Latest value** follows the most recent reading.

To reach 80 in Strength by June 30, select Strength under **Stats**. A score of 85 in July won’t count. For **Average**, each day with a score counts once. Days before the first score stay out of the average.

For **Linked items**, open **Breakdown** and choose **Link…**. Choose an item's name to open it: a sub-goal, habit, project, label or task, or the measure, stat, habit or activities the goal's number reads. Select a goal, task, project, habit or label. Give it a weight and choose **Link**. A completed task earns its full weight until reopened. A project earns the share of its tasks completed, its sub-projects' tasks included. Choose **Breakdown** to fold the linked items away; the page remembers it.

Select **Choose icon** beside the title when you create or edit a goal. To replace or remove it, select the icon and choose another one or **No icon**. Save the goal to keep your choice.

## Describe a goal

Write why the goal matters, what done looks like or the plan behind it in the goal's description. Choose **Add description** on the goal's page, or press <kbd>Shift</kbd>+<kbd>P</kbd>, and write in the same editor as project notes. Press <kbd>Esc</kbd> to save and close it.

The description sits at the top of the page, above the period and the progress cards. The progress card shows the change on last week and last month, a green arrow up or a red one down; the Goals list and Today show the week's. A long description folds after about eight lines; **Show more** opens it, and the choice is kept on this device. Edits made on two devices at once merge, offline too, and an encrypted account encrypts the description like the goal's title.

## Set a success target

For a goal measured by linked items, set **Success target (%)** to a whole percentage from 1 to 100. For example, with a target of 80%, four completed items out of five equally weighted items reach the target. The chart shows a horizontal line at 80% and progress stays at 80%. You can still mark the goal done yourself.

Clear the percentage to restore the usual pace line. Manual metrics use their own targets.

## Check the calculation

Choose a period and open **Calculation** beside **Progress**. Each item's contribution in percentage points is its score multiplied by its weight and divided by the combined weight. The final percentage uses unrounded contributions. An item without a score yet still counts towards the combined weight.

An ongoing goal based on habits and ongoing **Average** or **Total** subgoals charts the cumulative percentage for the selected period. Habit days count once they close. Weekly and monthly habit targets count after the period ends. The chart uses current links, weights and records, so editing them can change earlier points.

For a goal measured by linked items, **Last weeks** scores its habits and sub-goals over the last 7 days per week up to today. With 4, a goal linking three eating habits at an 80% target reads 84% when they were kept on 84% of their due days in the last 28 days, whatever happened before.

## Track an average

Choose **Average**, then:

- **Values**: **Measure or stat**, **Activities** or a **Habit** that [logs a number](habit-targets.md#log-a-number) or has a daily target.
- **Per** day or week, and **Within each**: the **Total** or the **Average** of that day's or week's values.
- **If nothing is logged**: a number an empty day or week counts as, or empty to leave it out.
- **Last weeks**: the window, or empty for since the start.
- **Target**, **At or above** or **At or below**, and **Start**. The score is the distance from start to target. For At or below, set a start above the target.

Today counts once it has a value. This week counts once it helps: when it moves the value toward the target, or, for a total that must stay below, when the week ends. A habit's days off are left out.

- *Read 100 pages a week over 8 weeks*: from the habit, per week, Total, 0 if nothing is logged, 8 weeks, target 100. Weeks of 120, 90, nothing, 110, 100, 80, 130 and 70 pages give 87.5 / 100 pages: Behind, 87.5%.
- *Sleep 7.5 hours a night over 4 weeks*: by hand, per day, Average, 6.5 if nothing is logged, 4 weeks, target 7.5, start 6.5.

Goals saved as **Average of entries**, **Running average** or **Daily rating** read as Average: per day or per week, averaged, empty days left out. A daily rating keeps its 0 to 10 scale; habit points no longer count. A Running average now scores its distance to the target rather than the share of weeks kept. Saving the goal's form stores the new settings.

## Plan a goal

A goal with an end date has a **Plan** below its breakdown. Each week has a row, with this week open. The plan includes items from all nested sub-goals, even when they don't contribute to goal progress. Each item counts once per plan and once overall on the **Plan** tab. Checking it off updates the original. To remove an inherited item, open the plan where you added it.

Put the things that get you there on days:

- On a wide screen, choose **Plan** in the goal's header. In **Add to plan**, choose what to plan from, as on the Calendar: Habits, Activities, **Undated** (the linked projects' and labels' tasks with no date at all), a list, project, label or saved view. A project lists its sub-projects beneath it, each with its tasks; use the arrow beside one to fold it. Drag a row onto a day, or press Enter on it and pick the day.
- On a phone, tap **+** beside a day and pick what to plan.
- To plan the same thing on several days, tick them: tick a week's or a month's heading for its days from today on, or Shift-tick for a run of days. Choose **Plan…** in the bar that appears, or drop a row onto a ticked day. A task goes on the first day with a copy on each of the others.

When the goal is linked to a project, the plan shows that project's deadline, and its sub-projects', on their days; choose one to open the project.

The plan also shows what the goal's links ask for, from the goal's start to its end date:

- A linked habit shows on each of its days. A habit done a number of times a week or a month shows that many circles under the week's or the month's heading; each check-in fills one, marked with its day, and one already on a day of the week, planned on any goal or on the Calendar, sits on its circle. Drag an empty circle onto a day, or choose it and pick a day, to plan that day's check-in.
- A task of a linked project (its sub-projects included) or label shows on its do date, and on its start date with a start icon instead of a tick.
- A task in a time sector, with no dates, shows under its week or month in **From this time sector** (a quarter's under its first month, marked with the quarter). Drag it onto a day, or use its menu, to give it that do date; while it drags, the folded weeks of its week, month or quarter open.

These count in the score like planned items; start dates do not. A circle still empty when its week or month ends is missed. An item on the plan both ways shows once. To take a linked item off, unlink it or move the task out of the project or label.

A planned habit is that day's check-in, a planned activity is a task that logs the activity when you complete it, and a planned task gets that day as its due date. They show on Today, the Calendar and Habits like any other, with a flag and the goal's name under them. Plan the same item for another goal and it is on both plans, with both names. Drag an item to another day, or use its menu, to move it; **Remove from plan** takes it off this goal's plan (it stays on the others) and a task keeps its date.

An item is kept when it is done on or before its day (a habit's check-in counts for its day even when you tick it later), and missed once its day has passed. A skipped check-in is missed, except during an away period. The plan's score is kept out of everything planned, so a week planned ahead starts at 0%, for each week and for the whole plan, and the goals list shows it beside each goal. The score is about sticking to the plan: it does not change the goal's progress.

## Every plan at once

The **Plan** tab of the Goals space shows what every goal's plan asks of a day, a week or a month. Choose **Day**, **Week** or **Month**, step with **‹** and **›**, and choose **Today** to come back.

- **By goal** lists each goal with how many of its items were kept and how many are still to go, its items under their days; **By day** lists each day, every item naming its goals. A month reads week by week. Goals, days and weeks fold, and past days start folded.
- Tick an item to do it. A missed item's menu has **Move to today**.
- On a wide screen, **Add to plan** opens the same panel as on a goal's page. Choose the goal under **For**, then drag a row onto a day.

The line at the top counts an item on several goals' plans once.

## Turn Goals and stats on or off

**Settings → Features → Goals and stats** turns the space on or off for your account on every device. It is off by default and independent of Habits. Turning it off hides the space and trackers without deleting any goal.

## Goals and stats space and trackers

- **Goals tab**: choose **Goals** in the sidebar to see active goals, their progress, dates and pace, or open any goal's dashboard. The **Measures** tab lists the numbers goals read ([Measures](measures.md)); an Average goal can also take its daily value from [activities](activities.md). The **Stats** tab scores areas of your life that your actions move ([Stats](stats.md)). Goals without a target date show **Ongoing**. Use the arrow beside a goal to fold or expand its sub-goals. Each device remembers which goals you folded. Drag a goal by its handle, click the handle for **Move up** and **Move down**, or press **Alt+Up** and **Alt+Down**, to put goals in your own order among their siblings, or check **Sort by date** in the page's **…** menu to list the soonest target date first.
- **Today trackers**: choose **Pin to Today** in a goal's menu (or enable **Pin tracker to Today** in its form) to show a compact progress tracker in Today's **Pinned** strip. Stats, measures, activities and habits have **Pin to Today** in their page menus too.
- **Habits overview trackers**: when both Habits and Goals are on and at least one open goal links to a habit, the Habits screen shows compact trackers for those habit-linked goals.

## Track time

Select a manual metric and turn on **Hours and minutes**. Enter hours and minutes separately for the start, target and each reading. For example, enter 7 hours and 30 minutes for sleep, or just 45 minutes for reading. Totals can exceed 24 hours.

Time goals store whole minutes. You can also switch an existing goal measured in `min` to this display if the readings, start and target are nonnegative whole minutes. Other units with recorded readings keep their numeric format.

## Correct a metric entry

In **Metric history**, choose a date, enter the value and an optional note, then select **Log entry**. The date defaults to today. To correct a manual entry, select **Edit** beside it and save your changes, or press Escape to cancel. Edit shared readings at their source so you know which measure or activity you are changing.

## How progress is calculated

- **Habits**: share of due days kept, or of periods for a habit with a target. A check-in counts at once; a skipped day counts as missed, except during your away period; today waits until you check in or skip. A target's current period counts once the target is met.
- **Projects and labels**: completed tasks divided by completed plus open tasks.
- **Metrics**: total (entries add up), latest value (towards target, up or down), or average ([Track an average](#track-an-average)).
- **Sub-goals**: choose **Goal** under **Breakdown** to link the same goal to several parents. It appears under each in the Goals list. Each parent has its own **Weight** (default 1) and **Counts towards parent** setting. A weight of 2 gives twice the influence of 1. Removing a link keeps the goal and its history.

For example, link "Run twice a week" to both "Fitness" and "Train for a 10K". Log each run once. Each parent uses its own scoring period. Moving the race deadline leaves the shared goal's dates alone. For an existing goal with just its original parent, narrowing the parent's dates still shortens the child's dates to fit.

**Week** (Monday start), **Month**, **Quarter** and **Year** show calendar periods. For a dated weight or total, the pace line follows the full goal. December ends at the weight needed by 31 December, even if the deadline is in February.

An **Average** goal's chart draws its value at the end of each day or week counted, each day's or week's own number as a point, and its target as a dashed line.

## Milestones in ongoing goals

For a target like a 90 kg deadlift, choose **Reach a target**, set your start and target, and enable **Counts towards parent**. The best reading towards that target counts, even if a later reading is lower. Choose **Latest value** to track what you maintain instead. For either, a contributing sub-goal can still record progress after its deadline.

An ongoing parent uses a dated child's whole progress even in a weekly or monthly view. A child with an 80% success target contributes half its weight at 40% and its full weight at 80% or higher. Its own page still shows the actual percentage.
