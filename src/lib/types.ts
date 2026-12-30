export type Term = 0 | 1 | 2
export const TERMS: Term[] = [0, 1, 2]
export type Sex = 'M' | 'F' | ''

export interface Learner {
  id: string
  name: string
  lrn: string
  birthdate: string
  sex: Sex
}

export interface Weights {
  written: number
  performance: number
  exams: number
}

export interface SubjectPart {
  id: string
  name: string
  short: string
}

export interface Subject {
  id: string
  name: string
  short: string
  weights: Weights
  /** gmrc splits written and performance into cognitive, affective and behavioral */
  scheme: 'standard' | 'gmrc'
  /** record: computed from scores. direct: the term grade is typed in. */
  mode: 'record' | 'direct'
  active: boolean
  inAverage: boolean
  /** e.g. MAPEH = Music and Arts + PE and Health. The subject grade is the average of its parts. */
  parts: SubjectPart[]
}

export type Score = number | null

export interface TermSheet {
  hps: Score[]
  scores: Record<string, Score[]>
  direct: Record<string, Score>
  locked: boolean
}

export interface ClassInfo {
  region: string
  division: string
  district: string
  schoolId: string
  schoolName: string
  schoolHead: string
  adviser: string
  schoolYear: string
  grade: string
  section: string
  transmute: boolean
  schoolLogo: string
}

export interface ReportOverrides {
  name?: string
  lrn?: string
  age?: string
  sex?: string
  grade?: string
  section?: string
  track?: string
  schoolHead?: string
  adviser?: string
}

export interface ReportData {
  overrides: ReportOverrides
  terms: boolean[] | null
  comments: string[]
  present: Score[]
  admittedTo: string
  eligibleFor: string
  admittedIn: string
  transferDate: string
}

export interface AppState {
  version: 1
  info: ClassInfo
  learners: Learner[]
  subjects: Subject[]
  sheets: Record<string, TermSheet[]>
  classDays: Score[]
  reports: Record<string, ReportData>
  reportFont: 'bookman' | 'arial'
}
