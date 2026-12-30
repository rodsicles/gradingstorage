import { useSyncExternalStore } from 'react'

const read = () => window.location.hash.replace(/^#\/?/, '')
const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}

/** "#/record/filipino/1" becomes ["record", "filipino", "1"] */
export const useRoute = () => useSyncExternalStore(subscribe, read).split('/').map(decodeURIComponent)
export const href = (...parts: (string | number)[]) => `#/${parts.map((p) => encodeURIComponent(p)).join('/')}`
export const go = (...parts: (string | number)[]) => { window.location.hash = href(...parts) }

export function parseTerm(text: string | undefined): 0 | 1 | 2 {
  return text === '1' ? 1 : text === '2' ? 2 : 0
}
