# Proposal

## Why

The calendar draws a habit made of instances only on days its projections reach (today and later) and on days kept or skipped as a whole (their day record). An earlier day where some instances were checked in and the day was not kept showed nothing, so the week view hid real check-ins (Copilot review of #42, C12).

## What Changes

- Day and Week draw a habit's instances on any day in view that has instance records and no day record, in their recorded state and at their recorded times, read-only like every day but today.

ROADMAP: no row. No op change, no new environment variable.
