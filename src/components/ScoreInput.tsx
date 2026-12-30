import { useEffect, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { parseScore, parseTable } from '../lib/paste'
import type { Score } from '../lib/types'

const STEP: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }

/** Moves like Excel: arrows and Enter go to the neighbouring cell of the same grid. */
function moveFrom(input: HTMLInputElement, e: KeyboardEvent) {
  const step = STEP[e.key]
  if (!step) return
  const atStart = input.selectionStart === 0 && input.selectionEnd === input.value.length || input.selectionEnd === 0
  const atEnd = input.selectionStart === input.value.length || input.selectionStart === 0 && input.selectionEnd === input.value.length
  if (e.key === 'ArrowLeft' && !atStart) return
  if (e.key === 'ArrowRight' && !atEnd) return
  const [dr, dc] = e.key === 'Enter' && e.shiftKey ? [-1, 0] : step
  const next = input.closest('table, [data-grid]')?.querySelector<HTMLInputElement>(
    `input[data-row="${Number(input.dataset.row) + dr}"][data-col="${Number(input.dataset.col) + dc}"]`)
  e.preventDefault()
  if (next) {
    next.focus()
    next.select()
  }
}

interface Props {
  value: Score
  label: string
  row: number
  col: number
  bad?: boolean
  disabled?: boolean
  title?: string
  onChange: (v: Score) => void
  onPaste?: (cells: string[][]) => void
}

export function ScoreInput({ value, label, row, col, bad, disabled, title, onChange, onPaste }: Props) {
  const [text, setText] = useState(value === null ? '' : String(value))
  useEffect(() => setText(value === null ? '' : String(value)), [value])
  const parsed = parseScore(text)
  const commit = () => {
    if (parsed === undefined) setText(value === null ? '' : String(value))
    else if (parsed !== value) onChange(parsed)
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const cells = parseTable(e.clipboardData.getData('text'))
    if (!onPaste || (cells.length === 1 && cells[0].length === 1)) return
    e.preventDefault()
    onPaste(cells)
  }
  return (
    <input
      className="score" data-vf data-row={row} data-col={col} inputMode="decimal" autoComplete="off"
      aria-label={label} aria-invalid={bad || parsed === undefined || undefined} title={title} disabled={disabled}
      value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onPaste={paste}
      onFocus={(e) => e.target.select()} onKeyDown={(e) => moveFrom(e.currentTarget, e)}
    />
  )
}
