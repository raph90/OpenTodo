// A task's dialogs asked for by id (task-panel-timeline D4): with the same task shown twice
// (the slot dialog over the panel, fork: slot-dialog), only the view on top opens one.
import { describe, expect, it } from 'vitest'
import { onTaskDialog, showTaskDialog } from './taskDialogs'

describe('a task dialog request', () => {
  it('opens over the view of that task mounted last, once', () => {
    const asked: string[] = []
    const under = onTaskDialog((id, dialog) => { if (id !== 't1') return false; asked.push(`panel:${dialog}`); return true })
    const other = onTaskDialog((id) => { if (id !== 't2') return false; asked.push('other'); return true })
    const top = onTaskDialog((id, dialog) => { if (id !== 't1') return false; asked.push(`dialog:${dialog}`); return true })
    showTaskDialog('t1', 'history')
    expect(asked).toEqual(['dialog:history'])
    top()
    showTaskDialog('t1', 'history')
    expect(asked).toEqual(['dialog:history', 'panel:history'])
    under()
    other()
  })
})
