# Time column per row

**What differs:** A row has the time cell only when it has a time, slot, part of the day or deadline countdown; rows without one have no gap, and add lines and untimed habit rows drop their spacer. A cell is as wide as its value ("2d" takes only its own width, not the shared `--row-time-w`), so a title sits just after it; the details indent is the same on every row. Reverses upstream rows-one-system D2 (titles may start at two places in a mixed list), in every list including Today and Upcoming

**Why:** An empty fixed-width gap showed in any list where only some rows had a time

**Upstream:** Fork only
