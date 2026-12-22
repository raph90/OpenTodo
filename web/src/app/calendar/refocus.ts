/** After a menu opened from `el` closes, gives `el` focus back when focus fell to the page (its trigger left with the menu). */
export function refocus(el: HTMLElement | null): void {
  if (!el) return
  requestAnimationFrame(() => {
    const now = document.activeElement
    if (el.isConnected && (!now || now === document.body)) el.focus()
  })
}
