// Tooltip (OpenSpec change ux-overhaul, design-system "Tooltip primitive"): opens
// on hover after 400 ms and on keyboard focus at once, shows a label and an optional
// shortcut, closes on Escape and blur, is announced as the control's description
// and does not open on touch on a control (the accessible name still applies); on
// something that is not a control a tap opens it (tooltip-tap). Focus that a
// press leaves on the control (a tap on a phone, a click) does not open it either:
// a tap focuses the button after the finger lifted, so the page's last input
// decides (touch-no-tooltips, issues 169 and 1362). Icon-only
// buttons use it by default; screens never use the native `title` attribute.
import { cloneElement, type ReactElement, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { focusFromKeyboard } from '../lib/focusSource'
import { useAnchored } from './overlay/anchored'
import { useOverlayRoot } from './overlay/overlayRoot'
import { claimEscape } from './overlay/stack'
import { KeySequence } from './Kbd'

export interface TooltipProps {
  /** What the control does, in a few words. */
  label: ReactNode
  /** The keyboard shortcut that runs it, shown beside the label. */
  shortcut?: string
  /** Where the tip opens relative to the control. */
  side?: 'top' | 'bottom' | 'right'
  /** The control: one element that accepts the pointer and focus handlers and `aria-describedby`. */
  children: ReactElement<Record<string, unknown>>
  /** Hover delay in milliseconds (keyboard focus opens at once). */
  delay?: number
  /** Never opens and leaves no text on the control (cut text that fits: TruncatedText). */
  disabled?: boolean
  /** Controlled: the caller opens and closes the tip (a grid's focused cell); hover, focus and taps then leave it alone. */
  open?: boolean
}

/** True on a touch-first device (a coarse pointer): a phone, where `geo:` also opens the maps app. */
export function coarsePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

/** How long a tip stays after the pointer leaves its control, to reach the tip. */
const LEAVE_MS = 150

const CONTROL = 'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"], [role="option"]'

/** Whether a tap on the element already does something: it is a control, or sits inside one. */
function isControl(el: HTMLElement | null): boolean {
  return !el || !!el.closest(CONTROL)
}

export function Tooltip({ label, shortcut, side = 'bottom', children, delay = 400, disabled = false, open: controlled }: TooltipProps) {
  const id = useId()
  const [hovered, setOpen] = useState(false)
  const open = controlled ?? hovered
  const anchor = useRef<HTMLElement | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const show = useCallback((immediate: boolean) => {
    clearTimeout(timer.current)
    if (disabled) return
    if (immediate) setOpen(true)
    else timer.current = setTimeout(() => setOpen(true), delay)
  }, [delay, disabled])
  const hide = useCallback(() => {
    clearTimeout(timer.current)
    setOpen(false)
  }, [])
  // Leaving the control closes the tip a moment later, so the pointer can move onto it and rest
  // there to read it (WCAG 1.4.13); entering the tip keeps it, leaving the tip closes it.
  // Leaving the control: the tip stays while the pointer rests over it, and closes a moment after
  // the pointer is over neither (WCAG 1.4.13). The tip never takes the pointer, so a control under
  // it (a field, a day of a grid) still gets its click; where the pointer is decides instead.
  const over = useRef(false)
  const leave = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { if (!over.current) setOpen(false) }, LEAVE_MS)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (disabled) hide() }, [disabled, hide])

  useEffect(() => {
    over.current = false
    if (!open || controlled !== undefined) return
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType === 'touch') return
      const box = tip.current?.getBoundingClientRect()
      const inside = !!box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
      const onAnchor = !!anchor.current && anchor.current.contains(e.target as Node)
      if (over.current && !inside && !onAnchor) leave()
      over.current = inside
    }
    document.addEventListener('pointermove', onMove, true)
    return () => document.removeEventListener('pointermove', onMove, true)
  }, [open, controlled, leave])

  // A tip opened by a tap (tooltip-tap) stays until the next press anywhere or a scroll: there is no pointer to leave it.
  const tapped = useRef(false)
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!open || !tapped.current) return
    const close = (e: Event) => { if (e.type === 'scroll' || !(e.target instanceof Node) || !anchor.current?.contains(e.target)) hide() }
    document.addEventListener('pointerdown', close, true)
    window.addEventListener('scroll', close, true)
    return () => { document.removeEventListener('pointerdown', close, true); window.removeEventListener('scroll', close, true) }
  }, [open, hide])
  useEffect(() => { if (!open) tapped.current = false }, [open])

  // Escape closes the tip wherever focus is (also from the control itself); inside a
  // dialog it closes only the tip, and the dialog waits for the next Escape.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('keydown', onKey, true)
    // A tip whose open state is its owner's cannot close itself, so it leaves Escape to the overlay.
    const unclaim = controlled === undefined ? claimEscape(hide, () => anchor.current) : () => {}
    return () => { window.removeEventListener('keydown', onKey, true); unclaim() }
  }, [open, hide, controlled])

  // Placed when it opens, and again whenever its own size changes: a tip that opened
  // before the web font arrived grows with it, and against the viewport's edge its
  // first place would leave it running past that edge. Beside the control (the collapsed
  // sidebar's icon rail; to its left right to left, arabic-rtl D3), it goes below it at the viewport's edge.
  const pos = useAnchored(open, anchor, tip, {
    placement: side, gap: 6, padding: 8, logical: true,
    fallback: side === 'right' ? ['bottom-start'] : undefined,
  })

  const child = children
  const described = [child.props['aria-describedby'] as string | undefined, open ? id : undefined].filter(Boolean).join(' ') || undefined
  const control = cloneElement(child, {
    ref: (el: HTMLElement | null) => {
      anchor.current = el
      const r = (child as unknown as { ref?: unknown }).ref ?? (child.props.ref as unknown)
      if (typeof r === 'function') r(el)
      else if (r && typeof r === 'object') (r as { current: HTMLElement | null }).current = el
    },
    'aria-describedby': described,
    // The tooltip's text on its control while closed: the interface audit's truncation
    // check (ux-audit-three-widths M10) finds the full text of a cut name here.
    'data-tip': !disabled && typeof label === 'string' ? label : undefined,
    onPointerEnter: (e: PointerEvent) => { (child.props.onPointerEnter as ((e: PointerEvent) => void) | undefined)?.(e); if (e.pointerType !== 'touch' && !coarsePointer()) show(false) },
    onPointerLeave: (e: PointerEvent) => { (child.props.onPointerLeave as ((e: PointerEvent) => void) | undefined)?.(e); if (e.pointerType === 'touch') hide(); else leave() },
    onPointerDown: (e: PointerEvent) => { (child.props.onPointerDown as ((e: PointerEvent) => void) | undefined)?.(e); wasOpen.current = open; hide() },
    // By touch a tip has no hover. On something that is not a control (a word, a time, a badge) a tap would do
    // nothing, so it opens the tip, and a second tap closes it; a control keeps its tap for what it does (tooltip-tap).
    // The child's result is handed back: a kit Button keeps itself busy while the promise its onClick returns runs.
    onClick: (e: MouseEvent) => {
      const result = (child.props.onClick as ((e: MouseEvent) => unknown) | undefined)?.(e)
      if (!disabled && coarsePointer() && !wasOpen.current && !isControl(anchor.current)) { tapped.current = true; show(true) }
      return result
    },
    onFocus: (e: FocusEvent) => { (child.props.onFocus as ((e: FocusEvent) => void) | undefined)?.(e); if (focusFromKeyboard()) show(true) },
    onBlur: (e: FocusEvent) => { (child.props.onBlur as ((e: FocusEvent) => void) | undefined)?.(e); hide() },
  } as Record<string, unknown>)

  const tipNode = open ? (
    <div ref={tip} id={id} role="tooltip" data-tooltip
      className="overlay-fade-in pointer-events-none fixed z-tooltip max-w-64 [overflow-wrap:anywhere] rounded-chip border border-strong bg-pop px-2 py-1 text-meta text-default shadow-2"
      style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}>
      <span>{label}</span>
      {shortcut && <span data-kbd-hint><span className="mx-1 text-muted"> · </span><KeySequence keys={shortcut} /></span>}
    </div>
  ) : null

  const overlayRoot = useOverlayRoot()
  return (
    <>
      {control}
      {tipNode && (overlayRoot ? createPortal(tipNode, overlayRoot) : tipNode)}
    </>
  )
}
