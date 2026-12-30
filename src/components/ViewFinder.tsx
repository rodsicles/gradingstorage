import { useEffect, useRef } from 'react'

/**
 * One set of corner brackets for the whole app. It opens around whatever is hovered, closes in,
 * and hops to the next target. Its position is written to a stylesheet rule, not to a style attribute.
 */
export function ViewFinder() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current!
    const sheet = new CSSStyleSheet()
    sheet.insertRule('.viewfinder { --x: 0px; --y: 0px; --w: 0px; --h: 0px }')
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    const rule = (sheet.cssRules[0] as CSSStyleRule).style
    let hovered: Element | null = null
    let frame = 0

    const target = () => {
      if (hovered?.isConnected) return hovered
      const focused = document.activeElement
      return focused?.matches('[data-vf]') && focused.matches(':focus-visible') ? focused : null
    }
    // Hidden when the target has scrolled under a sticky header or out of view.
    const visible = (t: Element, r: DOMRect) => {
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return !!top && (t.contains(top) || top.contains(t))
    }
    const place = (jump: boolean) => {
      const t = target()
      const r = t?.getBoundingClientRect()
      if (!t || !r || !visible(t, r) || t.matches(':disabled')) {
        delete el.dataset.on
        return
      }
      const dialog = t.closest('dialog')
      const host = dialog ?? document.body
      if (el.parentElement !== host) host.append(el)
      const appear = jump || el.dataset.on === undefined
      el.toggleAttribute('data-jump', appear)
      rule.setProperty('--x', `${r.x}px`)
      rule.setProperty('--y', `${r.y}px`)
      rule.setProperty('--w', `${r.width}px`)
      rule.setProperty('--h', `${r.height}px`)
      el.dataset.on = ''
    }
    const later = (jump: boolean) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => place(jump))
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const next = (e.target as Element).closest('[data-vf]')
      if (next === hovered) return
      hovered = next
      later(false)
    }
    const focus = () => {
      hovered = null
      later(false)
    }
    const move = () => later(true)
    const leave = () => { hovered = null; later(false) }

    document.addEventListener('pointerover', over)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', focus)
    document.addEventListener('scroll', move, true)
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('resize', move)
    window.addEventListener('hashchange', leave)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('pointerover', over)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', focus)
      document.removeEventListener('scroll', move, true)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('resize', move)
      window.removeEventListener('hashchange', leave)
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet)
    }
  }, [])

  // The outer div stays where React put it; the brackets move into an open dialog when needed.
  return <div className="viewfinder-home"><div ref={ref} className="viewfinder" aria-hidden="true"><i /><i /><i /><i /></div></div>
}
