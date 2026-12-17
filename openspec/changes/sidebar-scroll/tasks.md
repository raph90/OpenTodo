# Tasks

## 1. Sidebar scrolling

- [x] 1.1 Replace the old desktop pinning tests with a failing tall-desktop regression: Inbox, Today and More share the projects scroller, but the header and footer do not. Retain the short-window and phone checks.
- [x] 1.2 Remove the pinning branch, measurement hook and unused styles. Run the sidebar tests, including space and Schedule tests, then ESLint and `make ui-lint`.
- [ ] 1.3 Update the interface guide and fork ledger, add the changelog fragment and archive the spec. Verify with `make docs`, `make docs-check` and strict OpenSpec validation.

## 2. Integration

- [ ] 2.1 With browser permission, verify the last project is reachable at desktop and phone sizes in light and dark themes without scrolling the page. Record any unavailable checks for the batch pull request.

Browser validation is pending: no Edge session was approved. Archive after that check or explicit approval to archive without it.
