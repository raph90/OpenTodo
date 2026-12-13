## Context
Upstream stores hour height in calendar.grid. Its Today-only hide list would compete with the fork's synced list.
## Goals / Non-Goals
Keep fork drag protection, time slot menu and cross-device hiding. Port only the relevant changes, outside the rest of upstream main.
## Decisions
Use the upstream hourHeight range and key with one zoom handler and the existing minute scale. Keep one events_hidden preference. Use the existing dialog and menu on phones and desktops with no new chrome, shortcuts or scrolling regions.
## Risks / Trade-offs
Restore hidden events individually so showing them on all devices is deliberate. A touch pinch can generate Safari gestures too, so ignore overlapping gestures.
