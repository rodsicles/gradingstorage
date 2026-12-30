import { useState } from 'react'
import { Button, Check, ConfirmDialog, Dialog, Field, PageHead, Problems, Select, type Confirmation } from '../components/ui'
import { emptySheets, makeSubject, newId } from '../lib/defaults'
import { formatPercent, sheetsOf, subjectHasScores, subjectLocked, subjectProgress } from '../lib/grading'
import { href } from '../lib/router'
import { update } from '../lib/store'
import { TERMS, type AppState, type Subject, type Weights } from '../lib/types'

export function SubjectsScreen({ state }: { state: AppState }) {
  const [editing, setEditing] = useState<Subject | null>(null)
  const [ask, setAsk] = useState<Confirmation | null>(null)

  const move = (i: number, by: number) => update((s) => {
    const [x] = s.subjects.splice(i, 1)
    s.subjects.splice(i + by, 0, x)
  })
  const remove = (subject: Subject) => setAsk({
    title: `Delete ${subject.name}?`,
    body: subjectHasScores(state, subject)
      ? 'All of its scores and grades will be deleted. If you are only pausing it, turn off Use instead.'
      : 'It will disappear from the class record, summary and reports.',
    action: 'Delete',
    run: () => update((s) => {
      s.subjects = s.subjects.filter((x) => x.id !== subject.id)
      sheetsOf(subject).forEach((p) => delete s.sheets[p.id])
    }),
  })

  return (
    <>
      <PageHead title="Subjects" note="Add, rename or reweight subjects, and turn off the ones you do not use. The average, summary and reports all follow this list.">
        <Button variant="solid" onClick={() => setEditing(makeSubject())}>Add subject</Button>
      </PageHead>
      <div className="table-wrap">
        <table className="table subjects-table">
          <thead>
            <tr>
              <th>Subject</th><th>Written</th><th>Performance</th><th>Exams</th><th>Use</th><th>In average</th>
              {TERMS.map((t) => <th key={t}>Term {t + 1} done</th>)}
              <th><span className="sr">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {state.subjects.map((s, i) => (
              <tr key={s.id} className={s.active ? undefined : 'off'}>
                <td className="wide">
                  {s.active ? <a href={href('record', sheetsOf(s)[0].id, 0)} data-vf className="cell-link">{s.name}</a> : <span className="cell-text">{s.name}</span>}
                  {s.parts.length > 0 && <small>{s.parts.map((p) => p.name).join(', ')}</small>}
                </td>
                {s.mode === 'direct'
                  ? <td colSpan={3} className="num quiet">Term grade is typed in</td>
                  : (['written', 'performance', 'exams'] as const).map((k) => <td key={k} className="num">{formatPercent(s.weights[k])}</td>)}
                <td className="num"><Switch label={`Use ${s.name}`} on={s.active} set={(v) => update((d) => { d.subjects[i].active = v })} /></td>
                <td className="num"><Switch label={`Include ${s.name} in the average`} on={s.inAverage} disabled={!s.active} set={(v) => update((d) => { d.subjects[i].inAverage = v })} /></td>
                {TERMS.map((t) => {
                  const p = subjectProgress(state, s, t)
                  return <td key={t} className="num">{p.done} / {p.total}{p.final && <small>Final</small>}</td>
                })}
                <td className="row-actions">
                  <Button variant="text" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                  <Button variant="text" aria-label={`Move ${s.name} down`} disabled={i === state.subjects.length - 1} onClick={() => move(i, 1)}>↓</Button>
                  <Button variant="text" aria-label={`Edit ${s.name}`} onClick={() => setEditing(structuredClone(s))}>Edit</Button>
                  <Button variant="text" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!state.subjects.length && <p className="note">No subjects yet. Add one to start entering scores.</p>}
      {editing && <SubjectDialog key={editing.id} state={state} initial={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  )
}

function Switch({ label, on, set, disabled }: { label: string; on: boolean; set: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} data-vf className="switch" disabled={disabled} onClick={() => set(!on)}>{on ? 'Yes' : 'No'}</button>
}

function SubjectDialog({ state, initial, onClose }: { state: AppState; initial: Subject; onClose: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [tried, setTried] = useState(false)
  const saved = state.subjects.find((s) => s.id === initial.id)
  const locked = !!saved && subjectLocked(state, saved)
  const hasScores = !!saved && subjectHasScores(state, saved)
  const set = (patch: Partial<Subject>) => setDraft((d) => ({ ...d, ...patch }))
  const setWeight = (k: keyof Weights) => (v: string) => set({ weights: { ...draft.weights, [k]: v === '' ? 0 : Math.max(0, Number(v)) } })
  const total = draft.weights.written + draft.weights.performance + draft.weights.exams

  const problems = [
    !draft.name.trim() && 'Give the subject a name.',
    state.subjects.some((s) => s.id !== draft.id && s.name.trim().toLowerCase() === draft.name.trim().toLowerCase()) && 'A subject with this name already exists.',
    draft.mode === 'record' && Math.abs(total - 100) > 0.001 && `The weights must total 100%. They now total ${formatPercent(total)}.`,
    draft.parts.some((p) => !p.name.trim()) && 'Give every part a name.',
    draft.parts.length === 1 && 'Either have at least two parts, or none.',
  ].filter((p) => p !== false)

  const save = () => {
    setTried(true)
    if (problems.length) return
    update((s) => {
      const clean: Subject = {
        ...draft, name: draft.name.trim(), short: draft.short.trim() || draft.name.trim(),
        parts: draft.parts.map((p) => ({ ...p, name: p.name.trim(), short: p.short.trim() || p.name.trim() })),
      }
      const at = s.subjects.findIndex((x) => x.id === clean.id)
      if (at >= 0) s.subjects[at] = clean
      else s.subjects.push(clean)
      sheetsOf(clean).forEach((p) => { s.sheets[p.id] ??= emptySheets() })
      const used = new Set(s.subjects.flatMap((x) => sheetsOf(x).map((p) => p.id)))
      Object.keys(s.sheets).forEach((id) => { if (!used.has(id)) delete s.sheets[id] })
    })
    onClose()
  }

  return (
    <Dialog title={saved ? `Edit ${saved.name}` : 'New subject'} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="solid" onClick={save}>{saved ? 'Save' : 'Add'}</Button>
      </>
    }>
      {locked && <p className="note">A term is finalized, so only the name can be changed. Reopen the term to change the computation.</p>}
      <div className="fields two">
        <Field label="Name on the report" value={draft.name} autoFocus onChange={(name) => set({ name })} />
        <Field label="Short name on the summary" value={draft.short} onChange={(short) => set({ short })} />
      </div>
      <Select label="How grades are entered" value={draft.mode} disabled={locked}
        options={[['record', 'I enter the scores, the grade is computed'], ['direct', 'I type the term grade given by another teacher']]}
        onChange={(v) => set({ mode: v as Subject['mode'] })} />
      {draft.mode === 'record' && (
        <>
          <div className="fields three joined">
            <Field label="Written %" type="number" min={0} max={100} disabled={locked} value={draft.weights.written || ''} onChange={setWeight('written')} />
            <Field label="Performance %" type="number" min={0} max={100} disabled={locked} value={draft.weights.performance || ''} onChange={setWeight('performance')} />
            <Field label="Exams %" type="number" min={0} max={100} disabled={locked} value={draft.weights.exams || ''} onChange={setWeight('exams')} />
          </div>
          <Select label="Score layout" value={draft.scheme} disabled={hasScores} hint={hasScores ? 'It cannot be changed because scores already exist.' : undefined}
            options={[['standard', '5 written, 3 performance, 2 summative, 1 term exam'], ['gmrc', 'GMRC: cognitive, affective and behavioral']]}
            onChange={(v) => set({ scheme: v as Subject['scheme'] })} />
        </>
      )}
      <fieldset disabled={hasScores} className="parts">
        <legend>Parts</legend>
        <p className="hint">{hasScores ? 'The number of parts cannot be changed because scores already exist.' : 'For a subject like MAPEH. The grade is the average of its parts.'}</p>
        {draft.parts.map((p, i) => {
          const edit = (patch: Partial<typeof p>) => set({ parts: draft.parts.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
          return (
            <div key={p.id} className="fields part-row">
              <Field label={`Part ${i + 1}`} value={p.name} onChange={(name) => edit({ name })} />
              <Field label="Short" value={p.short} onChange={(short) => edit({ short })} />
              <Button variant="text" onClick={() => set({ parts: draft.parts.filter((x) => x.id !== p.id) })}>Delete</Button>
            </div>
          )
        })}
        <Button onClick={() => set({ parts: [...draft.parts, ...Array.from({ length: draft.parts.length ? 1 : 2 }, () => ({ id: newId(), name: '', short: '' }))] })}>Add a part</Button>
      </fieldset>
      <Check label="Include in the general average" checked={draft.inAverage} onChange={(inAverage) => set({ inAverage })} />
      {tried && <Problems items={problems} />}
    </Dialog>
  )
}
