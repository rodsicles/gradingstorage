import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'

/* Every page is a flat list of boxes, lines and images in the workbook's own points.
   drawPage scales that list to fit inside an A4 landscape page. */

import { A4 } from './paper'

export type FontFamily = 'arial' | 'bookman'
export interface TextStyle {
  font?: FontFamily
  size?: number
  bold?: boolean
  italic?: boolean
  color?: string
  fill?: string
  h?: string
  v?: string
  wrap?: boolean
  /** shrink the text until it fits the box */
  fit?: boolean
  pad?: number
}
export interface Box extends TextStyle { x: number; y: number; w: number; h_: number; text?: string }
export interface Line { x1: number; y1: number; x2: number; y2: number; width: number }
export interface Picture { src: string; x: number; y: number; w: number; h: number }
export interface PageContent {
  width: number
  height: number
  boxes: Box[]
  lines: Line[]
  pictures: Picture[]
  /** where the content sits when it does not fill the page */
  valign?: 'top' | 'center'
  footer?: string
}

const cache = new Map<string, Promise<ArrayBuffer>>()
function loadFile(src: string): Promise<ArrayBuffer> {
  let file = cache.get(src)
  if (!file) {
    file = fetch(src).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${src}`)
      return r.arrayBuffer()
    })
    file.catch(() => cache.delete(src))
    cache.set(src, file)
  }
  return file
}

const color = (hex = '000000') => {
  const n = parseInt(hex, 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

type Fonts = (style: TextStyle) => PDFFont

async function loadFonts(doc: PDFDocument, pages: PageContent[]): Promise<Fonts> {
  const nameOf = (s: TextStyle) =>
    `${s.font ?? 'arial'}-${s.bold && s.italic ? 'bold-italic' : s.bold ? 'bold' : s.italic ? 'italic' : 'regular'}`
  const names = new Set(['arial-regular', ...pages.flatMap((p) => p.boxes.filter((b) => b.text).map(nameOf))])
  const fonts = new Map<string, PDFFont>()
  await Promise.all([...names].map(async (n) => {
    fonts.set(n, await doc.embedFont(await loadFile(`/fonts/${n}.ttf`), { subset: false }))
  }))
  return (s) => fonts.get(nameOf(s))!
}

function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (!line || font.widthOfTextAtSize(next, size) <= width) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    return [...lines, line]
  })
}

/** Characters missing from the embedded fonts would print as empty squares. */
export const cleanText = (text: string) =>
  text.normalize('NFC').replace(/[^\n\x20-\x7e\xa0-\xff–—‘’“”…]/g, '?')

export function drawPage(page: PDFPage, content: PageContent, fonts: Fonts, images: Map<string, PDFImage>) {
  const margin = 26
  const scale = Math.min((A4.width - margin * 2) / content.width, (A4.height - margin * 2) / content.height)
  const left = (A4.width - content.width * scale) / 2
  const top = content.valign === 'top' ? margin : (A4.height - content.height * scale) / 2
  const X = (x: number) => left + x * scale
  const Y = (y: number) => A4.height - top - y * scale

  for (const b of content.boxes) {
    if (b.fill) page.drawRectangle({ x: X(b.x), y: Y(b.y + b.h_), width: b.w * scale, height: b.h_ * scale, color: color(b.fill) })
  }
  for (const p of content.pictures) {
    page.drawImage(images.get(p.src)!, { x: X(p.x), y: Y(p.y + p.h), width: p.w * scale, height: p.h * scale })
  }
  for (const l of content.lines) {
    page.drawLine({ start: { x: X(l.x1), y: Y(l.y1) }, end: { x: X(l.x2), y: Y(l.y2) }, thickness: l.width * scale, color: color() })
  }
  for (const b of content.boxes) {
    if (!b.text) continue
    const font = fonts(b)
    const text = cleanText(b.text)
    const pad = b.pad ?? 2
    const room = b.w - pad * 2
    let size = b.size ?? 11
    let lines = b.wrap ? wrapText(text, font, size, room) : [text]
    const tooBig = () =>
      lines.some((l) => font.widthOfTextAtSize(l, size) > room) || (b.wrap && lines.length * size * 1.2 > b.h_)
    while (b.fit && size > 4 && tooBig()) {
      size -= 0.25
      if (b.wrap) lines = wrapText(text, font, size, room)
    }
    const lead = size * 1.2
    const block = lead * lines.length
    const start = b.v === 'top' ? b.y + 1 : b.v === 'center' ? b.y + (b.h_ - block) / 2 : b.y + b.h_ - block - 1
    lines.forEach((l, i) => {
      const w = font.widthOfTextAtSize(l, size)
      const x = b.h === 'center' ? b.x + (b.w - w) / 2 : b.h === 'right' ? b.x + b.w - pad - w : b.x + pad
      page.drawText(l, { x: X(x), y: Y(start + lead * i + size * 0.96), size: size * scale, font, color: color(b.color) })
    })
  }
  if (content.footer) {
    page.drawText(content.footer, { x: A4.width - margin - 50, y: 12, size: 7, font: fonts({}), color: color('555555') })
  }
}

export async function renderPdf(pages: PageContent[], title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(title)
  const fonts = await loadFonts(doc, pages)
  const images = new Map<string, PDFImage>()
  await Promise.all([...new Set(pages.flatMap((p) => p.pictures.map((x) => x.src)))].map(async (src) => {
    const bytes = await loadFile(src)
    const isPng = new Uint8Array(bytes)[0] === 0x89
    images.set(src, await (isPng ? doc.embedPng(bytes) : doc.embedJpg(bytes)))
  }))
  for (const content of pages) drawPage(doc.addPage([A4.width, A4.height]), content, fonts, images)
  return doc.save()
}
