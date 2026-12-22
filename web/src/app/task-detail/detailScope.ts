// Which task detail a piece of the detail belongs to (fork: slot-dialog): the side panel (also
// when it is shown as a dialog), or one embedded in the slot dialog. The same task can be open in
// both; the panel's occurrence and the attach requests of one never reach the other, and the
// embedded one hands an occurrence edit to the panel through `leave` (saving the slot first).
import { createContext, useContext } from 'react'

export type DetailScopeName = 'panel' | 'slot'
/** `open`: how the embedded detail opens another task (the slot selects one of its own, or saves and closes first). */
type Scope = { name: DetailScopeName; leave: (go: () => void) => void; open?: (id: string) => void }
const PANEL: Scope = { name: 'panel', leave: (go) => go() }
export const DetailScope = createContext<Scope>(PANEL)
export const useDetailScope = (): DetailScopeName => useContext(DetailScope).name
export const useDetailLeave = (): Scope['leave'] => useContext(DetailScope).leave
export const useDetailOpen = (): Scope['open'] => useContext(DetailScope).open
export const panelScope = PANEL
