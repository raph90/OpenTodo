# What this fork changes

Changes that differ from upstream OpenTodo. A fix that also went upstream is listed with its upstream pull request until upstream releases it; then its row goes.

| Change | What differs | Why | Upstream |
| --- | --- | --- | --- |
| Fly.io deploy (`fly.toml`, `fork/`, `fork-*.yml`) | The fork deploys itself and syncs upstream releases weekly | Self-hosting the fork | Fork only |
| Slot tasks sort at their slot's start | Today and Upcoming order a slotted task by its slot's start (OpenSpec `slot-list-order`) | Rows showed 13:30 above 08:00 | Issue #2608; pull request not yet opened |
| No strip under the status bar in the iPhone app | `data-native-shell` on `<html>`, the backdrop transparent there (OpenSpec `native-shell-edges` D1) | A visible seam under the clock | Plan in draft #2584 |
| Tab bar lower in the iPhone app | `--tab-bar-bottom` follows the home indicator (`native-shell-edges` D2); measured on one simulator only | It sat about 22 pt higher than system tab bars | Plan in draft #2584 |
| Three tabs, Search in the top bar | The tab bar holds Inbox, Today and Upcoming; Search is an icon in the phone top bars. Upstream's app-shell "Phone navigation" keeps Search in the bar (spec not changed here); `docs/sidebar-counts-and-order.md` updated | Four tabs beside the add button were cramped (72 px each) | To propose (see #2089, #1711) |
