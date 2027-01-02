# What this fork changes

Changes that differ from upstream OpenTodo, one file per change in [`changes/`](changes/): what differs, why, and the upstream issue or pull request. A fix that also went upstream names its upstream pull request until upstream releases it; then its file goes.

One file each, so two pull requests adding a change never conflict. A new change is a new file, `fork/changes/<the-change>.md`:

```md
# The change

**What differs:** What this fork does instead of upstream.

**Why:** What it fixes for the person using it.

**Upstream:** Fork only, or the issue or pull request.
```

`node scripts/fork-changes.mjs --table` prints every change as one table; `make repo-check` checks each file has its name, **What differs** and **Upstream**.
