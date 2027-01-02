import { useEffect, type RefObject } from 'react'
import { onScroll } from './scroll'

/** a change of less than this part of the height comes from the bars of the browser */
const BARS = 0.25

/**
 * In the browser inside apps like Messenger, the bars go away while the visitor scrolls, and the window gets another
 * height each time. Hero and About then keep their height (--h), so nothing in them jumps. The height without bars
 * (--tall) may only grow on the way, so he always reaches the lower edge. At the beginning of the page both take the new
 * height, if it is still different.
 * A turned phone or another window size is a real change. Then the visitor stays at the same place of the way, which is
 * measured in heights of the window, like everything in hero and About.
 * seen and tall: elements that are as high as --h and --tall.
 */
export function useSteadyHeight(
  section: RefObject<HTMLElement | null>, seen: RefObject<HTMLElement | null>, tall: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const run = section.current
    const box = seen.current
    const whole = tall.current
    if (!run || !box || !whole) return
    const touch = window.matchMedia('(pointer: coarse)')
    let width = box.clientWidth
    let height = box.clientHeight
    let highest = whole.offsetHeight
    let timer: ReturnType<typeof setTimeout> | undefined
    let way = 0
    const top = () => run.getBoundingClientRect().top
    const scrolled = () => top() < -1
    /** so many heights of the window, or 0 before and after the part where the stages stand still */
    const wayNow = () => (scrolled() && top() + run.offsetHeight >= highest ? -top() / height : 0)

    const check = () => {
      clearTimeout(timer)
      run.style.removeProperty('--h')
      run.style.removeProperty('--tall')
      const now = box.clientHeight
      const wholeNow = whole.offsetHeight
      const bars = touch.matches && box.clientWidth === width && Math.abs(now - height) < height * BARS
      if (bars && scrolled()) {
        highest = Math.max(highest, wholeNow)
        if (now !== height) run.style.setProperty('--h', `${height}px`)
        if (wholeNow !== highest) run.style.setProperty('--tall', `${highest}px`)
        return
      }
      width = box.clientWidth
      height = now
      highest = wholeNow
      if (way) window.scrollTo({ top: window.scrollY + top() + way * height, behavior: 'instant' })
    }
    const kept = () => run.style.getPropertyValue('--h') || run.style.getPropertyValue('--tall')
    window.addEventListener('resize', check)
    const stop = onScroll(() => {
      way = wayNow()
      clearTimeout(timer)
      if (kept() && !scrolled()) timer = setTimeout(check, 300)
    })
    return () => {
      stop()
      clearTimeout(timer)
      window.removeEventListener('resize', check)
    }
  }, [section, seen, tall])
}
