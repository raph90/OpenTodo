# A habit left on a missed day stands on today

**What differs:** While a habit's series stands on a missed day, the grid shows the scheduled days since as missed and today as due (not upcoming), and a check-in, or an amount reaching its goal, records today and moves the series past it (`dayState`, `planLog` with `standOn`). A habit with no record yet shows no missed days. Two shared grids in `habits.vectors.json` differ on purpose (`FORK_GRIDS` in `habits.test.ts`); the server's `PlanLog` and the vectors stay upstream's

**Why:** Today read as upcoming (a dot) and a check-in recorded the missed day

**Upstream:** Upstream #2726 fixed this for target habits only; to propose for plain ones
