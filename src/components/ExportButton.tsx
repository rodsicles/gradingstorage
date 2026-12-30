import { useEffect, useState } from 'react'
import { exportPdf } from '../lib/download'
import type { PageContent } from '../pdf/engine'
import { Button } from './ui'

export function ExportButton({ pages, name, disabled, problems, children }: {
  pages: () => PageContent[]
  name: string
  disabled?: boolean
  /** Shown as an alert when the export is attempted while these are unresolved. */
  problems?: string[]
  children: string
}) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [blocked, setBlocked] = useState<string[]>([])
  const problemKey = (problems ?? []).join('|')
  useEffect(() => setBlocked([]), [problemKey])
  const alert = blocked.length && problems?.length ? blocked : []

  const run = async () => {
    if (disabled) return
    if (problems?.length) {
      setBlocked(problems)
      return
    }
    setStatus('busy')
    try {
      await exportPdf(pages(), name)
      setStatus('idle')
    } catch (e) {
      console.error(e)
      setStatus('failed')
    }
  }
  return (
    <>
      <Button variant="solid" disabled={status === 'busy'} onClick={run}>
        {status === 'busy' ? 'Creating PDF' : children}
      </Button>
      {alert.length > 0 && (
        <ul className="problems export-alert" role="alert">
          {alert.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {status === 'failed' && <span className="problem" role="alert">Could not create the PDF. Try again.</span>}
    </>
  )
}
