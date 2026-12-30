import { useEffect } from 'react'
import { columnGroups, descriptor, finalGrade, formatPercent, orderedLearners, remarks, sheetResult, sheetsOf, termGrade } from '../lib/grading'
import { href } from '../lib/router'
import { TERMS, type AppState } from '../lib/types'
import { Button, Dialog, LinkButton } from './ui'

/** Everything one learner has in one subject, shown as a popup instead of a page. */
export function LearnerDialog({ state, subjectId, learnerId, onClose, onNavigate }: {
  state: AppState
  subjectId: string
  learnerId: string
  onClose: () => void
  onNavigate: (learnerId: string) => void
}) {
  const subject = state.subjects.find((s) => s.id === subjectId)
  const learners = orderedLearners(state)
  const at = learners.findIndex((l) => l.id === learnerId)
  const learner = learners[at]
  useEffect(() => {
    if (!subject || !learner) onClose()
  }, [subject, learner, onClose])
  if (!subject || !learner) return null

  const groups = subject.mode === 'direct' ? [] : columnGroups(subject)
  const final = finalGrade(state, subject, learner.id)
  const step = (i: number) => learners[i]?.id
  const go = (i: number) => { const id = step(i); if (id) onNavigate(id) }

  return (
    <Dialog className="wide" title={learner.name} onClose={onClose} footer={
      <>
        <Button disabled={!step(at - 1)} onClick={() => go(at - 1)}>Previous</Button>
        <Button disabled={!step(at + 1)} onClick={() => go(at + 1)}>Next</Button>
        <LinkButton variant="solid" href={href('report', learner.id)}>Performance report</LinkButton>
        <Button onClick={onClose}>Close</Button>
      </>
    }>
      <p className="note">{[learner.lrn && `LRN ${learner.lrn}`, `Grade ${state.info.grade} ${state.info.section}`].filter(Boolean).join(', ')}</p>
      <dl className="figures">
        {TERMS.map((t) => <div key={t}><dt>Term {t + 1}</dt><dd>{termGrade(state, subject, learner.id, t) ?? '–'}</dd></div>)}
        <div><dt>Final grade</dt><dd>{final ?? '–'}</dd></div>
        <div><dt>Remarks</dt><dd className="words">{final === null ? 'Not complete yet' : `${remarks(final)}, ${descriptor(final)}`}</dd></div>
      </dl>

      {sheetsOf(subject).map((part) => (
        <section className="group" key={part.id}>
          <h2>{part.id === subject.id ? 'Scores' : part.name}</h2>
          <div className="table-wrap">
            <table className="table detail">
              <thead>
                <tr><th></th>{groups.map((g) => <th key={g.label} colSpan={g.columns.length} className="group-start">{g.label}<small>{formatPercent(g.weight)}</small></th>)}
                  {groups.length > 0 && <th className="group-start">Initial</th>}<th className={groups.length ? undefined : 'group-start'}>Grade</th></tr>
              </thead>
              <tbody>
                {TERMS.map((t) => {
                  const sheet = state.sheets[part.id][t]
                  const r = sheetResult(state, subject, part.id, learner.id, t)
                  return (
                    <tr key={t}>
                      <th scope="row"><a href={href('record', part.id, t)} data-vf className="cell-link">Term {t + 1}</a></th>
                      {groups.map((g) => g.columns.map((c, i) => {
                        const v = sheet.scores[learner.id]?.[c] ?? null
                        const hps = sheet.hps[c]
                        return <td key={c} className={`num${i ? '' : ' group-start'}`}>{hps ? <>{v ?? '–'}<small className="of">/{hps}</small></> : ''}</td>
                      }))}
                      {groups.length > 0 && <td className="num group-start">{r.status === 'ok' && r.initial !== null ? r.initial.toFixed(2) : ''}</td>}
                      <td className={`num grade${groups.length ? '' : ' group-start'}`}>{r.status === 'ok' ? r.grade : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Dialog>
  )
}
