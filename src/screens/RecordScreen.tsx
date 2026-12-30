import { Fragment, useState } from 'react'
import { ExportButton } from '../components/ExportButton'
import { LearnerDialog } from '../components/LearnerDialog'
import { ScoreInput } from '../components/ScoreInput'
import { Button, LinkButton, PageHead, Problems, Tabs } from '../components/ui'
import { COLUMN_COUNT, columnGroups, formatPercent, isBadScore, orderedLearners, sheetProgress, sheetResult, sheetsOf, type TermResult } from '../lib/grading'
import { parseScore } from '../lib/paste'
import { href } from '../lib/router'
import { update } from '../lib/store'
import { TERMS, type AppState, type Score, type Term, type TermSheet } from '../lib/types'
import { classRecordPages } from '../pdf/summary'

const STATUS: Record<TermResult['status'], string> = { empty: '', hps: 'No HPS', check: 'Check', missing: 'Missing', ok: '' }
const LETTER = { M: 'Male', F: 'Female', '': 'No sex' }

export function RecordScreen({ state, sheetId, term }: { state: AppState; sheetId: string; term: Term }) {
  const [peek, setPeek] = useState<string | null>(null)
  const subject = state.subjects.find((s) => s.active && sheetsOf(s).some((p) => p.id === sheetId))
  if (!subject) return <PageHead title="No such subject" back={{ href: href('subjects'), text: 'Subjects' }} />
  const part = sheetsOf(subject).find((p) => p.id === sheetId)!
  const sheet = state.sheets[sheetId][term]
  const learners = orderedLearners(state)
  const progress = sheetProgress(state, subject, sheetId, term)
  const direct = subject.mode === 'direct'
  const groups = direct ? [] : columnGroups(subject)
  const columns = groups.flatMap((g) => g.columns)
  const starts = new Set(groups.map((g) => g.columns[0]))

  const edit = (change: (t: TermSheet) => void) => update((s) => {
    const t = s.sheets[sheetId][term]
    if (!t.locked) change(t)
  })
  const setScore = (id: string, c: number, v: Score) => edit((t) => {
    if (direct) t.direct[id] = v
    else (t.scores[id] ??= Array<Score>(COLUMN_COUNT).fill(null))[c] = v
  })
  /** Row -1 is the HPS row. A block copied from Excel fills down and to the right. */
  const pasteAt = (row: number, col: number) => (cells: string[][]) => edit((t) => {
    cells.forEach((line, dr) => line.forEach((text, dc) => {
      const v = parseScore(text)
      const learner = learners[row + dr]
      if (v === undefined) return
      if (direct) {
        if (dc === 0 && learner) t.direct[learner.id] = v
        return
      }
      const c = columns[col + dc]
      if (c === undefined) return
      if (row + dr === -1) t.hps[c] = v
      else if (learner) (t.scores[learner.id] ??= Array<Score>(COLUMN_COUNT).fill(null))[c] = v
    }))
  })

  const results = learners.map((l) => sheetResult(state, subject, sheetId, l.id, term))
  const count = (status: TermResult['status']) => results.filter((r) => r.status === status).length
  const problems = !learners.length ? ['No learners yet. Add them in Class & learners first.'] : [
    count('hps') > 0 && 'Every score group needs an HPS.',
    count('check') > 0 && `${count('check')} learner${count('check') > 1 ? 's have' : ' has'} a score over the HPS or an invalid grade.`,
    count('missing') > 0 && `${count('missing')} learner${count('missing') > 1 ? 's are' : ' is'} missing scores. Enter 0 if they did not take the test.`,
    count('empty') > 0 && count('empty') < learners.length && `${count('empty')} learner${count('empty') > 1 ? 's have' : ' has'} no scores yet.`,
  ].filter((p) => p !== false)

  return (
    <>
      <PageHead title={subject.name} back={{ href: href('subjects'), text: 'Subjects' }}
        note={direct ? 'Type in the term grade given by the subject teacher.' : 'Click a name to see all of that learner\'s grades in this subject.'}>
        <ExportButton pages={() => classRecordPages(state, subject, part, term)}
          problems={[...(!progress.final ? [`Finalize Term ${term + 1} before exporting.`] : []), ...problems]}
          name={`Class Record ${part.id === subject.id ? subject.short : `${subject.short} ${part.short}`} Term ${term + 1}`}>Export PDF</ExportButton>
        {sheet.locked
          ? <Button onClick={() => update((s) => { s.sheets[sheetId][term].locked = false })}>Reopen</Button>
          : <Button disabled={progress.done !== progress.total || !progress.total} onClick={() => edit((t) => { t.locked = true })}>Finalize Term {term + 1}</Button>}
      </PageHead>
      <div className="toolbar">
        {subject.parts.length > 0 && (
          <Tabs label="Part" items={subject.parts.map((p) => ({ text: p.name, selected: p.id === sheetId, href: href('record', p.id, term) }))} />
        )}
        <Tabs label="Term" items={TERMS.map((t) => {
          const p = sheetProgress(state, subject, sheetId, t)
          return { text: `Term ${t + 1}`, note: p.final ? 'Final' : `${p.done}/${p.total}`, selected: t === term, href: href('record', sheetId, t) }
        })} />
      </div>
      {sheet.locked && !progress.final
        ? <Problems items={['This term is finalized but a new learner has no grade. Reopen it to complete.']} />
        : <Problems items={problems} />}
      {learners.length === 0 ? <LinkButton href={href('class')}>Go to Class & learners</LinkButton> : (
        <div className="table-wrap record-wrap">
          <table className={`table record${direct ? ' record-direct' : ''}`}>
            <thead>
              <tr>
                <th className="name-col" rowSpan={direct ? 1 : 2}>Learner</th>
                {groups.map((g) => (
                  <th key={g.label} colSpan={g.columns.length} className="group-start">{g.label}<small>{formatPercent(g.weight)}</small></th>
                ))}
                {!direct && <th rowSpan={2} className="group-start result-col">Initial</th>}
                <th rowSpan={direct ? 1 : 2} className={direct ? 'group-start' : 'result-col'}>Term grade</th>
              </tr>
              {!direct && (
                <tr className="column-numbers">
                  {groups.map((g) => g.columns.map((c, i) => <th key={c} className={i ? undefined : 'group-start'}>{g.columns.length > 1 ? i + 1 : 'Score'}</th>))}
                </tr>
              )}
            </thead>
            <tbody>
              {!direct && (
                <tr className="hps">
                  <th scope="row" className="name-col">HPS <small>highest possible score</small></th>
                  {columns.map((c, i) => (
                    <td key={c} className={starts.has(c) ? 'group-start' : undefined}>
                      <ScoreInput label={`HPS column ${i + 1}`} value={sheet.hps[c]} row={-1} col={i} disabled={sheet.locked} bad={isBadScore(sheet.hps[c], null)}
                        onPaste={pasteAt(-1, i)} onChange={(v) => edit((t) => { t.hps[c] = v })} />
                    </td>
                  ))}
                  <td className="group-start result-col" /><td className="result-col" />
                </tr>
              )}
              {learners.map((l, row) => {
                const r = results[row]
                const scores = sheet.scores[l.id]
                const heading = row === 0 || learners[row - 1].sex !== l.sex
                return (
                  <Fragment key={l.id}>
                    {heading && <tr className="section-row"><th colSpan={direct ? 2 : columns.length + 3}><span>{LETTER[l.sex]}</span></th></tr>}
                    <tr>
                      <th scope="row" className="name-col"><button type="button" data-vf className="cell-link name-btn" onClick={() => setPeek(l.id)}>{l.name}</button></th>
                      {columns.map((c, i) => {
                        const v = scores?.[c] ?? null
                        const unused = !(sheet.hps[c] ?? 0)
                        const bad = isBadScore(v, sheet.hps[c])
                        return (
                          <td key={c} className={starts.has(c) ? 'group-start' : undefined} data-unused={unused || undefined}
                            data-missing={(!unused && v === null && r.status === 'missing') || undefined}>
                            <ScoreInput label={`${l.name}, column ${i + 1}`} value={v} row={row} col={i} disabled={sheet.locked} bad={bad}
                              title={bad ? `Exceeds the HPS of ${sheet.hps[c]}` : unused && v !== null ? 'Not counted: the column has no HPS' : undefined}
                              onPaste={pasteAt(row, i)} onChange={(x) => setScore(l.id, c, x)} />
                          </td>
                        )
                      })}
                      {direct ? (
                        <td className="group-start">
                          <ScoreInput label={`Term grade for ${l.name}`} value={sheet.direct[l.id] ?? null} row={row} col={0} disabled={sheet.locked}
                            bad={r.status === 'check'} onPaste={pasteAt(row, 0)} onChange={(x) => setScore(l.id, 0, x)} />
                        </td>
                      ) : (
                        <>
                          <td className="group-start result-col num">{r.status === 'ok' ? r.initial!.toFixed(2) : ''}</td>
                          <td className="result-col num grade">{r.status === 'ok' ? r.grade : <span className={r.status === 'check' ? 'problem' : 'quiet'}>{STATUS[r.status]}{r.status === 'missing' && ` ${r.missing}`}</span>}</td>
                        </>
                      )}
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {peek && <LearnerDialog state={state} subjectId={subject.id} learnerId={peek} onClose={() => setPeek(null)} onNavigate={setPeek} />}
    </>
  )
}
