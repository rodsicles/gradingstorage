import { useRef, useState } from 'react'
import { ConfirmDialog, Dialog, Problems, Button, type Confirmation } from './components/ui'
import { ViewFinder } from './components/ViewFinder'
import { newClass, sampleClass } from './lib/defaults'
import { saveJson } from './lib/download'
import { activeSubjects, sheetsOf, subjectProgress } from './lib/grading'
import { href, parseTerm, useRoute } from './lib/router'
import { addClass, isAppState, removeActive, switchClass, useAppState, useSaveFailed, useWorkspace, type Workspace } from './lib/store'
import { TERMS, type AppState } from './lib/types'
import { ClassScreen } from './screens/ClassScreen'
import { RecordScreen } from './screens/RecordScreen'
import { ReportScreen } from './screens/ReportScreen'
import { SubjectsScreen } from './screens/SubjectsScreen'
import { SummaryScreen } from './screens/SummaryScreen'

export function App() {
  const state = useAppState()
  const workspace = useWorkspace()
  const route = useRoute()
  const saveFailed = useSaveFailed()
  return (
    <>
      {state && workspace ? (
        <div className="shell">
          <Sidebar state={state} route={route} />
          <main>
            {saveFailed && <p className="problem banner" role="alert">Browser storage is full. Make a backup before continuing.</p>}
            <ClassTabs workspace={workspace} />
            <Screen state={state} route={route} />
          </main>
        </div>
      ) : <Start />}
      <ViewFinder />
    </>
  )
}

function Screen({ state, route }: { state: AppState; route: string[] }) {
  const [page, a, b] = route
  if (page === 'subjects') return <SubjectsScreen state={state} />
  if (page === 'record') return <RecordScreen key={`${a}-${b}`} state={state} sheetId={a} term={parseTerm(b)} />
  if (page === 'summary') return <SummaryScreen state={state} view={a} />
  if (page === 'report') return <ReportScreen state={state} learnerId={a} />
  return <ClassScreen state={state} />
}

const classLabel = (s: AppState) => {
  const name = `Grade ${s.info.grade} ${s.info.section}`.replace(/\s+/g, ' ').trim()
  return name === 'Grade' ? 'Untitled class' : name
}

/** One tab per class — a teacher may handle several sections with different subjects. */
function ClassTabs({ workspace }: { workspace: Workspace }) {
  const [adding, setAdding] = useState(false)
  const restore = useRestore()
  return (
    <div className="class-tabs">
      <div className="tabs" role="tablist" aria-label="Classes">
        {Object.entries(workspace.classes).map(([id, s]) => (
          <a key={id} href={href('class')} data-vf role="tab" aria-current={id === workspace.active ? 'page' : undefined}
            title={[s.info.schoolName, `SY ${s.info.schoolYear}`].filter(Boolean).join(' · ')}
            onClick={() => switchClass(id)}>{classLabel(s)}</a>
        ))}
        <button type="button" data-vf onClick={() => setAdding(true)}>+ Class</button>
      </div>
      {adding && <AddClassDialog onClose={() => setAdding(false)} restoreOpen={restore.open} />}
      {restore.picker(false)}
      {restore.dialog}
      <Problems items={restore.error ? [restore.error] : []} />
    </div>
  )
}

function AddClassDialog({ onClose, restoreOpen }: { onClose: () => void; restoreOpen: () => void }) {
  const pick = (state: AppState, to: string) => {
    addClass(state)
    onClose()
    window.location.hash = to
  }
  return (
    <Dialog title="Add a class" onClose={onClose} footer={<Button onClick={onClose}>Cancel</Button>}>
      <p className="note">Each class has its own learners, subjects and scores — use one tab per section. Turn off the subjects a section does not use in Subjects.</p>
      <div className="fields">
        <Button variant="solid" onClick={() => pick(newClass(), href('class'))}>New class</Button>
        <Button onClick={() => pick(sampleClass(), href('subjects'))}>Sample class</Button>
        <Button onClick={() => { onClose(); restoreOpen() }}>Restore a backup</Button>
      </div>
    </Dialog>
  )
}

function useRestore() {
  const input = useRef<HTMLInputElement>(null)
  const [ask, setAsk] = useState<Confirmation | null>(null)
  const [error, setError] = useState('')
  const read = async (file: File | undefined, confirm: boolean) => {
    if (!file) return
    try {
      const data: unknown = JSON.parse(await file.text())
      if (!isAppState(data)) throw new Error('not a backup')
      setError('')
      if (confirm) setAsk({ title: 'Open this backup?', body: 'The backup will be added as a new class.', action: 'Open', run: () => addClass(data) })
      else addClass(data)
    } catch {
      setError('This is not a backup file from this system.')
    }
  }
  const picker = (confirm: boolean) => (
    <input ref={input} type="file" accept="application/json,.json" hidden
      onChange={(e) => { void read(e.target.files?.[0], confirm); e.target.value = '' }} />
  )
  return { open: () => input.current?.click(), picker, error, dialog: <ConfirmDialog ask={ask} onClose={() => setAsk(null)} /> }
}

function Start() {
  const restore = useRestore()
  const begin = (state: AppState, to: string) => {
    addClass(state)
    window.location.hash = to
  }
  return (
    <main className="start">
      <h1>Grade Computation System</h1>
      <p className="note">Learning performance reports for DepEd classes. Enter the scores, the grades are computed automatically, then export to A4.</p>
      <div className="start-list">
        <button type="button" data-vf onClick={() => begin(newClass(), href('class'))}>
          <span>Create a class</span><small>Comes with ready-made subjects and weights</small>
        </button>
        <button type="button" data-vf onClick={() => begin(sampleClass(), href('subjects'))}>
          <span>Open the sample</span><small>8 sample learners with scores, for testing</small>
        </button>
        <button type="button" data-vf onClick={restore.open}>
          <span>Restore a backup</span><small>From another computer or browser</small>
        </button>
      </div>
      <Problems items={restore.error ? [restore.error] : []} />
      {restore.picker(false)}
    </main>
  )
}

function Sidebar({ state, route }: { state: AppState; route: string[] }) {
  const restore = useRestore()
  const [ask, setAsk] = useState<Confirmation | null>(null)
  const page = route[0] || 'class'
  const { info } = state
  const backup = () => saveJson(state, `Backup Grade ${info.grade} ${info.section} ${new Date().toISOString().slice(0, 10)}`)
  const link = (to: string, text: string) => (
    <a href={href(to)} data-vf aria-current={page === to ? 'page' : undefined}>{text}</a>
  )
  return (
    <aside className="sidebar">
      <p className="class-name">Grade Computation System<small>Learning Performance</small></p>
      <nav aria-label="Main">
        {link('class', 'Class & learners')}
        {link('subjects', 'Subjects')}
        {link('summary', 'Class summary')}
        {link('report', 'Performance report')}
      </nav>
      <nav aria-label="Class record" className="subject-nav">
        <p>Class record</p>
        {activeSubjects(state).map((s) => {
          const ids = sheetsOf(s).map((p) => p.id)
          const current = page === 'record' && ids.includes(route[1])
          return (
            <a key={s.id} href={href('record', ids[0], 0)} data-vf aria-current={current ? 'page' : undefined}>
              <span>{s.short || s.name || 'Untitled'}</span>
              <span className="ticks">
                {TERMS.map((t) => {
                  const p = subjectProgress(state, s, t)
                  const text = p.final ? 'finalized' : p.done > 0 && p.done === p.total ? 'complete' : 'incomplete'
                  return <i key={t} data-state={text} title={`Term ${t + 1}: ${text}`} />
                })}
              </span>
            </a>
          )
        })}
      </nav>
      <div className="sidebar-foot">
        <button type="button" data-vf onClick={backup}>Backup</button>
        <button type="button" data-vf onClick={restore.open}>Restore</button>
        <button type="button" data-vf onClick={() => setAsk({
          title: 'Delete this class?',
          body: 'This class will be removed from the browser. Make a backup first if you still need it.',
          action: 'Delete', run: () => { removeActive(); window.location.hash = href('class') },
        })}>Delete class</button>
        <Problems items={restore.error ? [restore.error] : []} />
      </div>
      {restore.picker(true)}
      {restore.dialog}
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </aside>
  )
}
