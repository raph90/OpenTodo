// @vitest-environment happy-dom
// Signed input: the ± button flips the sign without taking focus, so the
// phone's decimal keypad (which has no minus key) stays open.
import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { click, render } from './test-utils'
import { SignedInput, flipSign } from './SignedInput'

function Harness() {
  const [v, setV] = useState('3')
  return <SignedInput aria-label="Points" value={v} onValueChange={setV} />
}

describe('SignedInput', () => {
  it('flips the sign of the typed text', () => {
    expect(flipSign('3')).toBe('-3')
    expect(flipSign('-3')).toBe('3')
    expect(flipSign('−2.5')).toBe('2.5')
    expect(flipSign('+1')).toBe('-1')
    expect(flipSign('')).toBe('-')
  })

  it('makes the value negative and back, keeping focus in the field', async () => {
    await render(<Harness />)
    const input = document.querySelector<HTMLInputElement>('[data-signed-input] input')!
    const toggle = document.querySelector<HTMLButtonElement>('[data-signed-toggle]')!
    expect(input.inputMode).toBe('decimal')
    input.focus()
    expect(toggle.getAttribute('aria-label')).toBe('Make negative')
    await click(toggle)
    expect(input.value).toBe('-3')
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.tabIndex).toBe(-1)
    await click(toggle)
    expect(input.value).toBe('3')
  })
})
