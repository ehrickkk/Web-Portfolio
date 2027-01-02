/** What this browser can do and what the visitor asked for. Read only after the start, never while a page is built. */
import { useSyncExternalStore } from 'react'

export interface Support {
  /** false while the page is built and in the very first picture, so that both are the same */
  known: boolean
  /** the browser knows 3D. Whether it works is only known when a scene starts, because a test would cost one of the few graphics contexts of a phone */
  gl: boolean
  /** the visitor asked for less movement */
  calm: boolean
  /** the visitor saves data */
  saveData: boolean
}

const UNKNOWN: Support = { known: false, gl: false, calm: false, saveData: false }
const CALM = '(prefers-reduced-motion: reduce)'

type Connection = EventTarget & { saveData?: boolean }
const connection = () => (navigator as Navigator & { connection?: Connection }).connection

let current: Support = UNKNOWN
function read(): Support {
  const next: Support = {
    known: true,
    gl: 'WebGL2RenderingContext' in window,
    calm: window.matchMedia(CALM).matches,
    saveData: connection()?.saveData === true,
  }
  const same = (Object.keys(next) as (keyof Support)[]).every((k) => next[k] === current[k])
  return same ? current : (current = next)
}

function subscribe(tell: () => void) {
  const query = window.matchMedia(CALM)
  query.addEventListener('change', tell)
  connection()?.addEventListener?.('change', tell)
  return () => {
    query.removeEventListener('change', tell)
    connection()?.removeEventListener?.('change', tell)
  }
}

export const useSupport = (): Support => useSyncExternalStore(subscribe, read, () => UNKNOWN)
