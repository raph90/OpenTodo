// The native shell bridge (OpenSpec change native-shells, "The bridge is optional and versioned").
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allowMicrophone, biometricRead, biometricStore, has, markNativeShell, needsLightIcons, NO_FOCUS, olderThan, openExternal, publishFocus, publishWidget, scheduleReminders, setSystemBars, shell, shellOutdated, testNotification, type OpenTodoShell } from './shell'

const g = globalThis as unknown as { window?: { opentodoShell?: OpenTodoShell } }

function install(s: Partial<OpenTodoShell> | undefined) {
  g.window = { opentodoShell: s as OpenTodoShell | undefined }
}

afterEach(() => { delete g.window })

describe('shell bridge', () => {
  it('is absent in a browser: every helper is a no-op', async () => {
    install(undefined)
    expect(shell()).toBeNull()
    expect(await allowMicrophone()).toBe(true)
    expect(has('reminders')).toBe(false)
    expect(await scheduleReminders([])).toBeNull()
    expect(await testNotification()).toBeNull()
    expect(publishWidget({ updatedAt: 1, locked: false, count: 0, overdue: 0, tasks: [] })).toBe(false)
    expect(await biometricRead()).toBeNull()
    expect(openExternal('https://example.com')).toBe(false)
    expect(shellOutdated()).toBe(false)
  })

  it('ignores an object of the wrong shape', () => {
    install({ bridge: 'one' as unknown as number, capabilities: [] })
    expect(shell()).toBeNull()
  })

  it('asks a shell that lists the microphone, and does not ask one that does not', async () => {
    const ask = vi.fn(async () => false)
    install({ bridge: 1, platform: 'android', app: '0.22.0', capabilities: ['microphone'], requestMicrophone: ask })
    expect(await allowMicrophone()).toBe(false)
    expect(ask).toHaveBeenCalledOnce()
    install({ bridge: 1, platform: 'android', app: '0.22.0', capabilities: ['reminders'], requestMicrophone: ask })
    expect(await allowMicrophone()).toBe(true)
    expect(ask).toHaveBeenCalledOnce()
  })

  it('never calls a method the shell does not list', async () => {
    const publish = vi.fn()
    const schedule = vi.fn(() => 'granted' as const)
    install({ bridge: 1, platform: 'android', app: '0.10.0', capabilities: ['reminders', 'share'], publishWidget: publish, scheduleReminders: schedule })
    expect(publishWidget({ updatedAt: 1, locked: false, count: 0, overdue: 0, tasks: [] })).toBe(false)
    expect(publish).not.toHaveBeenCalled()
    expect(await scheduleReminders([{ id: 'r', taskId: 't', fireAt: 5 }])).toBe('granted')
    expect(schedule).toHaveBeenCalledWith(JSON.stringify([{ id: 'r', taskId: 't', fireAt: 5 }]))
  })

  it('hands the Focus session only to a shell that lists focus, once per change', () => {
    const publish = vi.fn()
    install({ bridge: 1, platform: 'ios', app: '1.7.0', capabilities: ['reminders'], publishFocus: publish })
    expect(publishFocus(NO_FOCUS)).toBe(false)
    expect(publish).not.toHaveBeenCalled()
    install({ bridge: 1, platform: 'ios', app: '1.7.0', capabilities: ['focus'], publishFocus: publish })
    const paused = { v: 1, state: 'paused', taskId: 't', elapsedMs: 5 } as const
    expect(publishFocus(paused)).toBe(true)
    expect(publishFocus(paused)).toBe(true)
    expect(publish).toHaveBeenCalledOnce()
    publishFocus(paused, true)
    expect(publish).toHaveBeenCalledTimes(2)
    expect(publish).toHaveBeenLastCalledWith(JSON.stringify(paused))
  })

  it('reports the permission the shell answers, and biometric results', async () => {
    install({
      bridge: 1, platform: 'android', app: '0.10.0', capabilities: ['reminders', 'biometric', 'links'],
      scheduleReminders: async () => 'denied' as const, biometricStore: async () => true, biometricRead: async () => 'a2V5', openExternal: vi.fn(),
    })
    expect(await scheduleReminders([])).toBe('denied')
    expect(await biometricStore('a2V5')).toBe(true)
    expect(await biometricRead()).toBe('a2V5')
    expect(openExternal('https://maps.example')).toBe(true)
  })

  it('an older shell works for the capabilities both know, and Settings says it is older', () => {
    install({ bridge: 1, platform: 'android', app: '0.9.2', capabilities: ['reminders', 'share'] })
    expect(has('reminders')).toBe(true)
    expect(has('widgets')).toBe(false)
    expect(shellOutdated()).toBe(true)
  })

  it('compares dotted versions numerically', () => {
    expect(olderThan('0.9.9', '0.10.0')).toBe(true)
    expect(olderThan('0.10.0', '0.10.0')).toBe(false)
    expect(olderThan('v1.0.0-rc.1', '0.10.0')).toBe(false)
  })
})

// theme-engine D8, task 6.1: the system bars follow the theme, only on a shell that lists them.
describe('system bars', () => {
  it('hands the colour over only when the shell lists system-bars', () => {
    const calls: string[] = []
    install({ bridge: 1, platform: 'android', app: '0.20.0', capabilities: ['reminders'], setSystemBars: (j) => void calls.push(j) })
    expect(setSystemBars('#2e3440')).toBe(false)
    expect(calls).toEqual([])
    install({ bridge: 1, platform: 'android', app: '0.20.0', capabilities: ['system-bars'], setSystemBars: (j) => void calls.push(j) })
    expect(setSystemBars('#2e3440')).toBe(true)
    expect(setSystemBars('#fdf6e3')).toBe(true)
    expect(calls).toEqual(['{"color":"#2e3440","dark":true}', '{"color":"#fdf6e3","dark":false}'])
    expect(setSystemBars('red')).toBe(false)
  })

  it('chooses light icons where white reads better than black', () => {
    expect(needsLightIcons('#047857')).toBe(true)
    expect(needsLightIcons('#0d0e10')).toBe(true)
    expect(needsLightIcons('#ffffff')).toBe(false)
    expect(needsLightIcons('#88c0d0')).toBe(false)
  })
})

// OpenSpec change native-shell-edges, D1: the page marks its root when it runs in a shell.
describe('markNativeShell', () => {
  const root = () => {
    const attrs = new Map<string, string>()
    return { attrs, documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } } as unknown as Document & { attrs: Map<string, string> }
  }

  it('sets data-native-shell on <html> when a bridge is present', () => {
    install({ bridge: 1, capabilities: [] })
    const doc = root()
    expect(markNativeShell(doc)).toBe(true)
    expect(doc.attrs.get('data-native-shell')).toBe('')
  })

  it('leaves a browser page unmarked', () => {
    install(undefined)
    const doc = root()
    expect(markNativeShell(doc)).toBe(false)
    expect(doc.attrs.size).toBe(0)
  })
})

describe('the status bar strip (native-shell-edges D1)', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

  it('keeps the canvas strip for the installed web app and clears it in a shell', () => {
    expect(css).toMatch(/\[data-status-bar-backdrop\] \{[^}]*background-color: var\(--color-canvas\)/)
    expect(css).toMatch(/\[data-native-shell\] \[data-status-bar-backdrop\] \{[^}]*background-color: transparent/)
  })
})

describe('the tab bar offset (native-shell-edges D2)', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

  it('is 8 px above the safe area in a browser and follows the home indicator in a shell, never below 8 px', () => {
    expect(css).toMatch(/--tab-bar-bottom: calc\(0\.5rem \+ var\(--safe-bottom\)\);/)
    expect(css).toMatch(/\[data-native-shell\] \{\s*--tab-bar-bottom: max\(0\.5rem, calc\(var\(--safe-bottom\) - 13px\)\);/)
  })
})
