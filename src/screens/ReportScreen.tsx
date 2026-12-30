import { useMemo } from 'react'
import { ExportButton } from '../components/ExportButton'
import { PdfPreview } from '../components/PdfPreview'
import { ScoreInput } from '../components/ScoreInput'
import { Button, Check, Field, LinkButton, PageHead, Problems, Select, TextArea } from '../components/ui'
import { MONTHS } from '../lib/defaults'
import { isTermFinal, orderedLearners } from '../lib/grading'
import { parseScore } from '../lib/paste'
import { attendance, buildReport, reportProblems } from '../lib/report'
import { go, href } from '../lib/router'
import { update, updateReport } from '../lib/store'
import { TERMS, type AppState, type ReportData, type ReportOverrides, type Score } from '../lib/types'
import { reportPage } from '../pdf/report'

export function ReportScreen({ state, learnerId }: { state: AppState; learnerId: string | undefined }) {
  const learners = orderedLearners(state)
  const at = learnerId ? learners.findIndex((l) => l.id === learnerId) : 0
  const learner = learners[at]
  const pages = useMemo(() => (learner ? [reportPage(state, learner)] : []), [state, learner?.id])
  if (!learner) {
    return (
      <PageHead title="Performance report" note={learners.length ? 'This learner no longer exists.' : 'No learners yet.'}>
        <LinkButton href={href('class')}>Class & learners</LinkButton>
      </PageHead>
    )
  }

  const view = buildReport(state, learner)
  const { data } = view
  const problems = reportProblems(state, view)
  const days = attendance(state, data)
  const edit = (change: (r: ReportData) => void) => updateReport(learner.id, change)
  const field = (key: keyof ReportOverrides, label: string) => (
    <Field label={label} value={view[key]} onChange={(v) => edit((r) => { r.overrides[key] = v })} />
  )
  const text = (key: 'admittedTo' | 'eligibleFor' | 'admittedIn' | 'transferDate', label: string, type = 'text', placeholder = '') => (
    <Field label={label} type={type} value={data[key]} placeholder={placeholder} onChange={(v) => edit((r) => { r[key] = v })} />
  )
  const paste = (row: number, col: number) => (cells: string[][]) => update((s) => {
    const present = [...(s.reports[learner.id]?.present ?? data.present)]
    cells.forEach((line, dr) => line.forEach((t, dc) => {
      const v = parseScore(t)
      if (v === undefined || col + dc >= MONTHS.length) return
      if (row + dr === 0) s.classDays[col + dc] = v
      if (row + dr === 1) present[col + dc] = v
    }))
    s.reports[learner.id] = { ...data, present }
  })
  const dayRow = (row: number, label: string, values: Score[], total: Score, set: (i: number, v: Score) => void) => (
    <tr>
      <th scope="row">{label}</th>
      {MONTHS.map((m, i) => (
        <td key={m}><ScoreInput label={`${label}, ${m}`} value={values[i]} row={row} col={i} onPaste={paste(row, i)}
          bad={row === 1 && values[i] !== null && state.classDays[i] !== null && values[i]! > state.classDays[i]!}
          onChange={(v) => set(i, v)} /></td>
      ))}
      <td className="num grade">{total ?? ''}</td>
    </tr>
  )

  return (
    <>
      <PageHead title="Performance report" note="Change what you need. Only this report shows the edited learner and signature details.">
        <Button disabled={at === 0} onClick={() => go('report', learners[at - 1].id)}>Previous</Button>
        <Button disabled={at === learners.length - 1} onClick={() => go('report', learners[at + 1].id)}>Next</Button>
        <ExportButton pages={() => pages} problems={problems} name={`Performance Report ${view.name}`}>Export A4 PDF</ExportButton>
      </PageHead>
      <div className="report">
        <div className="report-form">
          <Select label="Learner" value={learner.id} options={learners.map((l) => [l.id, l.name])} onChange={(id) => go('report', id)} />
          <Problems items={problems} />
          <section className="group">
            <h2>Terms to include</h2>
            <div className="checks">
              {TERMS.map((t) => (
                <Check key={t} label={`T${t + 1}${isTermFinal(state, t) ? '' : ' (not final yet)'}`} checked={view.terms[t]}
                  onChange={(v) => edit((r) => { r.terms = view.terms.map((x, i) => (i === t ? v : x)) })} />
              ))}
            </div>
            <p className="hint">The final grade and general average appear when all three are included.</p>
          </section>
          <section className="group">
            <div className="group-head">
              <h2>Learner</h2>
              {Object.keys(data.overrides).length > 0 && <Button variant="text" onClick={() => edit((r) => { r.overrides = {} })}>Reset to class values</Button>}
            </div>
            <div className="fields two">
              {field('name', 'Name')}{field('lrn', 'LRN')}
            </div>
            <div className="fields four">
              {field('age', 'Age')}{field('sex', 'Sex')}{field('grade', 'Grade')}{field('section', 'Section')}
            </div>
            <div className="fields two">
              {field('schoolHead', 'School Head')}{field('adviser', 'Adviser')}{field('track', 'Track (SHS only)')}
            </div>
          </section>
          <section className="group">
            <h2>Attendance</h2>
            <div className="table-wrap">
              <table className="table days">
                <thead><tr><th></th>{MONTHS.map((m) => <th key={m}>{m}</th>)}<th>Total</th></tr></thead>
                <tbody>
                  {dayRow(0, 'Class days', state.classDays, days.totals.days, (i, v) => update((s) => { s.classDays[i] = v }))}
                  {dayRow(1, 'Present', data.present, days.totals.present, (i, v) => edit((r) => { r.present[i] = v }))}
                  <tr><th scope="row">Absent</th>{days.absent.map((v, i) => <td key={MONTHS[i]} className="num">{v ?? ''}</td>)}<td className="num grade">{days.totals.absent ?? ''}</td></tr>
                </tbody>
              </table>
            </div>
            <p className="hint">Class days are the same for the whole class.</p>
          </section>
          <section className="group">
            <h2>Teacher's comments</h2>
            {TERMS.map((t) => (
              <TextArea key={t} label={`Term ${t + 1}`} maxLength={400} value={data.comments[t]} onChange={(v) => edit((r) => { r.comments[t] = v })} />
            ))}
          </section>
          <section className="group">
            <h2>Transfer</h2>
            <div className="fields two">
              {text('admittedTo', 'Admitted to Grade', 'text', view.admittedTo)}
              {text('eligibleFor', 'Eligible for Admission to Grade', 'text', view.eligibleFor)}
              {text('admittedIn', 'Admitted in', 'text', view.admittedIn)}
              {text('transferDate', 'Date', 'date', view.transferDate)}
            </div>
            <p className="hint">These are filled in automatically. Type only if this learner needs different values.</p>
          </section>
          <section className="group">
            <Select label="Report font" value={state.reportFont}
              options={[['bookman', 'Bookman, like the Excel file'], ['arial', 'Arial, closer to the screenshot']]}
              onChange={(v) => update((s) => { s.reportFont = v as AppState['reportFont'] })} />
          </section>
        </div>
        <PdfPreview pages={pages} label={`Performance Report ${view.name}`} />
      </div>
    </>
  )
}
