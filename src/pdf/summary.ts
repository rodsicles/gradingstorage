import {
  activeSubjects, ageOn, columnGroups, formatPercent, generalAverage, orderedLearners, partGrade, rankAverage,
  sheetResult, sheetsOf, termAverage,
} from '../lib/grading'
import { TERM_NAMES } from '../lib/defaults'
import type { AppState, Learner, Score, Subject, SubjectPart, Term } from '../lib/types'
import { TERMS } from '../lib/types'
import type { PageContent } from './engine'
import { A4 } from './paper'
import { EMU, Layout, LOGOS } from './template'

const show = (v: Score | undefined) => (v == null ? '' : String(v))
const GRAY = 'CCCCCC'
const TINT = 'F3F3F3'
const PLAIN_ROW = 15
const SECTION_ROW = 16.2

type Row = { section: string } | { learner: Learner; no: number }

function rowsOf(state: AppState): Row[] {
  const learners = orderedLearners(state)
  const part = (sex: string, section: string): Row[] => {
    const list = learners.filter((l) => l.sex === sex)
    return list.length ? [{ section }, ...list.map((learner, i) => ({ learner, no: i + 1 }))] : []
  }
  return [...part('M', 'MALE'), ...part('F', 'FEMALE'), ...part('', 'NO SEX INDICATED')]
}

/** Split into pages so the text keeps its size; every page repeats the header. */
function paginate(rows: Row[], width: number, header: number): Row[][] {
  const scale = (A4.width - 52) / width
  const room = (A4.height - 60) / scale - header
  const pages: Row[][] = [[]]
  let used = 0
  rows.forEach((row, i) => {
    const h = 'section' in row ? SECTION_ROW : PLAIN_ROW
    const needed = 'section' in row && rows[i + 1] ? h + PLAIN_ROW : h
    if (used + needed > room && pages.at(-1)!.length) {
      pages.push([])
      used = 0
    }
    pages.at(-1)!.push(row)
    used += h
  })
  return pages
}

function finish(pages: PageContent[]): PageContent[] {
  return pages.map((p, i) => ({ ...p, valign: 'top', footer: pages.length > 1 ? `Page ${i + 1} of ${pages.length}` : undefined }))
}

const slashDate = (iso: string) => iso.replace(/^(\d+)-(\d+)-(\d+)$/, '$2/$3/$1')

export function termSummaryPages(state: AppState, term: Term): PageContent[] {
  const { info } = state
  const averages = new Map(orderedLearners(state).map((l) => [l.id, termAverage(state, l.id, term)]))
  const all = [...averages.values()]
  const subjects = activeSubjects(state)
  const columns = subjects.flatMap((s) => sheetsOf(s).map((p) => ({ s, p })))
  const base = new Layout('summary')
  const HEADER = base.rect('A13').y2

  const pages = paginate(rowsOf(state), base.width, HEADER).map((rows) => {
    const l = new Layout('summary')
    l.clear('B14:U14')
    l.put('A1', `CLASS SUMMARY - ${['FIRST', 'TERM 2', 'TERM 3'][term]}`)
    l.put('B9', `${['FIRST', 'SECOND', 'THIRD'][term]} TERM`)
    l.put('E5', info.region)
    l.put('K5', info.division)
    l.put('E6', info.schoolName)
    l.put('K6', info.schoolId)
    l.put('T6', info.schoolYear)
    l.put('G9', info.grade)
    l.put('G10', info.section)
    l.put('N9', info.adviser)
    l.pictures = [
      { src: LOGOS.seal, x: l.rect('B1').x + 49531 / EMU, y: 125731 / EMU, w: 69.9, h: 69.9 },
      { src: LOGOS.deped, x: l.rect('T1').x + 304800 / EMU, y: l.rect('T2').y + 22860 / EMU, w: 109.4, h: 55.8 },
    ]

    // Learning-area columns share the width of K to S, whatever subjects are in use.
    const area = l.rect('K12:S13')
    l.clear('K12:S13')
    const w = (area.x2 - area.x) / Math.max(columns.length, 1)
    const mid = l.rect('K12').y2
    const head = { size: 10, bold: true, wrap: true }
    subjects.forEach((s) => {
      const from = columns.findIndex((c) => c.s === s)
      const x = area.x + from * w
      if (!s.parts.length) return l.cell(x, area.y, w, area.y2 - area.y, s.short || s.name, head)
      l.cell(x, area.y, w * s.parts.length, mid - area.y, s.short || s.name, head)
      s.parts.forEach((p, i) => l.cell(x + i * w, mid, w, area.y2 - mid, p.short || p.name, head))
    })

    const at = (range: string) => {
      const r = l.rect(range)
      return [r.x, r.x2 - r.x] as const
    }
    const [B, C, F, H, I, J, T, U, full] = ['B1', 'C1:E1', 'F1:G1', 'H1', 'I1', 'J1', 'T1', 'U1', 'B1:U1'].map(at)
    let y = HEADER
    for (const row of rows) {
      if ('section' in row) {
        l.cell(full[0], y, full[1], SECTION_ROW, row.section, { size: 12, bold: true, h: 'left', fill: GRAY }, 1.5)
        y += SECTION_ROW
        continue
      }
      const { learner, no } = row
      const put = ([x, width]: readonly [number, number], text: string, style = {}) =>
        l.cell(x, y, width, PLAIN_ROW, text, { size: 11, ...style })
      const grade = averages.get(learner.id) ?? null
      put(B, String(no), { size: 10, bold: true, fill: TINT })
      put(C, learner.name, { h: 'left', fill: TINT })
      put(F, learner.lrn, { fill: TINT })
      put(H, slashDate(learner.birthdate), { fill: TINT })
      put(I, show(ageOn(learner.birthdate)), { fill: TINT })
      put(J, learner.sex)
      columns.forEach(({ s, p }, i) => put([area.x + i * w, w], show(partGrade(state, s, p.id, learner.id, term))))
      put(T, show(grade), { bold: true, fill: TINT })
      put(U, show(rankAverage(grade, all)), { bold: true, fill: TINT })
      y += PLAIN_ROW
    }
    outline(l, full[0], full[0] + full[1], l.rect('B8').y, y)
    return l.page(y)
  })
  return finish(pages)
}

function outline(l: Layout, x1: number, x2: number, y1: number, y2: number) {
  l.line(x1, y1, x1, y2, 1.5)
  l.line(x2, y1, x2, y2, 1.5)
  l.line(x1, y2, x2, y2, 1.5)
}

export function finalGradesPages(state: AppState): PageContent[] {
  const { info } = state
  const averages = new Map(orderedLearners(state).map((l) => [l.id, generalAverage(state, l.id)]))
  const all = [...averages.values()]
  const base = new Layout('final')
  const HEADER = base.rect('A13').y2

  const pages = paginate(rowsOf(state), base.width, HEADER).map((rows) => {
    const l = new Layout('final')
    l.clear('B14:T14')
    l.put('E6', info.region)
    l.put('L6', info.division)
    l.put('E7', info.schoolName)
    l.put('L7', info.schoolId)
    l.put('R7', info.schoolYear)
    l.put('H10', info.grade)
    l.put('H11', info.section)
    l.put('P10', info.adviser)
    l.pictures = [
      { src: LOGOS.seal, x: 243840 / EMU, y: 60960 / EMU, w: 69.9, h: 69.9 },
      { src: LOGOS.deped, x: l.width - 109.4 - 4, y: 144780 / EMU, w: 109.4, h: 55.8 },
    ]
    const at = (range: string) => {
      const r = l.rect(range)
      return [r.x, r.x2 - r.x] as const
    }
    const [B, C, F, J, M, P, S, full] = ['B1', 'C1:E1', 'F1:I1', 'J1:L1', 'M1:O1', 'P1:R1', 'S1:T1', 'B1:T1'].map(at)
    let y = HEADER
    for (const row of rows) {
      if ('section' in row) {
        l.cell(full[0], y, full[1], SECTION_ROW, row.section, { size: 12, bold: true, h: 'left', fill: GRAY }, 1.5)
        y += SECTION_ROW
        continue
      }
      const { learner, no } = row
      const put = ([x, width]: readonly [number, number], text: string, style = {}) =>
        l.cell(x, y, width, PLAIN_ROW, text, { size: 12, ...style })
      const grade = averages.get(learner.id) ?? null
      put(B, String(no))
      put(C, learner.name, { h: 'left' })
      ;[F, J, M].forEach((col, t) => put(col, show(termAverage(state, learner.id, t as Term))))
      put(P, show(grade), { bold: true })
      put(S, show(rankAverage(grade, all)), { bold: true })
      y += PLAIN_ROW
    }
    outline(l, full[0], full[0] + full[1], l.rect('B9').y, y)
    return l.page(y)
  })
  return finish(pages)
}

/** One subject and one term of the class record, in the column order of the sample workbook. */
export function classRecordPages(state: AppState, subject: Subject, part: SubjectPart, term: Term): PageContent[] {
  const { info } = state
  const sheet = state.sheets[part.id][term]
  const direct = subject.mode === 'direct'
  const groups = direct ? [] : columnGroups(subject)
  const NAME = 210, NO = 28, COL = 44, TOTAL = 62
  const scoreCols = groups.flatMap((g) => g.columns)
  const width = Math.max(NO + NAME + scoreCols.length * COL + (direct ? 1 : 2) * TOTAL, 720)
  const HEADER = direct ? 118 : 134
  const title = part.id === subject.id ? subject.name : `${subject.name}: ${part.name}`

  const pages = paginate(rowsOf(state), width, HEADER).map((rows) => {
    const l = new Layout('summary')
    l.clearAll()
    const text = (x: number, y: number, w: number, value: string, style = {}) =>
      l.box({ x, y, w, h_: 16, text: value, size: 11, v: 'center', fit: true, ...style })
    text(0, 0, width, `CLASS RECORD - ${TERM_NAMES[term].toUpperCase()}`, { size: 18, bold: true, h: 'center' })
    text(0, 24, width, title, { size: 13, h: 'center' })
    text(0, 46, width / 2, info.schoolName)
    text(0, 61, width / 2, `Grade ${info.grade} - ${info.section}`)
    text(width / 2, 46, width / 2, `School Year ${info.schoolYear}`, { h: 'right' })
    text(width / 2, 61, width / 2, `Adviser: ${info.adviser}`, { h: 'right' })
    let y = 84
    const head = { size: 9, bold: true, wrap: true, fill: TINT }
    l.cell(0, y, NO, 34, 'No.', head)
    l.cell(NO, y, NAME, 34, "LEARNERS' NAMES", head)
    let x = NO + NAME
    groups.forEach((g) => {
      l.cell(x, y, g.columns.length * COL, 34, `${g.label} ${formatPercent(g.weight)}`, head)
      x += g.columns.length * COL
    })
    if (!direct) l.cell(x, y, TOTAL, 34, 'Initial grade', head)
    l.cell(direct ? x : x + TOTAL, y, TOTAL, 34, 'Term grade', head)
    y += 34
    if (!direct) {
      l.cell(0, y, NO + NAME, 16, 'HPS (highest possible score)', { size: 10, h: 'left', fill: TINT })
      scoreCols.forEach((c, i) => l.cell(NO + NAME + i * COL, y, COL, 16, show(sheet.hps[c]), { size: 10, fill: TINT }))
      l.cell(x, y, TOTAL, 16, '', { fill: TINT })
      l.cell(x + TOTAL, y, TOTAL, 16, '', { fill: TINT })
      y += 16
    }
    const right = x + (direct ? 1 : 2) * TOTAL
    for (const row of rows) {
      if ('section' in row) {
        l.cell(0, y, right, SECTION_ROW, row.section, { size: 11, bold: true, h: 'left', fill: GRAY })
        y += SECTION_ROW
        continue
      }
      const r = sheetResult(state, subject, part.id, row.learner.id, term)
      l.cell(0, y, NO, PLAIN_ROW, String(row.no), { size: 10 })
      l.cell(NO, y, NAME, PLAIN_ROW, row.learner.name, { size: 11, h: 'left' })
      scoreCols.forEach((c, i) =>
        l.cell(NO + NAME + i * COL, y, COL, PLAIN_ROW, show(sheet.scores[row.learner.id]?.[c]), { size: 11 }))
      if (!direct) l.cell(x, y, TOTAL, PLAIN_ROW, r.status === 'ok' && r.initial !== null ? r.initial.toFixed(2) : '', { size: 11 })
      l.cell(right - TOTAL, y, TOTAL, PLAIN_ROW, r.status === 'ok' ? String(r.grade) : '', { size: 11, bold: true })
      y += PLAIN_ROW
    }
    return { ...l.page(y), width }
  })
  return finish(pages)
}

export const termsWithGrades = (state: AppState) =>
  TERMS.filter((t) => orderedLearners(state).some((l) => activeSubjects(state).some((s) =>
    sheetsOf(s).some((p) => partGrade(state, s, p.id, l.id, t) !== null))))
