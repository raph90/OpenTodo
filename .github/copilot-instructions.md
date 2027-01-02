# Instructions for GitHub Copilot

This repository is `raph90/OpenTodo`, a fork of OpenTodo. Read and follow `AGENTS.md` (the project's rules) and `fork/AGENTS.md` (the fork's rules, which come on top). The most important ones:

- **Run focused checks locally.** Follow “Before a pull request” in `fork/AGENTS.md`. Full local CI is not required to push or open a pull request; GitHub CI gates the merge.
- **Fix the root cause.** Change a test only when the test itself is wrong, and never weaken what it asserts.
- **Strings are English only** in the fork: new strings go through `t()` and into `web/src/locales/messages.json` (`node scripts/i18n/extract.mjs --write`), never into the other catalogs.
- **Keep changes small** in upstream's files; every changed line can conflict with the upstream sync.
- A change that differs from upstream gets a row in `fork/CHANGES.md`, added in the middle of the table.
- In a review, flag correctness bugs, missing tests and broken fork rules; skip style nits the linters already check.

## When maintaining pull requests

Priority sets the order of work, not its dependencies. Pausing new backlog work for an upstream sync does not pause maintenance of open PRs. A blocker affects only the PR in question and work that depends on it.

On every poll, check each assigned PR's head, mergeability, checks, comments and review threads. Act on outstanding work even when nothing has changed since the last poll:

- Resolve conflicts by merging the current target into the PR branch. Preserve both sides' intent and every row in `fork/CHANGES.md`.
- Diagnose failed checks, fix regressions and address review feedback within the agreed scope. Run focused checks before pushing fixes.
- Before ending the poll, record each open PR's next action in session state. If waiting, name the pending check, review or decision, or explain what will clear the blocker. Continue with independent work rather than waiting on the whole queue.

Respect approval requirements, merge rules and stop times. Report changes and blockers, not repeated status updates.
