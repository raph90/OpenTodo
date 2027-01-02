// @vitest-environment happy-dom
// A goal plan's day box shows whether the day is ticked after a click, like a task row's
// selection box (bulk-actions: checkboxes announce their state).
import { act, useState } from 'react'
import { expect, it } from 'vitest'
import { render } from '../../ui/test-utils'
import { DayTick } from './planSelection'

function Day() {
  const [checked, setChecked] = useState(false)
  return <DayTick label="Tick Monday" checked={checked} reveal={false} onTick={() => setChecked((v) => !v)} data-day-tick="" />
}

it('a click fills an empty day box and empties a filled one', async () => {
  const r = await render(<Day />)
  const box = () => r.container.querySelector<HTMLInputElement>('[data-day-tick]')!
  await act(async () => { box().click() })
  expect(box().checked).toBe(true)
  await act(async () => { box().click() })
  expect(box().checked).toBe(false)
  await r.unmount()
})
