# Proposal

## Why

On 2026-12-14 the owner said that on a desktop, the Tasks/Notes/Habits/Goals switch and the destinations should not scroll with the sidebar. Scrolling should start at Favourites.

## What Changes

- On a desktop window at least 768 px wide and 640 px tall, the space switch and the primary destinations sit pinned under the workspace control. This includes the More row when More is a menu. Only Favourites and the groups below scroll.
- The sidebar keeps one scroller. The pinned block keeps the scroller's scrollbar room, so its rows line up with the rows below.
- Some things stay as they are:
  - A shorter window and the phone drawer keep everything between the header and the footer in one scroller (sidebar-small-screens, issue 2193).
  - The More group on a touch screen stays in the scroller, so opening it cannot squeeze the scroller away (sidebar-drawer-scroll).
  - The find field stays in the scroller.

ROADMAP: no row. No op, no new environment variable.
