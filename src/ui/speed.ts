import { isAsleep, picturesDrawn } from '../engine/loop'

/** pictures slower than this are seen as a jerk */
const SLOW = 34
const LAST = 10_000

/**
 * The speed display for a test on a real phone: pictures per second, the slowest picture, and the longest wait.
 * It only appears with ?speed at the end of the address, and goes away in step 9.
 */
export function showSpeed() {
  const box = document.createElement('output')
  box.id = 'speed'
  box.style.cssText =
    'position:fixed;z-index:20;left:8px;top:50%;transform:translateY(-50%);padding:10px 12px;border-radius:8px;background:#fff;color:#101110;font:600 13px/1.5 ui-monospace,monospace;white-space:pre;pointer-events:none;letter-spacing:0'
  document.body.append(box)

  let largest = 0
  /** the longest time in which the page could not answer */
  let longest = 0
  const observe = (type: string, tell: (entry: PerformanceEntry) => void) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(tell)).observe({ type, buffered: true })
    } catch {
      // Safari cannot measure everything.
    }
  }
  observe('largest-contentful-paint', (e) => (largest = e.startTime))
  observe('longtask', (e) => (longest = Math.max(longest, e.duration)))

  let frames: { at: number; took: number }[] = []
  let last = 0
  let shown = 0
  // A pause in another tab is not the fault of the page. Every other pause counts.
  document.addEventListener('visibilitychange', () => (last = 0))
  const seconds = (ms: number) => (ms ? `${(ms / 1000).toFixed(1)} s` : 'unknown')
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    if (last) {
      frames.push({ at: now, took: now - last })
      longest = Math.max(longest, now - last)
    }
    last = now
    if (now - shown < 500) return
    shown = now
    frames = frames.filter((f) => now - f.at < LAST)
    const recent = frames.filter((f) => now - f.at < 1000)
    const sum = recent.reduce((n, f) => n + f.took, 0)
    const perSecond = sum ? Math.round((1000 * recent.length) / sum) : 0
    const slowest = Math.round(Math.max(0, ...frames.map((f) => f.took)))
    const slow = frames.filter((f) => f.took > SLOW).length
    const seen = performance.getEntriesByName('hero-seen')[0]?.startTime ?? 0
    box.dataset.drawn = String(picturesDrawn())
    box.dataset.asleep = String(isAsleep())
    box.textContent = [
      `${perSecond} pictures per second`,
      'Last 10 seconds:',
      `  slowest ${slowest} ms`,
      `  ${slow} of ${frames.length} slow`,
      'Since the start:',
      `  words there ${seconds(largest)}`,
      `  hero there ${seconds(seen)}`,
      `  longest wait ${Math.round(longest)} ms`,
      `  3D pictures ${picturesDrawn()}${isAsleep() ? ', asleep' : ''}`,
      `${innerWidth} x ${innerHeight}, ${Math.round(devicePixelRatio * 100) / 100}x`,
    ].join('\n')
  }
  requestAnimationFrame(tick)
}
