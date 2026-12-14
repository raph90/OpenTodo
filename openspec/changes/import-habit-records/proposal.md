# Proposal

## Why

An own export lists `habit_tallies` (the glasses of an amount habit) and `habit_instances` (the check-ins of a habit with set times), but importing it dropped both: a restored account lost every amount and every instance check-in (Copilot review of #42, C3).

## What Changes

- Importing an own export recreates its habit tallies and habit instances with their ids, after the tasks, when their habit is in the file or the account; one whose habit is in neither is reported as an error row and not written. Undo removes them with the rest of the import.

ROADMAP: no row. No op change, no new environment variable.
