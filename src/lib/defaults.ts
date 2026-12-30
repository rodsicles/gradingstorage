import sample from './sample.json'
import type { AppState, ClassInfo, Learner, ReportData, Score, Sex, Subject, TermSheet, Weights } from './types'
import { COLUMN_COUNT } from './grading'

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const MONTHS = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr']
export const TERM_NAMES = ['Term 1', 'Term 2', 'Term 3']
export const SCHOOL_YEARS = ['2026-2027', '2027-2028', '2028-2029', '2029-2030']
export const GRADES = ['2', '3', '4', '5', '6']

export const REGIONS: Record<string, string> = {
  NCR: 'National Capital Region', CAR: 'Cordillera Administrative Region', 'Region I': 'Ilocos Region',
  'Region II': 'Cagayan Valley', 'Region III': 'Central Luzon', 'Region IV-A': 'CALABARZON', MIMAROPA: '',
  'Region V': 'Bicol Region', 'Region VI': 'Western Visayas', NIR: 'Negros Island Region',
  'Region VII': 'Central Visayas', 'Region VIII': 'Eastern Visayas', 'Region IX': 'Zamboanga Peninsula',
  'Region X': 'Northern Mindanao', 'Region XI': 'Davao Region', 'Region XII': 'SOCCSKSARGEN', CARAGA: '', BARMM: '',
}

const CORE: Weights = { written: 20, performance: 50, exams: 30 }
const SKILLS: Weights = { written: 20, performance: 60, exams: 20 }

export const makeSubject = (patch: Partial<Subject> = {}): Subject => ({
  id: newId(), name: '', short: '', weights: { ...CORE }, scheme: 'standard', mode: 'record',
  active: true, inAverage: true, parts: [], ...patch,
})

export const defaultSubjects = (): Subject[] => [
  makeSubject({ id: 'filipino', name: 'Filipino', short: 'Filipino' }),
  makeSubject({ id: 'english', name: 'English', short: 'English' }),
  makeSubject({ id: 'math', name: 'Mathematics', short: 'Mathematics' }),
  makeSubject({ id: 'science', name: 'Science', short: 'Science' }),
  makeSubject({ id: 'ap', name: 'Araling Panlipunan (AP)', short: 'AP' }),
  makeSubject({ id: 'gmrc', name: 'GMRC / Values Education', short: 'GMRC/VE', scheme: 'gmrc' }),
  makeSubject({ id: 'epp', name: 'EPP/TLE', short: 'EPP/TLE', weights: { ...SKILLS } }),
  makeSubject({
    id: 'mapeh', name: 'MAPEH', short: 'MAPEH', weights: { ...SKILLS },
    parts: [
      { id: 'mapeh-ma', name: 'Music and Arts', short: 'M A' },
      { id: 'mapeh-peh', name: 'Physical Education and Health', short: 'P E H' },
    ],
  }),
]

export const emptyTermSheet = (): TermSheet => ({
  hps: Array<Score>(COLUMN_COUNT).fill(null), scores: {}, direct: {}, locked: false,
})
export const emptySheets = () => [emptyTermSheet(), emptyTermSheet(), emptyTermSheet()]

export const emptyReport = (): ReportData => ({
  overrides: {}, terms: null, comments: ['', '', ''], present: Array<Score>(MONTHS.length).fill(null),
  admittedTo: '', eligibleFor: '', admittedIn: '', transferDate: '',
})

const baseInfo = (): ClassInfo => ({
  region: 'Region II', division: 'CAGAYAN', district: 'ALCALA EAST', schoolId: '102376',
  schoolName: 'SAN ESTEBAN ELEMENTARY SCHOOL', schoolHead: '', adviser: '', schoolYear: '2026-2027',
  grade: '5', section: 'A', transmute: true, schoolLogo: '',
})

const sheetsFor = (subjects: Subject[]) =>
  Object.fromEntries(
    subjects.flatMap((s) => (s.parts.length ? s.parts : [s])).map((p) => [p.id, emptySheets()]),
  )

export function newClass(): AppState {
  const subjects = defaultSubjects()
  return {
    version: 1, info: baseInfo(), learners: [], subjects, sheets: sheetsFor(subjects),
    classDays: Array<Score>(MONTHS.length).fill(null), reports: {}, reportFont: 'bookman',
  }
}

/** The made-up class and scores from the "Elementary Grade Computation - Sample" workbook. */
export function sampleClass(): AppState {
  const state = newClass()
  const sexes: Sex[] = ['F', 'M', 'F', 'M', 'F', 'M', 'F', 'M']
  state.info = { ...state.info, adviser: 'SAMPLE ADVISER', schoolHead: 'SAMPLE SCHOOL HEAD', section: 'SAMPLE' }
  state.learners = sample.names.map<Learner>((name, i) => ({
    id: `sample-${i + 1}`, name, lrn: `00000000000${i + 1}`,
    birthdate: `2016-0${i + 1}-1${i}`, sex: sexes[i],
  }))
  const source: Record<string, keyof typeof sample.sheets> = {
    filipino: 'Filipino', english: 'English', math: 'Math', science: 'Science', ap: 'AP', gmrc: 'GMRC',
    epp: 'EPP', 'mapeh-ma': 'MAPEH', 'mapeh-peh': 'MAPEH',
  }
  for (const [id, key] of Object.entries(source)) {
    state.sheets[id] = sample.sheets[key].map((t) => ({
      hps: [...t.hps], direct: {}, locked: false,
      scores: Object.fromEntries(t.rows.map((row, i) => [`sample-${i + 1}`, [...row]])),
    }))
  }
  state.classDays = [20, 20, 20, 20, 20, 20, 20, 18, 18, 20, 5]
  return state
}
