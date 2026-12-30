import { newId } from './defaults'
import type { Learner, Sex } from './types'

/** Rows and columns copied from Excel or Google Sheets. */
export const parseTable = (text: string): string[][] =>
  text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((line) => line.split('\t').map((c) => c.trim()))

function toIsoDate(text: string): string {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : []
  if (!y || Number(m) > 12 || Number(d) > 31) return ''
  return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`
}

/** Finds name, LRN, birthdate and sex in each row, in any column order. */
export function parseLearners(text: string): Learner[] {
  return parseTable(text).flatMap((cells) => {
    const learner: Learner = { id: newId(), name: '', lrn: '', birthdate: '', sex: '' }
    for (const cell of cells) {
      if (/^\d{12}$/.test(cell)) learner.lrn = cell
      else if (/^(m|f|male|female)$/i.test(cell)) learner.sex = cell[0].toUpperCase() as Sex
      else if (toIsoDate(cell)) learner.birthdate = toIsoDate(cell)
      else if (/\p{L}{2}/u.test(cell) && !learner.name) learner.name = cell
    }
    return learner.name ? [learner] : []
  })
}

export function parseScore(text: string): number | null | undefined {
  const t = text.trim()
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}
