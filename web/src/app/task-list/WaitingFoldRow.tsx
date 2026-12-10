// The row a group's folded waiting tasks stand behind (fork: hide-dependents): "+N more steps"
// for steps waiting in sequence, a lock in the danger tone ("+N blocked") for tasks blocked by
// an open task, the lock the rows' own Blocked fact uses; opened in place, "Show less" folds again.
import { t } from '../../lib/i18n'
import type { WaitingFold } from '../../lib/waitingFold'
import { ToneText } from '../../ui'
import { setWaitingOpen } from './waitingFoldStore'

export default function WaitingFoldRow({ fold }: { fold: WaitingFold }) {
  return (
    <div data-waiting-fold="" className="px-2 py-0.5">
      <button type="button" data-waiting-toggle="" aria-expanded={fold.open} onClick={() => setWaitingOpen(fold.key, !fold.open)}
        className="touch-target inline-flex items-center gap-3 rounded-control px-1 py-0.5 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus dark:hover:bg-raised">
        {fold.open ? <ToneText>{t('Show less')}</ToneText> : <>
          {fold.steps > 0 && <ToneText icon="list-ordered" data-waiting-steps="">{t('{n, plural, one {+# more step} other {+# more steps}}', { n: fold.steps })}</ToneText>}
          {fold.blocked > 0 && <ToneText icon="lock" tone="danger" data-waiting-blocked="">{t('+{n} blocked', { n: fold.blocked })}</ToneText>}
        </>}
      </button>
    </div>
  )
}
