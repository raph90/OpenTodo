## ADDED Requirements

### Requirement: The stat form explains its fields

Each field of the stat form SHALL have a **?** after its label whose text says what the field does, shown as a tooltip on hover or keyboard focus and under the label after a tap on a touch screen. The fields are Kind, Rests at, Effort lasts, Bands start at, Measure, Last days, Average per, Confirm days with, Read, From goal, Zero, Hundred, Floor and Fade, each where the form shows it. The form's footer SHALL offer **Help**, opening the Stats guide beside the form without closing it.

#### Scenario: A field's explanation

- **WHEN** the person hovers or focuses the **?** after **Rests at** on a new effort stat
- **THEN** a tooltip says the score with no effort is where it rests and that it fades back there

#### Scenario: On a phone

- **WHEN** the person taps the **?** after **Zero** on a measured stat
- **THEN** its explanation shows under the label

#### Scenario: The guide

- **WHEN** the person chooses **Help** in the form
- **THEN** the Stats guide opens beside the form, and what was typed stays
