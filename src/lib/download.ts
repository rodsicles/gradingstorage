import type { PageContent } from '../pdf/engine'

function save(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function exportPdf(pages: PageContent[], name: string) {
  const { renderPdf } = await import('../pdf/engine')
  save((await renderPdf(pages, name)) as Uint8Array<ArrayBuffer>, 'application/pdf', `${name}.pdf`)
}

export const saveJson = (value: unknown, name: string) => save(JSON.stringify(value), 'application/json', `${name}.json`)
