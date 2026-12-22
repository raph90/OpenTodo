// Which task detail a piece of the detail belongs to (fork: slot-dialog): the side panel, or one
// embedded elsewhere (the slot dialog). The same task can be open in both; the panel's occurrence
// and the attach requests of one never reach the other.
import { createContext, useContext } from 'react'

export type DetailScopeName = 'panel' | 'dialog'
export const DetailScope = createContext<DetailScopeName>('panel')
export const useDetailScope = (): DetailScopeName => useContext(DetailScope)
