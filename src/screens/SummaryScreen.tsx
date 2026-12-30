import { Fragment, useMemo, useState } from 'react'
import { ExportButton } from '../components/ExportButton'
import { PdfPreview } from '../components/PdfPreview'
import { Button, PageHead, Problems, Tabs } from '../components/ui'
import {
  activeSubjects, descriptor, finalGrade, generalAverage, isTermFinal, orderedLearners, partGrade, rankAverage, sheetProgress,
  sheetsOf, subjectProgress, termAverage,
} from '../lib/grading'
import { href, parseTerm } from '../lib/router'
import { update } from '../lib/store'
import { TERMS, type AppState } from '../lib/types'
import { finalGradesPages, termSummaryPages } from '../pdf/summary'

export function SummaryScreen({ state, view }: { state: AppState; view: string | undefined }) {
  const [paper, setPaper] = useState(false)
  const isFinal = view === 'final'
  const term = parseTerm(view)
  const learners = orderedLearners(state)
  const subjects = activeSubjects(state)
  const columns = isFinal
    ? subjects.map((s) => ({ key: s.id, label: s.short, get: (id: string) => finalGrade(state, s, id) }))
    : subjects.flatMap((s) => sheetsOf(s).map((p) => ({
        key: p.id, label: s.parts.length ? `${s.short} ${p.short}` : s.short, get: (id: string) => partGrade(state, s, p.id, id, term),
      })))
  const averages = learners.map((l) => (isFinal ? generalAverage(state, l.id) : termAverage(state, l.id, term)))
  const name = isFinal ? 'Final Grades' : `Class Summary Term ${term + 1}`
  const pages = () => (isFinal ? finalGradesPages(state) : termSummaryPages(state, term))
  const preview = useMemo(() => (paper ? pages() : null), [paper, state, view])

  const done = isFinal ? TERMS.every((t) => isTermFinal(state, t)) : isTermFinal(state, term)
  const incomplete = subjects.flatMap((s) => {
    const p = subjectProgress(state, s, term)
    return p.done < p.total ? [`${s.short}: ${p.total - p.done} learner${p.total - p.done > 1 ? 's are' : ' is'} missing grades`] : []
  })
  const noSex = learners.some((l) => !l.sex)
  const problems = [
    ...(!learners.length ? ['No learners yet.'] : []),
    ...(!subjects.length ? ['No active subjects yet.'] : []),
    ...(noSex ? ['A learner has no sex. Set it in Class & learners first.'] : []),
    ...(isFinal
      ? TERMS.filter((t) => !isTermFinal(state, t)).map((t) => `Term ${t + 1} is not finalized yet`)
      : [...incomplete, ...(!isTermFinal(state, term) && !incomplete.length && learners.length && subjects.length ? [`Finalize Term ${term + 1} first.`] : [])]),
  ]
  const setLock = (locked: boolean) => update((s) => {
    subjects.forEach((x) => sheetsOf(x).forEach((p) => { s.sheets[p.id][term].locked = locked }))
  })
  const anyLocked = subjects.some((s) => sheetsOf(s).some((p) => sheetProgress(state, s, p.id, term).locked))

  return (
    <>
      <PageHead title="Class summary" note={done ? 'Finalized. Ready to export.' : 'Finalize before exporting.'}>
        <ExportButton pages={pages} problems={problems} name={`${name} Grade ${state.info.grade} ${state.info.section}`}>Export A4 PDF</ExportButton>
        {!isFinal && (done
          ? <Button onClick={() => setLock(false)}>Reopen Term {term + 1}</Button>
          : <Button disabled={incomplete.length > 0 || !learners.length || !subjects.length} onClick={() => setLock(true)}>
              Finalize Term {term + 1}{anyLocked ? ' (all subjects)' : ''}
            </Button>)}
      </PageHead>
      <div className="toolbar">
        <Tabs label="Summary" items={[
          ...TERMS.map((t) => ({ text: `Term ${t + 1}`, note: isTermFinal(state, t) ? 'Final' : undefined, selected: !isFinal && t === term, href: href('summary', t) })),
          { text: 'Final grades', selected: isFinal, href: href('summary', 'final') },
        ]} />
        <Tabs label="View" items={[
          { text: 'List', selected: !paper, onClick: () => setPaper(false) }, { text: 'A4 preview', selected: paper, onClick: () => setPaper(true) },
        ]} />
      </div>
      <Problems items={problems} />
      {preview ? <PdfPreview pages={preview} label={name} /> : learners.length > 0 && (
        <div className="table-wrap">
          <table className="table summary-table">
            <thead><tr><th className="name-col">Learner</th>{columns.map((c, i) => <th key={c.key} className={i ? undefined : 'group-start'}>{c.label}</th>)}
              <th className="group-start">{isFinal ? 'General average' : 'Average'}</th><th>Rank</th>{isFinal && <th>Descriptor</th>}</tr></thead>
            <tbody>
              {learners.map((l, i) => (
                <Fragment key={l.id}>
                  {(i === 0 || learners[i - 1].sex !== l.sex) && <tr className="section-row"><th colSpan={columns.length + 4}><span>{l.sex === 'M' ? 'Male' : l.sex === 'F' ? 'Female' : 'No sex'}</span></th></tr>}
                  <tr>
                    <th scope="row" className="name-col"><a href={href('report', l.id)} data-vf className="cell-link">{l.name}</a></th>
                    {columns.map((c, j) => {
                      const g = c.get(l.id)
                      return <td key={c.key} className={`num${j ? '' : ' group-start'}${g !== null && g < 75 ? ' failing' : ''}`}>{g ?? ''}</td>
                    })}
                    <td className="num grade group-start">{averages[i] ?? ''}</td>
                    <td className="num">{rankAverage(averages[i], averages) ?? ''}</td>
                    {isFinal && <td>{descriptor(averages[i])}</td>}
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
