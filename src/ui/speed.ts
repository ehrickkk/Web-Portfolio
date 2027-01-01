import { picturesDrawn } from '../engine/loop'

/** pictures slower than this are seen as a jerk */
const SLOW = 34
const LAST = 10_000

/**
 * The speed display for a test on a real phone: pictures per second and the slowest picture.
 * It only appears with ?speed at the end of the address, and goes away in step 9.
 */
export function showSpeed() {
  const box = document.createElement('output')
  box.id = 'speed'
  box.style.cssText =
    'position:fixed;z-index:20;left:8px;top:50%;transform:translateY(-50%);padding:10px 12px;border-radius:8px;background:#fff;color:#101110;font:600 13px/1.5 ui-monospace,monospace;white-space:pre;pointer-events:none;letter-spacing:0'
  document.body.append(box)

  let largest = 0
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) largest = entry.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
  } catch {
    // Older Safari cannot measure this.
  }

  let frames: { at: number; took: number }[] = []
  let last = 0
  let shown = 0
  const seconds = (ms: number) => (ms ? `${(ms / 1000).toFixed(1)} s` : 'unknown')
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    // After the tab was away the pause is not the fault of the page.
    if (last && now - last < 1000) frames.push({ at: now, took: now - last })
    last = now
    if (now - shown < 500) return
    shown = now
    frames = frames.filter((f) => now - f.at < LAST)
    const recent = frames.filter((f) => now - f.at < 1000)
    const sum = recent.reduce((n, f) => n + f.took, 0)
    const perSecond = sum ? Math.round((1000 * recent.length) / sum) : 0
    const slowest = Math.round(Math.max(0, ...frames.map((f) => f.took)))
    const slow = frames.filter((f) => f.took > SLOW).length
    const ready = performance.getEntriesByName('hero-ready')[0]?.startTime ?? 0
    box.dataset.drawn = String(picturesDrawn())
    box.textContent = [
      `${perSecond} pictures per second`,
      `Last 10 seconds:`,
      `  slowest ${slowest} ms`,
      `  ${slow} of ${frames.length} slow`,
      `3D pictures ${picturesDrawn()}`,
      `Words there ${seconds(largest)}`,
      `Hero ready ${seconds(ready)}`,
      `${innerWidth} x ${innerHeight}, ${Math.round(devicePixelRatio * 100) / 100}x`,
    ].join('\n')
  }
  requestAnimationFrame(tick)
}
