# Proposal

## Why

A habit left on a missed day (an amount habit like "Drink water" whose day was not met stays on that day) is listed on Today as due today, but the calendar draws it on its stored, past date: today's grid has no block, and its projections start tomorrow. Setting a time on "Drink water" (12:00) put it on Today but not on the calendar.

## What Changes

- The calendar (Day, Week, Month, Plan, the density marks and the sidebar schedule) draws an open, not graduated habit whose current occurrence is before today **on today**, at its time, as Today lists it. Only the drawn copy changes; dragging it moves today's time, as for a habit due today.

Out of scope: why an amount habit stays on a missed day (its day follows its tallies, by design).

ROADMAP: no row. No op change, no new environment variable.
