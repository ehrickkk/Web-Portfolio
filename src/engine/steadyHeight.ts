import { useEffect, type RefObject } from 'react'
import { onScroll } from './scroll'

/** a change of less than this part of the height comes from the bars of the browser */
const BARS = 0.25

/**
 * In the browser inside apps like Messenger, the bars go away while the visitor scrolls, and the window gets another
 * height each time. The section then keeps its height (--h), so nothing in it jumps. At its beginning it takes the new
 * height, if that is still different.
 */
export function useSteadyHeight(section: RefObject<HTMLElement | null>, frame: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const run = section.current
    const box = frame.current
    if (!run || !box) return
    const touch = window.matchMedia('(pointer: coarse)')
    let width = box.clientWidth
    let height = box.clientHeight
    let timer: ReturnType<typeof setTimeout> | undefined
    const scrolled = () => run.getBoundingClientRect().top < -1

    const check = () => {
      clearTimeout(timer)
      const kept = height
      run.style.removeProperty('--h')
      const now = box.clientHeight
      const bars = touch.matches && box.clientWidth === width && Math.abs(now - kept) < kept * BARS
      if (bars && now !== kept && scrolled()) {
        run.style.setProperty('--h', `${kept}px`)
        return
      }
      width = box.clientWidth
      height = now
    }
    window.addEventListener('resize', check)
    const stop = onScroll(() => {
      clearTimeout(timer)
      if (run.style.getPropertyValue('--h') && !scrolled()) timer = setTimeout(check, 300)
    })
    return () => {
      stop()
      clearTimeout(timer)
      window.removeEventListener('resize', check)
    }
  }, [section, frame])
}
