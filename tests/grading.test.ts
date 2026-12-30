import { describe, expect, it } from 'vitest'
import expected from './fixtures/sample-expected.json'
import { newClass, sampleClass } from '../src/lib/defaults'
import {
  average, columnGroups, computeTerm, descriptor, finalGrade, generalAverage, partGrade, rankAverage,
  sheetResult, termAverage, termGrade, transmute,
} from '../src/lib/grading'
import { parseLearners } from '../src/lib/paste'
import { TERMS } from '../src/lib/types'

const state = sampleClass()
const source = { filipino: 'Filipino', english: 'English', math: 'Math', science: 'Science', ap: 'AP', gmrc: 'GMRC', epp: 'EPP', mapeh: 'MAPEH' } as const

describe('matches the sample workbook', () => {
  for (const [id, sheet] of Object.entries(source)) {
    it(sheet, () => {
      const subject = state.subjects.find((s) => s.id === id)!
      state.learners.forEach((l, i) => {
        const want = expected.expect[sheet][i]
        TERMS.forEach((t) => {
          expect(termGrade(state, subject, l.id, t)).toBe(want.grades[t])
          const r = sheetResult(state, subject, subject.parts[0]?.id ?? id, l.id, t)
          expect(r.status === 'ok' && r.initial).toBeCloseTo(want.initial[t], 8)
        })
        expect(finalGrade(state, subject, l.id)).toBe(want.grades[3])
      })
    })
  }
  it('general average and descriptor', () => {
    const ga = state.learners.map((l) => generalAverage(state, l.id))
    expect(ga).toEqual(expected.ga)
    expect(ga.map(descriptor)).toEqual(expected.desc)
  })
})

describe('rules', () => {
  const groups = columnGroups(state.subjects[0])
  const hps = [20, null, null, null, null, 20, null, null, 20, 20, 40]
  const row = [20, null, null, null, null, 20, null, null, 20, 20, 40]
  it('transmutes the edges', () => {
    expect([0, 4.67, 4.68, 69.99, 69.995, 70, 99.49, 99.5, 100].map(transmute)).toEqual([60, 60, 61, 74, 75, 75, 99, 100, 100])
  })
  it('treats a blank as missing, not zero', () => {
    expect(computeTerm(hps, row.with(0, null), groups)).toEqual({ status: 'missing', missing: 1 })
    expect(computeTerm(hps, row.with(0, 0), groups)).toMatchObject({ status: 'ok', initial: 80 })
  })
  it('refuses scores over the HPS and groups with no HPS', () => {
    expect(computeTerm(hps, row.with(0, 21), groups).status).toBe('check')
    expect(computeTerm(hps.with(8, null), row, groups).status).toBe('hps')
  })
  it('rounds the zero-based grade when there is no table', () => {
    expect(computeTerm(hps, row.with(0, 0), groups, false)).toMatchObject({ grade: 80 })
  })
  it('ranks ties like RANK.AVG', () => {
    const all = [90, 90, 85, null, 80]
    expect(all.map((v) => rankAverage(v, all))).toEqual([1.5, 1.5, 3, null, 4])
  })
  it('average follows the subjects in use', () => {
    const s = sampleClass()
    s.subjects = s.subjects.filter((x) => x.id === 'filipino' || x.id === 'science')
    const id = s.learners[0].id
    expect(termAverage(s, id, 0)).toBe(average([98, 97]))
    s.subjects[1].inAverage = false
    expect(termAverage(s, id, 0)).toBe(98)
  })
  it('MAPEH is the average of its two parts, typed or computed', () => {
    const s = newClass()
    const mapeh = s.subjects.find((x) => x.id === 'mapeh')!
    mapeh.mode = 'direct'
    s.sheets['mapeh-ma'][0].direct.a = 82
    expect(termGrade(s, mapeh, 'a', 0)).toBeNull()
    s.sheets['mapeh-peh'][0].direct.a = 85
    expect(termGrade(s, mapeh, 'a', 0)).toBe(84)
    expect(partGrade(s, mapeh, 'mapeh-ma', 'a', 0)).toBe(82)
  })
  it('reads learners pasted from Excel', () => {
    expect(parseLearners('1\tDela Cruz, Ana\t123456789012\t5/9/2016\tF\nSantos, Ben\n')).toMatchObject([
      { name: 'Dela Cruz, Ana', lrn: '123456789012', birthdate: '2016-05-09', sex: 'F' },
      { name: 'Santos, Ben', lrn: '', sex: '' },
    ])
  })
})
