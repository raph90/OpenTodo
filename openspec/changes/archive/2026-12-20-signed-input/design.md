# Design

## D1. A ± button, not another keyboard

`inputMode="text"` would open the full keyboard for every number, and `type="number"` brings back the scroll-wheel and separator problems `NumberInput` avoids. A ± button inside the field's end keeps the decimal keypad and works with a mouse too. It flips a leading `-`, `−` or `–`, and turns a leading `+` into `-`. Its `pointerdown` is cancelled so the field keeps focus: the keypad stays open and fields that save on blur do not save half-way. It is out of the tab order, since a keyboard has a minus key.
