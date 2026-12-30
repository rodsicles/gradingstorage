import { emptyReport, REGIONS } from './defaults'
import {
  activeSubjects, ageOn, average, averagedSubjects, isTermFinal, partGrade, remarks, sheetsOf, subjectProgress, termGrade,
} from './grading'
import type { AppState, Learner, ReportData, Score } from './types'
import { TERMS } from './types'

export interface ReportRow {
  label: string
  part: boolean
  grades: Score[]
  final: Score
  remarks: string
}

export interface ReportView {
  name: string; lrn: string; age: string; sex: string; grade: string; section: string; track: string
  schoolHead: string; adviser: string
  terms: boolean[]
  rows: ReportRow[]
  generalAverage: Score
  /** Transfer fields with the automatic values filled in when the report has none. */
  admittedTo: string
  eligibleFor: string
  admittedIn: string
  transferDate: string
  data: ReportData
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const title = (s: string) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())

/** The letterhead lines as they are written on the report. */
export function letterhead(state: AppState) {
  const { region, division, district, schoolName, schoolYear } = state.info
  return {
    region: REGIONS[region] ? `${region} - ${REGIONS[region]}` : region,
    division: division && `Division of ${title(division)}`,
    district: district && `${title(district)} District`,
    school: schoolName,
    year: `School Year ${schoolYear}`,
  }
}

/** Class data first, then whatever the teacher changed for this one report. */
export function buildReport(state: AppState, learner: Learner): ReportView {
  const data = state.reports[learner.id] ?? emptyReport()
  const { info } = state
  const terms = data.terms ?? TERMS.map((t) => isTermFinal(state, t))
  const pick = (v: (t: 0 | 1 | 2) => Score) => TERMS.map((t) => (terms[t] ? v(t) : null))

  const rows = activeSubjects(state).flatMap<ReportRow>((s) => {
    const grades = pick((t) => termGrade(state, s, learner.id, t))
    const final = average(grades)
    const main = { label: s.name, part: false, grades, final, remarks: remarks(final) }
    if (!s.parts.length) return [main]
    return [main, ...sheetsOf(s).map((p) => {
      const g = pick((t) => partGrade(state, s, p.id, learner.id, t))
      const f = average(g)
      return { label: p.name, part: true, grades: g, final: f, remarks: remarks(f) }
    })]
  })
  const finals = averagedSubjects(state).map((s) => average(pick((t) => termGrade(state, s, learner.id, t))))

  const view = {
    name: learner.name, lrn: learner.lrn, age: String(ageOn(learner.birthdate) ?? ''), sex: learner.sex,
    grade: info.grade, section: info.section, track: '', schoolHead: info.schoolHead, adviser: info.adviser,
    ...data.overrides, terms, rows, generalAverage: average(finals), data,
  }
  const grade = view.grade.trim()
  const next = Number(grade)
  return {
    ...view,
    admittedTo: data.admittedTo.trim() || (grade ? `Grade ${grade}` : ''),
    eligibleFor: data.eligibleFor.trim() || (Number.isFinite(next) && next > 0 ? `Grade ${next + 1}` : ''),
    admittedIn: data.admittedIn.trim() || info.schoolName,
    transferDate: data.transferDate || today(),
  }
}

export function attendance(state: AppState, data: ReportData) {
  const absent = state.classDays.map((d, i) => (d === null || data.present[i] === null ? null : Math.max(d - data.present[i], 0)))
  const total = (a: Score[]) => (a.some((v) => v !== null) ? a.reduce<number>((t, v) => t + (v ?? 0), 0) : null)
  return {
    absent, totals: { days: total(state.classDays), present: total(data.present), absent: total(absent) },
    tooMany: data.present.some((p, i) => p !== null && state.classDays[i] !== null && p > state.classDays[i]!),
  }
}

/** What still has to be filled in before the report may be exported. */
export function reportProblems(state: AppState, view: ReportView): string[] {
  const required: [keyof ReportView, string][] = [
    ['name', 'Name'], ['age', 'Age'], ['sex', 'Sex'], ['grade', 'Grade'], ['section', 'Section'],
    ['schoolHead', 'School Head'], ['adviser', 'Adviser'],
  ]
  const out = required.filter(([k]) => !String(view[k]).trim()).map(([, label]) => `Missing ${label}`)
  if (!view.terms.some(Boolean)) out.push('Select at least one term')
  TERMS.forEach((t) => {
    if (!view.terms[t] || isTermFinal(state, t)) return
    const pending = activeSubjects(state).filter((s) => !subjectProgress(state, s, t).final).map((s) => s.short || s.name)
    out.push(`Term ${t + 1} is not finalized yet${pending.length ? ` — pending: ${pending.join(', ')}` : ''}`)
  })
  if (attendance(state, view.data).tooMany) out.push('Days present exceeds class days')
  return out
}
