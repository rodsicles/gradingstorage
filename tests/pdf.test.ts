import { readFileSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { beforeAll, expect, it } from 'vitest'
import { emptyReport, sampleClass } from '../src/lib/defaults'
import { buildReport, reportProblems } from '../src/lib/report'
import { renderPdf } from '../src/pdf/engine'
import { reportPage } from '../src/pdf/report'
import { classRecordPages, finalGradesPages, termSummaryPages } from '../src/pdf/summary'

beforeAll(() => {
  globalThis.fetch = (async (path: string) => new Response(readFileSync(`public${path}`))) as unknown as typeof fetch
})

const texts = (p: { boxes: { text?: string }[] }) => p.boxes.map((b) => b.text).filter(Boolean)

it('every document is A4 landscape', async () => {
  const s = sampleClass()
  const gmrc = s.subjects.find((x) => x.id === 'gmrc')!
  for (const pages of [[reportPage(s, s.learners[0])], termSummaryPages(s, 0), finalGradesPages(s), classRecordPages(s, gmrc, gmrc, 0)]) {
    const doc = await PDFDocument.load(await renderPdf(pages, 'test'))
    expect(doc.getPageCount()).toBe(1)
    const { width, height } = doc.getPage(0).getSize()
    expect([Math.round(width), Math.round(height)]).toEqual([842, 595])
  }
})

it('a big class continues on the next page with nobody lost', () => {
  const s = sampleClass()
  for (let i = 0; i < 52; i++) s.learners.push({ id: `x${i}`, name: `Extra ${i}`, lrn: '', birthdate: '', sex: i % 2 ? 'M' : 'F' })
  for (const pages of [termSummaryPages(s, 0), finalGradesPages(s)]) {
    expect(pages.length).toBeGreaterThan(1)
    const all = pages.flatMap(texts)
    s.learners.forEach((l) => expect(all.filter((t) => t === l.name)).toHaveLength(1))
  }
})

it('the report shows only the chosen terms, and edits stay in that report', () => {
  const s = sampleClass()
  const [a, b] = s.learners
  s.reports[a.id] = { ...emptyReport(), terms: [true, false, false], overrides: { age: '12' } }
  const view = buildReport(s, a)
  expect(view.rows[0].grades).toEqual([98, null, null])
  expect([view.rows[0].final, view.generalAverage, view.age]).toEqual([null, null, '12'])
  expect(buildReport(s, b).age).not.toBe('12')
  expect(reportProblems(s, view)).toEqual(['Term 1 is not finalized yet — pending: Filipino, English, Mathematics, Science, AP, GMRC/VE, EPP/TLE, MAPEH'])

  Object.values(s.sheets).flat().forEach((t) => { t.locked = true })
  expect(buildReport(s, b).terms).toEqual([true, true, true])
  expect(buildReport(s, b).generalAverage).toBe(86)
  expect(reportProblems(s, buildReport(s, b))).toEqual([])
})
