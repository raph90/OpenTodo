# Working on this fork

`raph90/OpenTodo` is upstream OpenTodo's latest release plus a few changes of its own, deployed to Fly.io on every merge to `main` (`fork/README.md`). Everything in `AGENTS.md` still applies; these rules come on top.

## Two kinds of branch

| Branch | Based on | Goes to | Deploys |
| --- | --- | --- | --- |
| An upstream contribution (`fix/…`, `feat/…`) | `upstream/main` | A pull request to `OpenTodoApp/OpenTodo` | No |
| A fork change (`fork/…`) | `origin/main` | A pull request to this fork's `main` | On merge |

- Never base an upstream pull request on this fork's `main`: it carries the fork's own commits.
- The fork changes whatever its owner wants, whenever they want; nothing waits for upstream. A change worth offering upstream too can land in the fork first, and the upstream pull request then uses the same commit (cherry-picked onto `upstream/main`).
- A fork-only change (one upstream's specs disagree with) gets a row in `fork/CHANGES.md`: what differs, why, and the upstream issue or proposal. Update the docs it contradicts in the same change, and propose it upstream when it has proved itself.
- Change upstream's own files only as much as the change needs: every line the fork changes can conflict with the upstream sync. This is advice for keeping syncs clean, not a limit on what the fork may change.

## Follow the patterns that are there

Before adding a mechanism, find how the codebase already does it and use that.

- **Module-level state** (a cache, a flag, a registered callback) registers a reset with `resettable()` (`web/src/lib/moduleState.ts`); a guard test caps the files without one.
- **A screen asking the Shell for something** (open the quick-add sheet, open Search) uses a small request module with an opener the Shell registers (`requestQuickAddSheet`, `requestSearch`), not prop drilling through unrelated components.
- **Two implementations of one thing** (the Shell's `PhoneBar` and `PhonePageHeader` are both phone top bars): change both, test both, and say in the pull request that they are duplicates.
- **Logic** goes in pure functions in `web/src/lib` with unit tests; components stay thin.
- **New tests** assert behaviour (what is listed, in what order, what opens) over exact class strings where they can.
- **Comments** say why, briefly; cite the design decision (`slot-list-order D1`) instead of retelling it.

## Before a commit

1. Tests first: watch the new test fail, then make it pass.
2. Read the whole staged diff (`git diff --staged --stat`, then the diff). Every file in it is meant to be there, and nothing meant is missing.
3. Never commit a local workaround. On macOS: the `PullToSync` case clash (upstream #2585) needs the import pointed at `./PullToSync.tsx` to run the web app or its tests; edit only that line back afterwards, never `git checkout` the whole file.
4. Run tests as CI does: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`. Without them about 40 date tests fail on a Mac whatever the change.
5. Run the checks for what changed: `npx vitest run <files>`, `npx eslint <files>`, `make ui-lint` for screens, `make docs-check` for docs, `node --test scripts/repo-checks.test.mjs` for workflows. CI runs the rest.

## Merging

- Merge only when the pull request's `test` check passes; a merge deploys within about 20 minutes.
- A deploy that fails on Fly's builder (`error reading from server: EOF`) is rerun with `gh run rerun <id> --failed`; any other failure is investigated first.
- After a merge, check the live version: `curl -s https://raph-opentodo.fly.dev/api/v1/auth/status`.
