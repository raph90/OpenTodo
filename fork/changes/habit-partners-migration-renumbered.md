# Habit partners migration renumbered

**What differs:** Upstream's `0086_habit_partners.sql` ships as `0089_habit_partners.sql`: the fork's `0086_project_parent_decoded.sql` already ran at version 86 on existing servers, so an upstream 86 would never apply

**Why:** Two migrations cannot share a number

**Upstream:** Fork only (v1.31.0 sync)
