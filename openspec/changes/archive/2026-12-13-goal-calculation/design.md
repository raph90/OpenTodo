## Context
Goal evaluation already computes the scores and weights.
## Goals / Non-Goals
Keep scoring and chart bounds unchanged. No historical snapshots of task membership.
## Decisions
Use the existing Dialog from the progress card, with no new chrome, shortcuts or nested scrolling. Reuse the chart and collect cumulative scores in the scoring pass only for the open page. Plot when a day or target period has closed, using current links and weights.
## Risks / Trade-offs
Backdated edits change the reconstructed trend. Restrict it to ongoing goals with habits and manual metric subgoals.
