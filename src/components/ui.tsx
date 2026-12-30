import {
  useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react'

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

/* Anything marked data-vf gets the viewfinder brackets on hover and focus. */

export function Button({ variant = 'line', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'line' | 'text' }) {
  return <button type="button" data-vf className={cx('button', `button-${variant}`, className)} {...rest} />
}

export function LinkButton({ href, variant = 'line', children }: { href: string; variant?: 'solid' | 'line' | 'text'; children: ReactNode }) {
  return <a href={href} data-vf className={cx('button', `button-${variant}`)}>{children}</a>
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string
  hint?: string
  onChange: (value: string) => void
}
export function Field({ label, hint, onChange, className, ...rest }: FieldProps) {
  const id = useId()
  return (
    <div className={cx('field', className)}>
      <label htmlFor={id}>{label}</label>
      <input id={id} data-vf autoComplete="off" onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  label: string
  options: (string | [value: string, label: string])[]
  onChange: (value: string) => void
  hint?: string
}
export function Select({ label, options, onChange, hint, className, ...rest }: SelectProps) {
  const id = useId()
  return (
    <div className={cx('field', className)}>
      <label htmlFor={id}>{label}</label>
      <select id={id} data-vf onChange={(e) => onChange(e.target.value)} {...rest}>
        {options.map((o) => {
          const [value, text] = typeof o === 'string' ? [o, o] : o
          return <option key={value} value={value}>{text}</option>
        })}
      </select>
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

export function TextArea({ label, value, onChange, maxLength }: { label: string; value: string; onChange: (v: string) => void; maxLength: number }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} data-vf rows={3} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check" data-vf>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

/** Tabs that are plain links or buttons, joined in one frame. */
export function Tabs({ label, items }: { label: string; items: { text: string; note?: string; selected: boolean; href?: string; onClick?: () => void }[] }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map((t) => {
        const body = <>{t.text}{t.note && <span className="tab-note">{t.note}</span>}</>
        return t.href
          ? <a key={t.text} href={t.href} data-vf aria-current={t.selected ? 'page' : undefined}>{body}</a>
          : <button key={t.text} type="button" data-vf aria-pressed={t.selected} onClick={t.onClick}>{body}</button>
      })}
    </div>
  )
}

export function PageHead({ title, note, back, children }: { title: string; note?: ReactNode; back?: { href: string; text: string }; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        {back && <a className="back" href={back.href}>{back.text}</a>}
        <h1>{title}</h1>
        {note && <p className="note">{note}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  )
}

export function Dialog({ title, children, onClose, footer, className }: { title: string; children: ReactNode; onClose: () => void; footer: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className={cx('dialog', className)} aria-labelledby={heading} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2 id={heading}>{title}</h2>
      <div className="dialog-body">{children}</div>
      <footer>{footer}</footer>
    </dialog>
  )
}

export interface Confirmation { title: string; body: string; action: string; run: () => void }
export function ConfirmDialog({ ask, onClose }: { ask: Confirmation | null; onClose: () => void }) {
  if (!ask) return null
  return (
    <Dialog title={ask.title} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="solid" onClick={() => { ask.run(); onClose() }}>{ask.action}</Button>
      </>
    }>
      <p>{ask.body}</p>
    </Dialog>
  )
}

export function Problems({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ul className="problems" aria-live="polite">
      {items.map((p) => <li key={p}>{p}</li>)}
    </ul>
  )
}
