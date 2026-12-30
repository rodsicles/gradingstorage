import raw from './templates.json'
import type { Box, FontFamily, Line, PageContent, TextStyle } from './engine'

interface TemplateCell extends TextStyle { at: string; r: number; c: number; r2: number; c2: number; text?: string }
interface Template { cols: number[]; rows: number[]; cells: TemplateCell[]; edges: [string, number, number, number][] }
const templates = raw as unknown as Record<'summary' | 'final' | 'report', Template>

const FIRST_ROW = { summary: 1, final: 1, report: 2 }
const sum = (a: number[], n: number) => a.slice(0, n).reduce((x, y) => x + y, 0)

/** "C17" to zero-based row and column numbers of the sheet */
function parse(at: string) {
  const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(at)!
  const col = [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)
  return { row: Number(row), col }
}

/** A worksheet taken from the workbook. Cells are addressed as in Excel. */
export class Layout {
  private t: Template
  private first: number
  private cells: Map<string, TemplateCell>
  private edges: Template['edges']
  private extraBoxes: Box[] = []
  private extraLines: Line[] = []
  pictures: PageContent['pictures'] = []

  constructor(name: keyof typeof templates, private font?: FontFamily) {
    this.t = templates[name]
    this.first = FIRST_ROW[name]
    this.cells = new Map(this.t.cells.map((c) => [c.at, { ...c }]))
    this.edges = this.t.edges
  }

  get width() { return sum(this.t.cols, this.t.cols.length) }
  get height() { return sum(this.t.rows, this.t.rows.length) }

  /** left, top, right, bottom of a range such as "C17:G17", in points */
  rect(range: string) {
    const [a, b = a] = range.split(':')
    const p = parse(a), q = parse(b)
    return {
      x: sum(this.t.cols, p.col - 1), y: sum(this.t.rows, p.row - this.first),
      x2: sum(this.t.cols, q.col), y2: sum(this.t.rows, q.row - this.first + 1),
    }
  }

  /** Fill a cell. A range is only needed when the cell is not already in the template. */
  put(range: string, text: string, style: TextStyle = {}) {
    const [a, b = a] = range.split(':')
    const p = parse(a), q = parse(b)
    const old = this.cells.get(a) ?? {
      at: a, r: p.row - this.first, c: p.col - 1, r2: q.row - this.first, c2: q.col - 1, font: 'bookman' as const, size: 12,
    }
    const end = b === a ? {} : { r2: q.row - this.first, c2: q.col - 1 }
    this.cells.set(a, { ...old, ...end, text, fit: true, ...style })
  }

  /** Remove everything the template has inside a range, so it can be drawn with a different number of rows or columns. */
  clear(range: string) {
    const [a, b] = range.split(':')
    const p = parse(a), q = parse(b)
    const r1 = p.row - this.first, r2 = q.row - this.first, c1 = p.col - 1, c2 = q.col - 1
    for (const [k, c] of this.cells) if (c.r >= r1 && c.r <= r2 && c.c >= c1 && c.c <= c2) this.cells.delete(k)
    this.edges = this.edges.filter(([o, r, c]) =>
      o === 'h' ? !(r > r1 && r <= r2 && c >= c1 && c <= c2) : !(r >= r1 && r <= r2 && c > c1 && c <= c2))
  }

  /** Start from an empty sheet */
  clearAll() {
    this.cells.clear()
    this.edges = []
  }

  box(b: Box) { this.extraBoxes.push(b) }
  line(x1: number, y1: number, x2: number, y2: number, width = 0.75) { this.extraLines.push({ x1, y1, x2, y2, width }) }
  /** A bordered cell at any position */
  cell(x: number, y: number, w: number, h: number, text: string, style: TextStyle = {}, border = 0.75) {
    this.box({ x, y, w, h_: h, text, v: 'center', h: 'center', fit: true, ...style })
    if (!border) return
    this.line(x, y, x + w, y, border)
    this.line(x, y + h, x + w, y + h, border)
    this.line(x, y, x, y + h, border)
    this.line(x + w, y, x + w, y + h, border)
  }

  page(height = this.height): PageContent {
    const X = (c: number) => sum(this.t.cols, c)
    const Y = (r: number) => sum(this.t.rows, r)
    const boxes = [...this.cells.values()].map<Box>((c) => ({
      ...c, x: X(c.c), y: Y(c.r), w: X(c.c2 + 1) - X(c.c), h_: Y(c.r2 + 1) - Y(c.r),
    }))
    const lines = this.edges.map<Line>(([o, r, c, width]) =>
      o === 'h' ? { x1: X(c), y1: Y(r), x2: X(c + 1), y2: Y(r), width } : { x1: X(c), y1: Y(r), x2: X(c), y2: Y(r + 1), width })
    const all = [...boxes, ...this.extraBoxes].map((b) => (this.font ? { ...b, font: this.font } : b))
    return { width: this.width, height, boxes: all, lines: [...lines, ...this.extraLines], pictures: this.pictures }
  }
}

export const EMU = 12700
export const LOGOS = { seal: '/logos/deped-seal.png', deped: '/logos/deped-logo.png', school: '/logos/school-seal.jpg' }
