/**
 * The only scroll reader of the site: one listener for scrolling, one for the window size, one picture per frame.
 * Sections ask to be told here instead of listening themselves.
 */
export interface View {
  /** how far the page is scrolled, in pixels */
  y: number
  width: number
  height: number
}
type Reader = (view: View) => void

const readers = new Set<Reader>()
let frame = 0
let listening = false

export const readView = (): View => ({
  y: window.scrollY,
  width: document.documentElement.clientWidth,
  height: window.innerHeight,
})

function tell() {
  frame = 0
  const view = readView()
  for (const read of readers) read(view)
}

/** Ask for one round of readings in the next picture. More calls in the same picture do no harm. */
export function readSoon() {
  if (!frame && readers.size) frame = requestAnimationFrame(tell)
}

function listen(on: boolean) {
  if (on === listening) return
  listening = on
  const change = on ? window.addEventListener : window.removeEventListener
  change('scroll', readSoon, { passive: true } as AddEventListenerOptions)
  change('resize', readSoon, { passive: true } as AddEventListenerOptions)
  if (!on && frame) {
    cancelAnimationFrame(frame)
    frame = 0
  }
}

/** Calls `read` once now and after every scroll. Gives back the function that ends it. */
export function onScroll(read: Reader): () => void {
  readers.add(read)
  listen(true)
  read(readView())
  return () => {
    readers.delete(read)
    if (!readers.size) listen(false)
  }
}

/** The place inside a section that is taller than the window: 0 when it begins to stand, 1 when it has passed. */
export function placeIn(top: number, height: number, windowHeight: number): number {
  const length = height - windowHeight
  if (length <= 0) return top <= 0 ? 1 : 0
  return Math.min(1, Math.max(0, -top / length))
}
