// Create / edit a measure (OpenSpec change measures, D2): its name, unit, kind,
// format and which way is better; an automatic one's source and scope (D4).
import { useState, type FormEvent } from 'react'
import { createMeasure, updateMeasure, type MeasureInput } from '../../lib/measureActions'
import { setTrackerSection } from '../../lib/trackerSections'
import { TrackerSectionField } from '../TrackerSections'
import { AUTO_SOURCES, SCOPED_SOURCES } from '../../lib/measures'
import { isOpenHabit } from '../../lib/habits'
import { isListedActivity } from '../../lib/activities'
import { useAllLabels, useAllProjects, useViewRows } from '../../lib/localData'
import { t } from '../../lib/i18n'
import type { Measure, Task } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, SegmentedControl, Select } from '../../ui'
import { act } from '../actionError'
import { navigate } from '../router'
import { useCategoryField } from '../useCategoryField'

export function sourceName(source: string): string {
  switch (source) {
    case 'inbox': return t('Tasks in the Inbox')
    case 'overdue': return t('Tasks due on earlier days')
    case 'open': return t('Open tasks')
    case 'done7': return t('Tasks completed in the last 7 days')
    case 'share7': return t('Share of the week’s completed tasks')
    case 'minutes7': return t('Time tracked in the last 7 days')
    case 'since': return t('Days since a habit or activity')
    default: return source
  }
}

export function MeasureForm({ measure, habits, onClose, onCreated }: { measure?: Measure | null; habits: readonly Task[]; onClose: () => void; onCreated?: (id: string) => void }) {
  const projects = useAllProjects().filter((p) => !p.deleted_at)
  const labels = useAllLabels().filter((l) => !l.deleted_at)
  const views = useViewRows().filter((v) => !v.deleted_at)
  const [title, setTitle] = useState(measure?.title ?? '')
  const [unit, setUnit] = useState(measure?.unit ?? '')
  const [kind, setKind] = useState(measure?.kind || 'read')
  const [format, setFormat] = useState(measure?.format || 'number')
  const [places, setPlaces] = useState(String(measure?.places ?? 1))
  const [direction, setDirection] = useState(measure?.direction || 'up')
  const [source, setSource] = useState(measure?.auto_source || 'overdue')
  const [scope, setScope] = useState(measure?.auto_scope_kind || 'all')
  const [scopeId, setScopeId] = useState(measure?.auto_scope_id ?? '')
  const [target, setTarget] = useState(measure?.auto_target_id ?? '')
  const [match, setMatch] = useState(measure?.auto_match ?? '')
  const automatic = kind === 'automatic'
  const scoped = automatic && SCOPED_SOURCES.includes(source)
  const needsScopeId = scoped && scope !== 'all'
  const categories = useCategoryField(measure?.labels)
  // The section when the form opened: a save writes it only if the person changed it here,
  // so a move synced from another device while the form is open is not undone (PR 165 review).
  const [opened] = useState<string | null>(measure?.tracker_section_id ?? null)
  const [section, setSection] = useState<string | null>(opened)
  const ready = !!title.trim() && !categories.busy && (!automatic || (source !== 'since' || !!target) && (!needsScopeId || !!scopeId))

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    const input: MeasureInput = {
      ...categories.patch,
      title, unit: automatic ? '' : unit, kind, format: automatic ? 'number' : format, direction,
      places: Math.min(3, Math.max(0, Math.floor(Number(places) || 0))),
      auto_source: automatic ? source : '', auto_scope_kind: scoped ? scope : '', auto_scope_id: needsScopeId ? scopeId : null,
      auto_target_id: automatic && source === 'since' ? target : null, auto_match: automatic && source === 'since' ? match.trim() : '',
    }
    act((async () => {
      if (measure) {
        await updateMeasure(measure.id, input)
        if (section !== opened) await setTrackerSection('measures', measure.id, section)
      } else {
        const id = await createMeasure(input)
        if (section) await setTrackerSection('measures', id, section)
        if (onCreated) onCreated(id)
        else navigate({ view: 'goals', tab: 'measures', measure: id })
      }
      onClose()
    })())
  }

  const scopeChoices = scope === 'project' ? projects.map((p) => ({ id: p.id, name: p.name }))
    : scope === 'label' ? labels.map((l) => ({ id: l.id, name: l.name }))
      : views.map((v) => ({ id: v.id, name: v.name }))

  return (
    <Dialog title={measure ? t('Edit measure') : t('New measure')} onClose={onClose} placement="sheet" testId="measure-form">
      <form className="space-y-4" onSubmit={submit} data-measure-form>
        <Field label={t('Name')}><Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} data-measure-title /></Field>
        {/* A measure's kind decides how its readings add up, so it is chosen once. */}
        {!measure && (
          <Field label={t('Kind')}>
            <SegmentedControl label={t('Kind')} value={kind} onChange={setKind} wrap
              options={[{ id: 'read', label: t('Reading') }, { id: 'counted', label: t('Running total') }, { id: 'automatic', label: t('From tasks') }]} />
          </Field>
        )}
        {automatic ? (
          <>
            <Field label={t('Counts')}>
              <Select value={source} onChange={(e) => setSource(e.target.value)} data-measure-source>
                {AUTO_SOURCES.map((s) => <option key={s} value={s}>{sourceName(s)}</option>)}
              </Select>
            </Field>
            {scoped && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('In')}>
                  <Select value={scope} onChange={(e) => { setScope(e.target.value); setScopeId('') }} data-measure-scope>
                    <option value="all">{t('All tasks')}</option>
                    <option value="project">{t('A project')}</option>
                    <option value="label">{t('A label')}</option>
                    <option value="view">{t('A saved view')}</option>
                  </Select>
                </Field>
                {needsScopeId && (
                  <Field label={scope === 'project' ? t('Project') : scope === 'label' ? t('Label') : t('View')}>
                    <Select value={scopeId} onChange={(e) => setScopeId(e.target.value)} data-measure-scope-id>
                      <option value="">{t('Choose…')}</option>
                      {scopeChoices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </Field>
                )}
              </div>
            )}
            {source === 'since' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('Habit or activity')}>
                  <Select value={target} onChange={(e) => setTarget(e.target.value)} data-measure-target>
                    <option value="">{t('Choose…')}</option>
                    {habits.filter((h) => (isOpenHabit(h) || isListedActivity(h)) && !h.deleted_at).map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
                  </Select>
                </Field>
                <Field label={t('Note contains')}><Input value={match} maxLength={100} onChange={(e) => setMatch(e.target.value)} placeholder={t('Any note')} /></Field>
              </div>
            )}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Shown as')}>
              <Select value={format} onChange={(e) => setFormat(e.target.value)} data-measure-format>
                <option value="number">{t('Number')}</option>
                <option value="duration">{t('Hours and minutes')}</option>
                <option value="percent">{t('Percent')}</option>
              </Select>
            </Field>
            {format === 'number' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('Unit')}><Input value={unit} maxLength={40} onChange={(e) => setUnit(e.target.value)} placeholder={t('kg')} data-measure-unit /></Field>
                <Field label={t('Decimals')}>
                  <Select value={places} onChange={(e) => setPlaces(e.target.value)} data-measure-places>
                    {['0', '1', '2', '3'].map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              </div>
            )}
          </div>
        )}
        <Field label={t('Better when')}>
          <SegmentedControl label={t('Better when')} value={direction} onChange={setDirection}
            options={[{ id: 'up', label: t('Higher') }, { id: 'down', label: t('Lower') }]} />
        </Field>
        {categories.field}
        <TrackerSectionField tab="measures" value={section} onChange={setSection} />
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!ready} data-measure-save>{measure ? t('Save') : t('Create measure')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
