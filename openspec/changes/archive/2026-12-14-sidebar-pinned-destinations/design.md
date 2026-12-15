# Design

## D1. Where the line falls

A `(min-height: 40rem)` media query decides, together with the existing drawer query (`min-width: 48rem`). Below 640 px tall, the pinned destinations would leave too little room for projects. This is the case the issue 2193 scenario covers at 1024×600, so it keeps the single scroller.

## D2. Same nodes, one place

`Sidebar` builds the space switch and the destinations once (`top`) and renders them either in a `data-sidebar-pinned` block before the scroller or at the scroller's top. No second scroller is added. `[data-sidebar-pinned]` gets `scrollbar-gutter: stable` and the scroller's focus-ring offset.
