// Pull down on a touch device (OpenSpec changes pull-to-sync, pull-down-search): a small
// round mark at the top of the page follows the pull; a release past the pull distance
// opens Search with its field focused and asks for a sync, which runs without the mark.
// Loaded only on touch devices (Shell). The gesture is pullGesture.ts.
import { useEffect, useRef, type RefObject } from 'react'
import { t } from '../lib/i18n'
import { takeOverPull } from '../lib/shell'
import { syncNow, syncSnapshot } from '../lib/sync'
import { Icon } from '../ui'
import { showActionToast } from './bulk/toastStore'
import { noMotion, prefersReducedMotion, tick } from './motion'
import { PULL, pullFires, watchPull } from './pullGesture'
import { pullSearchRequest } from './signals'

/**
 * What a pulled sync says when it could not sync: the sync status's own words
 * (SyncStatus), or the server's sentence. Null when it synced.
 */
export function pullNotice(s: { state: string; error: string | null }): string | null {
  if (s.state === 'offline') return t('Offline')
  if (s.state === 'unauthenticated') return t('Signed out')
  if (s.state === 'locked') return t('Locked')
  return s.error
}

/** Syncs now and says why when it could not. Never reloads, never rejects. */
async function pulledSync(): Promise<void> {
  await syncNow().catch(() => undefined)
  const notice = pullNotice(syncSnapshot())
  if (notice) showActionToast(notice)
}

/**
 * Focuses a field inside the gesture, so a phone raises its keyboard for Search: a field
 * focused later, once Search has loaded, would not (iOS). Search's own field takes the focus
 * from it, and it goes once it loses it.
 */
function holdKeyboard(): void {
  const field = document.createElement('input')
  field.setAttribute('aria-hidden', 'true')
  field.tabIndex = -1
  // 16 px text, or the phone zooms in on focus; out of sight and of the layout.
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none'
  field.addEventListener('blur', () => field.remove(), { once: true })
  document.body.append(field)
  field.focus({ preventScroll: true })
}

export default function PullToSync({ scroller }: { scroller: RefObject<HTMLElement | null> }) {
  const mark = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const page = scroller.current
    const el = mark.current
    if (!page || !el) return
    // A shell with its own pull to refresh (iOS) leaves the pull to this page, on every
    // load: also when the page comes back from the browser's page cache without loading.
    takeOverPull()
    const shown = (e: PageTransitionEvent) => { if (e.persisted) takeOverPull() }
    window.addEventListener('pageshow', shown)
    let busy = false
    let armed = false
    // Written straight to the element: a pull moves it on every touch move.
    const show = (offset: number, dragging: boolean) => {
      // Reduced motion: the mark appears in place instead of following the finger.
      const still = prefersReducedMotion() || noMotion()
      const y = still ? (offset > 0 ? PULL.threshold : 0) : offset
      el.style.transition = dragging && !still ? 'none' : ''
      el.style.transform = `translateY(${y}px)`
      el.style.opacity = String(Math.min(1, (2 * y) / PULL.threshold))
      el.toggleAttribute('data-armed', pullFires(offset))
    }
    const stop = watchPull(page, {
      busy: () => false,
      onPull: (offset) => {
        if (pullFires(offset) && !armed) tick()
        armed = pullFires(offset)
        show(offset, true)
      },
      onEnd: (fire) => {
        armed = false
        show(0, false)
        if (!fire) return
        holdKeyboard()
        pullSearchRequest.request('pull')
        // The sync runs quietly; one at a time.
        if (busy) return
        busy = true
        void pulledSync().then(() => { busy = false })
      },
    })
    return () => {
      window.removeEventListener('pageshow', shown)
      stop()
    }
  }, [scroller])

  return (
    // No height of its own: the mark hangs over the top of the page and is clipped above it.
    <div className="pointer-events-none relative z-sticky h-0" data-pull-sync>
      <div className="absolute inset-x-0 top-0 flex h-28 justify-center overflow-hidden">
        <div ref={mark} className="relative -top-9 flex size-8 items-center justify-center rounded-full border border-default bg-surface text-muted opacity-0 shadow-2 transition-[transform,opacity] duration-(--duration-emphasis) ease-calm data-armed:text-accent">
          <Icon name="search" />
        </div>
      </div>
    </div>
  )
}
