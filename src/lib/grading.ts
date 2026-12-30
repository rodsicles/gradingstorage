import table from './transmutation.json'
import type { AppState, Learner, Score, Subject, SubjectPart, Term, TermSheet } from './types'
import { TERMS } from './types'

export const COLUMN_COUNT = 11
export const PASSING = 75

export interface ColumnGroup {
  label: string
  /** share of the whole term grade, in percent */
  weight: number
  columns: number[]
}

/** Same column order as the sample workbook: written, performance, summative 1, summative 2, term exam. */
export function columnGroups(subject: Subject): ColumnGroup[] {
  const { written, performance, exams } = subject.weights
  const examGroups = [
    { label: 'Summative 1', weight: exams * 0.3, columns: [8] },
    { label: 'Summative 2', weight: exams * 0.3, columns: [9] },
    { label: 'Term exam', weight: exams * 0.4, columns: [10] },
  ]
  if (subject.scheme === 'gmrc') {
    return [
      { label: 'Written: cognitive', weight: written * 0.5, columns: [0, 1] },
      { label: 'Written: affective', weight: written * 0.5, columns: [2, 3] },
      { label: 'Perf: cognitive', weight: performance * 0.2, columns: [4] },
      { label: 'Perf: affective', weight: performance * 0.2, columns: [5] },
      { label: 'Perf: behavioral', weight: performance * 0.6, columns: [6, 7] },
      ...examGroups,
    ]
  }
  return [
    { label: 'Written works', weight: written, columns: [0, 1, 2, 3, 4] },
    { label: 'Performance tasks', weight: performance, columns: [5, 6, 7] },
    ...examGroups,
  ].filter((g) => g.weight > 0)
}

export const formatPercent = (n: number) => `${Math.round(n * 10) / 10}%`

/** Excel-style ROUND (half away from zero), safe against floating point noise. */
export function round(value: number, digits = 0): number {
  const f = 10 ** digits
  return Math.round(value * f + 1e-7) / f
}

export function transmute(initial: number): number {
  const x = round(initial, 2)
  let grade = table[0][1]
  for (const [from, to] of table) {
    if (x < from) break
    grade = to
  }
  return grade
}

export type TermResult =
  | { status: 'empty' }
  | { status: 'hps' }
  | { status: 'check' }
  | { status: 'missing'; missing: number }
  | { status: 'ok'; initial: number | null; grade: number }

export const isBadScore = (score: Score, hps: Score) =>
  score !== null && (!Number.isFinite(score) || score < 0 || (hps !== null && hps > 0 && score > hps))

export function computeTerm(
  hps: Score[],
  scores: Score[] | undefined,
  groups: ColumnGroup[],
  useTable = true,
): TermResult {
  if (!scores || scores.every((s) => s === null)) return { status: 'empty' }
  const total = (g: ColumnGroup) => g.columns.reduce((t, c) => t + (hps[c] ?? 0), 0)
  if (groups.some((g) => total(g) <= 0)) return { status: 'hps' }

  const used = groups.flatMap((g) => g.columns).filter((c) => (hps[c] ?? 0) > 0)
  if (used.some((c) => isBadScore(scores[c] ?? null, hps[c]))) return { status: 'check' }
  const missing = used.filter((c) => scores[c] == null).length
  if (missing) return { status: 'missing', missing }

  const initial = groups.reduce((sum, g) => {
    const got = g.columns.reduce((t, c) => t + ((hps[c] ?? 0) > 0 ? (scores[c] ?? 0) : 0), 0)
    return sum + (got / total(g)) * g.weight
  }, 0)
  return { status: 'ok', initial, grade: useTable ? transmute(initial) : round(initial) }
}

/** Every score sheet of a subject: its parts, or the subject itself. */
export const sheetsOf = (subject: Subject): SubjectPart[] =>
  subject.parts.length ? subject.parts : [{ id: subject.id, name: subject.name, short: subject.short }]

export function sheetResult(
  state: AppState,
  subject: Subject,
  sheetId: string,
  learnerId: string,
  term: Term,
): TermResult {
  const sheet = state.sheets[sheetId]?.[term]
  if (!sheet) return { status: 'empty' }
  if (subject.mode === 'direct') {
    const grade = sheet.direct[learnerId] ?? null
    if (grade === null) return { status: 'empty' }
    if (grade < 0 || grade > 100 || !Number.isInteger(grade)) return { status: 'check' }
    return { status: 'ok', initial: null, grade }
  }
  return computeTerm(sheet.hps, sheet.scores[learnerId], columnGroups(subject), state.info.transmute)
}

export const gradeOf = (r: TermResult) => (r.status === 'ok' ? r.grade : null)

/** Rounded average, or null unless every value is present. */
export function average(values: Score[]): Score {
  if (!values.length || values.some((v) => v === null)) return null
  return round((values as number[]).reduce((a, b) => a + b, 0) / values.length)
}

export const partGrade = (s: AppState, subject: Subject, sheetId: string, learnerId: string, term: Term) =>
  gradeOf(sheetResult(s, subject, sheetId, learnerId, term))

export const termGrade = (s: AppState, subject: Subject, learnerId: string, term: Term): Score =>
  average(sheetsOf(subject).map((p) => partGrade(s, subject, p.id, learnerId, term)))

export const finalGrade = (s: AppState, subject: Subject, learnerId: string): Score =>
  average(TERMS.map((t) => termGrade(s, subject, learnerId, t)))

export const activeSubjects = (s: AppState) => s.subjects.filter((x) => x.active)
export const averagedSubjects = (s: AppState) => activeSubjects(s).filter((x) => x.inAverage)

/** Average of the subjects in use, so it follows whatever the teacher adds or removes. */
export const termAverage = (s: AppState, learnerId: string, term: Term): Score =>
  average(averagedSubjects(s).map((x) => termGrade(s, x, learnerId, term)))

export const generalAverage = (s: AppState, learnerId: string): Score =>
  average(averagedSubjects(s).map((x) => finalGrade(s, x, learnerId)))

/** Same as Excel RANK.AVG: ties share the average of their places. */
export function rankAverage(value: Score, all: Score[]): Score {
  if (value === null) return null
  const higher = all.filter((v) => v !== null && v > value).length
  const same = all.filter((v) => v === value).length
  return higher + (same + 1) / 2
}

export const remarks = (grade: Score) => (grade === null ? '' : grade >= PASSING ? 'Passed' : 'Failed')

export function descriptor(grade: Score): string {
  if (grade === null) return ''
  if (grade >= 90) return 'Advancing'
  if (grade >= 80) return 'Benchmarking'
  if (grade >= 75) return 'Connecting'
  if (grade >= 65) return 'Developing'
  return 'Emerging'
}

export const orderedLearners = (s: AppState): Learner[] => {
  const place = { M: 0, F: 1, '': 2 }
  return s.learners
    .filter((l) => l.name.trim())
    .sort((a, b) => place[a.sex] - place[b.sex] || a.name.localeCompare(b.name, 'en-PH'))
}

export function ageOn(birthdate: string, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthdate)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
  const before = today.getMonth() < mo || (today.getMonth() === mo && today.getDate() < d)
  return today.getFullYear() - y - (before ? 1 : 0)
}

export interface Progress {
  done: number
  total: number
  locked: boolean
  /** locked and still complete */
  final: boolean
}

export function sheetProgress(s: AppState, subject: Subject, sheetId: string, term: Term): Progress {
  const learners = orderedLearners(s)
  const done = learners.filter((l) => partGrade(s, subject, sheetId, l.id, term) !== null).length
  const locked = !!s.sheets[sheetId]?.[term]?.locked
  return { done, total: learners.length, locked, final: locked && done === learners.length && done > 0 }
}

export function subjectProgress(s: AppState, subject: Subject, term: Term): Progress {
  const all = sheetsOf(subject).map((p) => sheetProgress(s, subject, p.id, term))
  return {
    done: Math.min(...all.map((p) => p.done)),
    total: all[0].total,
    locked: all.every((p) => p.locked),
    final: all.every((p) => p.final),
  }
}

export const isTermFinal = (s: AppState, term: Term) => {
  const subjects = activeSubjects(s)
  return subjects.length > 0 && subjects.every((x) => subjectProgress(s, x, term).final)
}

export const subjectLocked = (s: AppState, subject: Subject) =>
  sheetsOf(subject).some((p) => s.sheets[p.id]?.some((t) => t.locked))

const hasScores = (t: TermSheet) =>
  Object.values(t.scores).some((row) => row.some((v) => v !== null)) ||
  Object.values(t.direct).some((v) => v !== null)

export const subjectHasScores = (s: AppState, subject: Subject) =>
  sheetsOf(subject).some((p) => s.sheets[p.id]?.some(hasScores))
