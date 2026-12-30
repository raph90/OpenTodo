// The field a pull focuses inside its gesture (pull-down-search), so a phone raises its
// keyboard for Search: a field focused later, once Search has loaded, would not (iOS).
// What is typed into it before Search's own field takes the focus is handed to Search.
import { resettable } from '../lib/moduleState'

let held: HTMLInputElement | null = null
let text = ''
resettable('pullHold', () => { held?.remove(); held = null; text = '' })

/** Focuses an out-of-sight field now, inside the gesture; it goes once it loses the focus. */
export function holdKeyboard(): void {
  held?.remove()
  const field = document.createElement('input')
  field.setAttribute('aria-hidden', 'true')
  field.tabIndex = -1
  // 16 px text, or the phone zooms in on focus; out of sight and of the layout.
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none'
  field.addEventListener('blur', () => {
    text = field.value
    field.remove()
    if (held === field) held = null
  }, { once: true })
  document.body.append(field)
  held = field
  text = ''
  field.focus({ preventScroll: true })
}

/** What was typed into the held field before Search opened, once. */
export function takeHeldText(): string {
  const v = held?.value ?? text
  text = ''
  if (held) held.value = ''
  return v
}
