/**
 * Remembers where the visitor was on every page of this tab, so that Back, Forward and Reload return there.
 * Kept in memory and in sessionStorage. Nothing leaves the browser.
 */
export interface Place {
  /** address and #part the place belongs to */
  path: string
  y: number
  /** the page load that saved it */
  load: string
}

const KEY = 'press-places'
/** Pages without an entry in the history all get this key from React Router, so they are told apart by their address. */
const FIRST = 'default'

export const entryId = (key: string, path: string) => (key === FIRST ? `${key}|${path}` : key)

const isPlace = (v: unknown): v is Place => {
  if (typeof v !== 'object' || v === null) return false
  const { path, y, load } = v as Partial<Place>
  return typeof path === 'string' && typeof load === 'string' && typeof y === 'number' && Number.isFinite(y)
}

/** Storage can be switched off or hold anything. A wrong value is left out, never trusted. */
export function readPlaces(storage: () => Storage): Map<string, Place> {
  try {
    const raw: unknown = JSON.parse(storage().getItem(KEY) ?? '{}')
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return new Map()
    return new Map(Object.entries(raw).filter((e): e is [string, Place] => isPlace(e[1])))
  } catch {
    return new Map()
  }
}

export function writePlaces(storage: () => Storage, places: Map<string, Place>) {
  try {
    storage().setItem(KEY, JSON.stringify(Object.fromEntries([...places].slice(-50))))
  } catch {
    // Without storage the visitor only loses the remembered place.
  }
}

/** A broken address like "#%E0%A4%A" must not stop the page. */
export function partOf(hash: string): string {
  const raw = hash.replace(/^#/, '')
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}
