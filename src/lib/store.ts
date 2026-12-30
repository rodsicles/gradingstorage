import { useSyncExternalStore } from 'react'
import { emptyReport, newId } from './defaults'
import type { AppState, ReportData } from './types'

const KEY = 'deped-grading-system'

/** Every class the teacher handles — one per grade and section — kept side by side. */
export interface Workspace {
  version: 2
  active: string
  classes: Record<string, AppState>
}

export function isAppState(x: unknown): x is AppState {
  const s = x as AppState
  return (
    !!s && s.version === 1 && !!s.info && Array.isArray(s.learners) && Array.isArray(s.subjects) &&
    !!s.sheets && typeof s.sheets === 'object' && Array.isArray(s.classDays) && !!s.reports &&
    s.subjects.every((sub) =>
      !!sub.weights && Array.isArray(sub.parts) &&
      (sub.parts.length ? sub.parts : [sub]).every((p) => Array.isArray(s.sheets[p.id]) && s.sheets[p.id].length === 3))
  )
}

function load(): Workspace | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    const w = saved as Workspace
    if (w?.version === 2 && w.classes && typeof w.classes === 'object') {
      const ids = Object.keys(w.classes).filter((k) => isAppState(w.classes[k]))
      if (ids.length) {
        const active = ids.includes(w.active) ? w.active : ids[0]
        return { version: 2, active, classes: Object.fromEntries(ids.map((k) => [k, w.classes[k]])) }
      }
      return null
    }
    // A class saved before classes existed becomes the first tab.
    if (isAppState(saved)) {
      const id = newId()
      return { version: 2, active: id, classes: { [id]: saved } }
    }
    return null
  } catch {
    return null
  }
}

let workspace: Workspace | null = load()
let saveFailed = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

const activeState = () => (workspace ? workspace.classes[workspace.active] ?? null : null)

// Two open tabs would otherwise overwrite each other's scores.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  workspace = load()
  emit()
})

function persist() {
  try {
    if (workspace) localStorage.setItem(KEY, JSON.stringify(workspace))
    else localStorage.removeItem(KEY)
    saveFailed = false
  } catch {
    saveFailed = true
  }
  emit()
}

/** Adds a class and makes it the active tab. Returns its id. */
export function addClass(state: AppState): string {
  const id = newId()
  workspace = { version: 2, active: id, classes: { ...(workspace?.classes ?? {}), [id]: state } }
  persist()
  return id
}

export function removeActive() {
  if (!workspace) return
  const classes = { ...workspace.classes }
  delete classes[workspace.active]
  const ids = Object.keys(classes)
  workspace = ids.length ? { version: 2, active: ids[0], classes } : null
  persist()
}

export function switchClass(id: string) {
  if (!workspace || workspace.active === id || !workspace.classes[id]) return
  workspace = { ...workspace, active: id }
  persist()
}

export function update(change: (draft: AppState) => void) {
  const current = activeState()
  if (!workspace || !current) return
  const draft = structuredClone(current)
  change(draft)
  workspace = { ...workspace, classes: { ...workspace.classes, [workspace.active]: draft } }
  persist()
}

export const updateReport = (learnerId: string, change: (r: ReportData) => void) =>
  update((s) => change((s.reports[learnerId] ??= emptyReport())))

export const useAppState = () => useSyncExternalStore(subscribe, activeState)
export const useWorkspace = () => useSyncExternalStore(subscribe, () => workspace)
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed)
