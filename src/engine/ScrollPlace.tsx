import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { entryId, partOf, readPlaces, writePlaces, type Place } from './places'
import { onScroll } from './scroll'

const SAVE_AFTER = 150
const LOAD = Math.random().toString(36).slice(2)
const storage = () => window.sessionStorage

/** Someone who typed the address starts at the top. Only Reload, Back and Forward return to the old place. */
function loadKeepsPlace(): boolean {
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  return entry?.type === 'reload' || entry?.type === 'back_forward'
}

/** Safari jumps to the #part by itself before this code runs. That is not a visitor who scrolled. */
function isJump(part: HTMLElement | null): boolean {
  if (!part) return false
  const end = document.documentElement.scrollHeight - window.innerHeight
  return Math.abs(window.scrollY - Math.min(part.getBoundingClientRect().top + window.scrollY, end)) <= 2
}

/** Nothing is measured while the page is built, and React warns about layout effects there. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Where a page starts: Back and Forward go to the old place, an address with #part goes to that part,
 * everything else starts at the top.
 */
export function ScrollPlace() {
  const { pathname, hash, key } = useLocation()
  const how = useNavigationType()
  const path = pathname + hash
  const now = useRef({ id: entryId(key, path), path })
  const places = useRef<Map<string, Place> | null>(null)
  const started = useRef(false)

  useEffect(() => {
    const before = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => {
      window.history.scrollRestoration = before
    }
  }, [])

  useBeforePaint(() => {
    const all = (places.current ??= readPlaces(storage))
    const id = entryId(key, path)
    now.current = { id, path }
    const first = !started.current
    started.current = true
    const part = hash ? document.getElementById(partOf(hash)) : null
    // The finished page can be scrolled before this code runs. Never pull such a visitor away.
    if (first && window.scrollY > 0 && !isJump(part)) return
    // New browsers give back a promise from scrollTo. It must not leave this effect: React would call it as a clean-up.
    const go = (y: number): void => {
      window.scrollTo({ top: y, left: 0, behavior: 'instant' })
    }

    if (how === 'POP') {
      const old = all.get(id)
      if (old && old.path === path && (old.load === LOAD || loadKeepsPlace())) {
        go(old.y)
        return
      }
      all.delete(id)
    }
    if (part) part.scrollIntoView({ behavior: 'instant' })
    else if (!first) go(0)
    // The keyboard and the screen reader go along: to the part, or to the heading of the new page.
    const target = part ?? document.querySelector('h1')
    if (first || !(target instanceof HTMLElement)) return
    target.tabIndex = -1
    target.focus({ preventScroll: true })
  }, [path, hash, key, how])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const save = () => {
      clearTimeout(timer)
      timer = undefined
      if (places.current) writePlaces(storage, places.current)
    }
    const stop = onScroll(({ y }) => {
      places.current?.set(now.current.id, { path: now.current.path, y, load: LOAD })
      timer ??= setTimeout(save, SAVE_AFTER)
    })
    window.addEventListener('pagehide', save)
    return () => {
      stop()
      window.removeEventListener('pagehide', save)
      if (timer) save()
    }
  }, [])

  return null
}
