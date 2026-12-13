## Context
Goal links already store a numeric weight per goal and target. Habit records are synced independently.
## Goals / Non-Goals
Keep raw entries editable. Never write a second log for a habit. Leave duration and ordinary average metrics unchanged.
## Decisions
Use the daily_rating metric with metric_start as the daily baseline, default 5. The scoring range is always 0 to 10. A habit_points link stores its signed point value. Use current rules to derive one reading per logged day. A manual rating replaces the baseline, averaging multiple manual ratings for the day. Count full completions once per day. Show the math in native disclosures within the existing page. No new chrome, shortcuts or nested scrolling.
## Risks / Trade-offs
Changing rules or clearing a record recalculates past days. Make this explicit in the guide. Unlogged days never contribute, even with a nonzero baseline.
