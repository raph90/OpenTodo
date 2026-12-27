// Charts pinned to Today (fork change today-pins, D1): `user_prefs.today_pins`, in order,
// each "kind:id" with kind stat, measure, activity or habit. A goal is pinned by its own
// `pinned_to_today`. Read-time: an unknown kind or a malformed entry is skipped and kept.
import { useUserPrefsRow } from './localData'
import { db } from './db'
import { getDeviceId, mutate, mutationTables } from './ops'
import { USER_PREFS_ID } from './userPrefs'

export const PIN_KINDS = ['stat', 'measure', 'activity', 'habit'] as const
export type PinKind = typeof PIN_KINDS[number]
export interface Pin { kind: PinKind; id: string }

/** The pins in their order; entries this version cannot read are left out. */
export function parsePins(list: readonly string[] | null | undefined): Pin[] {
  const out: Pin[] = []
  for (const ref of list ?? []) {
    const at = ref.indexOf(':')
    const kind = PIN_KINDS.find((k) => k === ref.slice(0, at))
    if (kind && at < ref.length - 1) out.push({ kind, id: ref.slice(at + 1) })
  }
  return out
}

export const pinRef = (kind: PinKind, id: string) => `${kind}:${id}`

/** This account's pins, live. */
export function useTodayPins(): Pin[] {
  return parsePins(useUserPrefsRow()?.today_pins)
}

/** Whether an item is pinned to Today, live. */
export function useTodayPinned(kind: PinKind, id: string): boolean {
  return (useUserPrefsRow()?.today_pins ?? []).includes(pinRef(kind, id))
}

/**
 * Pin an item to the end of Today's pins, or unpin it, as one synced op; other entries are kept
 * as they are. The read and the write share one transaction, so two quick pins never lose one.
 */
export async function setTodayPin(kind: PinKind, id: string, on: boolean): Promise<void> {
  await getDeviceId()
  await db.transaction('rw', mutationTables(), async () => {
    const list = (await db.userPrefs.get(USER_PREFS_ID))?.today_pins ?? []
    const ref = pinRef(kind, id)
    const next = on ? (list.includes(ref) ? list : [...list, ref]) : list.filter((r) => r !== ref)
    if (next.length === list.length && next.every((r, i) => r === list[i])) return
    await mutate('user_prefs', USER_PREFS_ID, { today_pins: next })
  })
}
