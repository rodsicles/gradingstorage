import { MONTHS } from '../lib/defaults'
import { attendance, buildReport, letterhead } from '../lib/report'
import { remarks } from '../lib/grading'
import type { AppState, Learner, Score } from '../lib/types'
import type { PageContent } from './engine'
import { EMU, Layout, LOGOS } from './template'

const show = (v: Score) => (v === null ? '' : String(v))
const MONTH_COLUMNS = ['R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB']
const TEMPLATE_ROWS = 10

const longDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso
}

/** Learner's Performance Report, laid out like the "SF9 - GRADE 4-10" sheet. */
export function reportPage(state: AppState, learner: Learner): PageContent {
  const v = buildReport(state, learner)
  const l = new Layout('report', state.reportFont === 'arial' ? 'arial' : undefined)
  const line = { h: 'center' }

  // Left panel
  const top = letterhead(state)
  l.put('B4', 'Republic of the Philippines')
  l.put('B6:K6', top.region, line)
  l.put('B8', top.division)
  l.put('B9', top.district)
  l.put('B12', top.school)
  l.put('B15', top.year)
  l.put('C17', v.name)
  l.put('I17', v.age)
  l.put('K17', v.sex)
  l.put('C18', v.lrn)
  l.put('I18', v.grade)
  l.put('K18', v.section)
  l.put('B19:C19', 'Track (SHS only):', { pad: 1 })
  l.put('D19:E19', v.track)
  l.put('B27', v.schoolHead)
  l.put('H27', v.adviser)

  const seal = l.rect('A4')
  const school = l.rect('J4')
  l.pictures = [
    { src: LOGOS.seal, x: seal.x + 251732 / EMU, y: seal.y, w: 103.5, h: 103.5 },
    { src: state.info.schoolLogo || LOGOS.school, x: school.x + 403412 / EMU, y: l.rect('J3').y + 9.2, w: 110.7, h: 110.3 },
  ]

  // Learning areas: ten rows as in the template, more only when the teacher added subjects
  l.clear('B32:K41')
  const area = l.rect('B32:K41')
  const height = (area.y2 - area.y) / Math.max(TEMPLATE_ROWS, v.rows.length)
  const cols = ['B1:E1', 'F1', 'G1', 'H1', 'I1', 'J1:K1'].map((r) => {
    const { x, x2 } = l.rect(r.replaceAll('1', '32'))
    return [x, x2 - x] as const
  })
  for (let i = 0; i < Math.max(TEMPLATE_ROWS, v.rows.length); i++) {
    const row = v.rows[i]
    const texts = row ? [row.label, ...row.grades.map(show), show(row.final), row.remarks] : Array<string>(6).fill('')
    texts.forEach((text, c) => l.cell(cols[c][0], area.y + i * height, cols[c][1], height, text, {
      font: 'bookman', size: row?.part && c === 0 ? 11 : 12, italic: row?.part && c === 0, h: c === 0 ? 'left' : 'center',
    }))
  }
  l.put('I42', show(v.generalAverage), { bold: true })
  l.put('J42', remarks(v.generalAverage), { v: 'center' })

  // Right panel. Our Bookman is a little wider than Excel's, so the longest labels are fitted to their space.
  l.put('Q34:AC34', 'This is to certify that the above-named learner has satisfactorily completed the requirements')
  l.put('Q38:T38', 'Eligible for Admission to Grade:')
  const days = attendance(state, v.data)
  const rows: [number, Score[], Score][] = [
    [5, state.classDays, days.totals.days], [7, v.data.present, days.totals.present], [9, days.absent, days.totals.absent],
  ]
  for (const [r, values, total] of rows) {
    MONTHS.forEach((_, i) => l.put(`${MONTH_COLUMNS[i]}${r}`, show(values[i])))
    l.put(`AC${r}`, show(total), { h: 'center', v: 'center' })
  }
  ;['Q15:AC18', 'Q19:AC22', 'Q23:AC26'].forEach((range, i) => {
    const r = l.rect(range)
    l.box({
      x: r.x + 57, y: r.y + 2, w: r.x2 - r.x - 61, h_: r.y2 - r.y - 4, text: v.data.comments[i],
      font: 'arial', size: 11, wrap: true, fit: true, v: 'top',
    })
  })
  l.put('S37:T37', v.admittedTo, line)
  l.put('U38:W38', v.eligibleFor, line)
  l.put('X40', v.adviser)
  l.put('Q41', v.schoolHead)
  l.put('R46:W46', v.admittedIn, line)
  l.put('Y46:AB46', longDate(v.transferDate), line)
  l.put('Q49', v.schoolHead)
  return l.page()
}
