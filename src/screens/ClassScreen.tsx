import { useRef, useState, type ClipboardEvent } from 'react'
import { Button, Check, ConfirmDialog, Field, PageHead, Problems, Select, type Confirmation } from '../components/ui'
import { GRADES, newId, REGIONS, SCHOOL_YEARS } from '../lib/defaults'
import { ageOn, subjectLocked } from '../lib/grading'
import { parseLearners, parseTable } from '../lib/paste'
import { href } from '../lib/router'
import { update } from '../lib/store'
import type { AppState, ClassInfo, Learner, Sex } from '../lib/types'

export function ClassScreen({ state }: { state: AppState }) {
  const { info } = state
  const anyLocked = state.subjects.some((s) => subjectLocked(state, s))
  const set = (key: keyof ClassInfo) => (value: string) => update((s) => void Object.assign(s.info, { [key]: value }))
  const field = (key: 'division' | 'district' | 'schoolId' | 'schoolName' | 'schoolHead' | 'adviser' | 'section', label: string) => (
    <Field label={label} value={info[key]} onChange={set(key)} />
  )
  return (
    <>
      <PageHead title="Class & learners" note="This is where the class summary and reports get their data." />
      <section className="group">
        <h2>School</h2>
        <div className="fields">
          {field('schoolName', 'School name')}
          {field('schoolId', 'School ID')}
          <Select label="Region" value={info.region} options={Object.keys(REGIONS)} onChange={set('region')} />
          {field('division', 'Division')}
          {field('district', 'District')}
          <LogoField logo={info.schoolLogo} />
        </div>
      </section>
      <section className="group">
        <h2>Class</h2>
        <div className="fields">
          <Select label="Grade" value={info.grade} options={GRADES} onChange={set('grade')} />
          {field('section', 'Section')}
          <Select label="School year" value={info.schoolYear} options={SCHOOL_YEARS} disabled={anyLocked}
            hint={anyLocked ? 'Unlock the finalized terms first.' : undefined}
            onChange={(v) => update((s) => { s.info.schoolYear = v; s.info.transmute = v === SCHOOL_YEARS[0] })} />
          {field('adviser', 'Adviser')}
          {field('schoolHead', 'School head')}
        </div>
        <Check label="Use the SY 2026-2027 transmutation table (initial 70 = 75)" checked={info.transmute}
          disabled={anyLocked} onChange={(v) => update((s) => { s.info.transmute = v })} />
      </section>
      <section className="group">
        <h2>Subjects in this class</h2>
        <p className="note">Tick only the subjects taught in this section. They appear in the class record, summary and reports; the rest stay hidden. Their scores are kept if you tick them again.</p>
        {state.subjects.length ? (
          <div className="checks">
            {state.subjects.map((s, i) => (
              <Check key={s.id} label={s.name || 'Untitled subject'} checked={s.active}
                onChange={(v) => update((d) => { d.subjects[i].active = v })} />
            ))}
          </div>
        ) : <p className="note">No subjects yet — add them in <a href={href('subjects')}>Subjects</a>.</p>}
      </section>
      <Learners state={state} />
    </>
  )
}

function LogoField({ logo }: { logo: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const read = async (file: File | undefined) => {
    if (!file) return
    try {
      const image = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 360 / Math.max(image.width, image.height))
      canvas.width = canvas.height = Math.round(Math.max(image.width, image.height) * scale)
      const [w, h] = [image.width * scale, image.height * scale]
      canvas.getContext('2d')!.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
      update((s) => { s.info.schoolLogo = canvas.toDataURL('image/png') })
      setError('')
    } catch {
      setError('Cannot read the image. Use a PNG or JPG.')
    }
  }
  return (
    <div className="field">
      <span className="label">School logo</span>
      <div className="logo-field">
        <img src={logo || '/logos/school-seal.jpg'} alt="Current school logo" />
        <Button onClick={() => input.current?.click()}>Change</Button>
        {logo && <Button variant="text" onClick={() => update((s) => { s.info.schoolLogo = '' })}>Reset</Button>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
        onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      <Problems items={error ? [error] : []} />
    </div>
  )
}

function Learners({ state }: { state: AppState }) {
  const [ask, setAsk] = useState<Confirmation | null>(null)
  const set = (id: string, patch: Partial<Learner>) =>
    update((s) => void Object.assign(s.learners.find((l) => l.id === id)!, patch))
  const add = () => update((s) => void s.learners.push({ id: newId(), name: '', lrn: '', birthdate: '', sex: '' }))
  const paste = (e: ClipboardEvent, id: string) => {
    const text = e.clipboardData.getData('text')
    const cells = parseTable(text)
    if (cells.length === 1 && cells[0].length === 1) return
    e.preventDefault()
    const found = parseLearners(text)
    if (!found.length) return
    update((s) => {
      const at = s.learners.findIndex((l) => l.id === id)
      const blank = !s.learners[at].name.trim()
      if (blank) found[0].id = id
      s.learners.splice(blank ? at : at + 1, blank ? 1 : 0, ...found)
    })
  }
  const drop = (l: Learner) => {
    const run = () => update((s) => {
      s.learners = s.learners.filter((x) => x.id !== l.id)
      delete s.reports[l.id]
      for (const t of Object.values(s.sheets).flat()) {
        delete t.scores[l.id]
        delete t.direct[l.id]
      }
    })
    if (!l.name.trim()) return run()
    setAsk({ title: `Delete ${l.name}?`, body: 'All of their scores and reports will also be deleted.', action: 'Delete', run })
  }
  const lrns = state.learners.map((l) => l.lrn).filter(Boolean)
  const problems = [
    state.learners.some((l) => l.name.trim() && !l.sex) && 'A learner has no sex. It is needed for the male and female lists.',
    state.learners.some((l) => l.lrn && !/^\d{12}$/.test(l.lrn)) && 'LRN must be 12 digits.',
    new Set(lrns).size < lrns.length && 'Two learners share the same LRN.',
  ].filter((p) => p !== false)

  return (
    <section className="group">
      <div className="group-head">
        <h2>Learners <span className="count">{state.learners.filter((l) => l.name.trim()).length}</span></h2>
        <Button onClick={add}>Add learner</Button>
      </div>
      <p className="note">You can paste an Excel list into Name: name, LRN, birthdate and sex. The summaries sort alphabetically, and each learner's scores follow them.</p>
      <Problems items={problems} />
      {state.learners.length > 0 && (
        <div className="table-wrap">
          <table className="table edit-table">
            <thead><tr><th>No.</th><th>Name</th><th>LRN</th><th>Birthdate</th><th>Age</th><th>Sex</th><th><span className="sr">Delete</span></th></tr></thead>
            <tbody>
              {state.learners.map((l, i) => (
                <tr key={l.id}>
                  <td className="num">{i + 1}</td>
                  <td className="wide"><input data-vf aria-label={`Name ${i + 1}`} placeholder="Surname, First name" value={l.name} autoFocus={!l.name && i === state.learners.length - 1}
                    onPaste={(e) => paste(e, l.id)} onChange={(e) => set(l.id, { name: e.target.value })} /></td>
                  <td><input data-vf aria-label={`LRN ${i + 1}`} inputMode="numeric" maxLength={12} value={l.lrn}
                    aria-invalid={(!!l.lrn && !/^\d{12}$/.test(l.lrn)) || undefined} onChange={(e) => set(l.id, { lrn: e.target.value.trim() })} /></td>
                  <td><input data-vf aria-label={`Birthdate ${i + 1}`} type="date" value={l.birthdate} onChange={(e) => set(l.id, { birthdate: e.target.value })} /></td>
                  <td className="num">{ageOn(l.birthdate) ?? ''}</td>
                  <td><select data-vf aria-label={`Sex ${i + 1}`} value={l.sex} onChange={(e) => set(l.id, { sex: e.target.value as Sex })}>
                    <option value=""></option><option value="M">M</option><option value="F">F</option>
                  </select></td>
                  <td><Button variant="text" aria-label={`Delete ${l.name || `learner ${i + 1}`}`} onClick={() => drop(l)}>Delete</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </section>
  )
}
