# Design

## Context

`ActivitiesTab` logs immediately from `useActivityActions`. `LogDialog` already edits amount, day and note. `DashboardView` limits dashboards to six panels; `DashboardItems` supplies navigable cards. `StatBreakdown` hides days without point changes. These choices explain why a single day of logging currently takes several screens and can leave no visible breakdown.

## Goals / Non-Goals

Use existing writers, date rules and Undo from each entry point. Do not build a second tracker, change how rates are calculated or infer meals from timestamps. No new runtime dependencies, network services or background jobs.

## Decisions

1. **History.** Begin with `habit-start-date`. Do not manufacture an earliest check-in. Keep log dates and confirmation dates independent.
2. **Activity entry.** In `activity-log-dialog`, reuse `LogDialog` in add mode for every activity "+", including search. Preserve title navigation, long press, search Enter, bulk logging and the phone's explicit quick action. Update the conflicting "Logging an activity", "Search and log activities" and table scenarios in `activities` and reconcile `activity-open-plus`; do not change command or timer semantics.
3. **Avoidance.** In `avoidance-outcomes`, reconcile "Failed days" and "Avoidance day states and streak calculation". Current `avoidStats` excludes slips and skips from clean days but can treat a legacy failure as clean. Normalize both engines before counting: failure or slip takes precedence over the compatibility skip flag. On Avoid, offer Slipped, Skip and Clear, accept legacy failed input as a slip, never advance the anchor and never emit a completion serving. Clear restores clean. Keep Build's Failed action. Write the complete outcome together; do not rewrite old records. Test goal, stat and phone consumers, not just the history glyph.
4. **Readings.** In `activity-stat-readings`, derive dated amounts from the same included dates as `rollingLevels`. `statPeriod` compares a first reading with itself; do not invent a delta to make it visible. Render amount rows separately from point attribution in `StatBreakdown`, including unfolded members. Period controls choose history, not a new averaging window. Show the window ending at the selected period's last date through today, identifying any inputs outside the chart period. Respect the pending `rolling-activity-stats` delta rather than replacing it.
5. **Links.** In `linked-activity-logs`, represent private activity pairs with deterministic effect IDs, additive mode and positive quantity settings. Fixed means once per positive source entry, not per gram. Proportional means source amount divided by configured source quantity times target quantity. Reject non-finite inputs. Use a single hop from original entries, including existing task/habit servings. Block cycles at edit time and ignore cyclic edges deterministically after concurrent edits. Generated contributions do not initiate reverse habit check-ins.

   Prefer deriving linked history and totals from source entries and saved matches over copying editable target rows. This keeps offline corrections reversible. Key each contribution by link and stable source identity. Preserve that identity across moves: `editActivityLog` currently replaces a dated row. Resolve concurrent replacements to one live version by the shared operation clock and stable ID tie-break. Use the same projection before totals, maps, history, effects and stats in Go and TypeScript. Exact target corrections cannot erase linked amounts: show their origin and allow editing the source.

   Preview all past contributions with dates, units and before/after totals. Require a decision on overlaps before saving. Store matches by link, source and independent target identity. A match suppresses the duplicate, never edits the target. Show mismatched quantities explicitly. When dates diverge or a matched entry disappears, flag it for review instead of silently adding another amount. Review stale previews again; hold ambiguous matches discovered after offline sync for resolution. Removing a link drops only derived amounts. Older aggregate tallies cannot reveal distinct events: label them as aggregates and require a decision before counting one as an occasion.
6. **Composable cards.** In `view-action-cards`, share one card editor and renderer across `DashboardView` and `SavedViewView`. Extend the existing creation and editing flows, not a separate logging panel, route or view kind. Offer item-specific choices: Open details by default, Log activity or Check in. Keep a separate details action. Reuse `DashboardItems` for existing readings, `LogDialog` for activity actions and normal habit controls for check-ins. Show the affected day, default to logical today and allow eligible earlier dates. Backdating a log never silently changes a check-in's date.

   Store ordered references with stable card ID, target kind, target ID and action in an additive view field. Use references to existing panels for action overrides, not duplicate panels. Missing configuration keeps today's navigation. Resolve labels live. Last edit wins for the card field independently of query and panel edits. Additional action cards do not consume `MAX_PANELS`; the six-panel limit stays intact. Check visibility and write access at activation. Hide inaccessible names and values, allow removal, and keep panel shortcuts from intercepting button keys.

   A saved list can have cards without a filter. `checkQuery`, the saved view editor and the views API currently require a query. Update the `custom-views` delta and validation together: allow an absent query only with configured cards, never interpret it as all tasks, and reject a malformed nonempty query. Require a filter or another card before saving removal of the last card from a card-only list. Keep filter results and counts separate from cards. Cover sidebar evaluation, REST, MCP and export round trips.

## Design review

The maintainer chose individual cards in existing dashboards and saved views, the dialog rather than instant logging, and a preview with manual matching. The maintainer delegated layout choices. The stories under `web/src/proposals/` compare:

- `Proposals/activity-stat-readings`: dated rows versus expandable daily details.
- `Proposals/linked-activity-logs`: inline matching versus a review sheet.
- `Proposals/view-action-cards`: wrapping cards versus compact rows in both editors, with and without other content.

Use dated rows, a review sheet and wrapping cards (see `docs/design-decisions.md`). Visual checks at both widths and in both themes remain outstanding.

## Risks / Trade-offs

- Double counts across separate food logs: do not infer that two foods were one occasion. Show contributions and allow explicit matching.
- Offline conflicts: test replay and stale previews with shared fixtures and independent manual entries. Index by source and date, not a history scan per rendered button.
- Older clients cannot show new projections: release readers before enabling link creation. Preserve existing task/habit links, which do not backfill.

## Migration Plan

Ship the seven changes together in the existing pull request. The card actions reuse the activity dialog. On the phone calendar, render only the selected period and keep the desktop scroll buffer off. Use the calendar's existing phone breakpoint and keep zoom and explicit navigation independent of horizontal scrolling. Keep new fields optional, never rename op fields and preserve unknown data on downgrade. No account setup during deployment.
