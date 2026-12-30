import { useEffect, useRef, useState } from 'react'
import type { PageContent } from '../pdf/engine'

/** Draws the real PDF, so the preview and the exported file are always the same. */
export function PdfPreview({ pages, label }: { pages: PageContent[]; label: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)
  const key = JSON.stringify(pages)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const [{ renderPdf }, pdfjs, worker] = await Promise.all([
          import('../pdf/engine'), import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        ])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
        const task = pdfjs.getDocument({ data: await renderPdf(JSON.parse(key) as PageContent[], label) })
        const doc = await task.promise
        const canvases: HTMLCanvasElement[] = []
        for (let i = 1; i <= doc.numPages && !stale; i++) {
          const page = await doc.getPage(i)
          const viewport = page.getViewport({ scale: 2 })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          await page.render({ canvas, viewport }).promise
          canvases.push(canvas)
        }
        await task.destroy()
        if (!stale) {
          host.current?.replaceChildren(...canvases)
          setError(false)
        }
      } catch (e) {
        console.error(e)
        if (!stale) setError(true)
      }
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [key, label])

  return (
    <div className="preview">
      {error && <p className="problem">Cannot show the preview. Refresh the page.</p>}
      <div ref={host} className="sheets" role="img" aria-label={`A4 preview: ${label}`} />
    </div>
  )
}
