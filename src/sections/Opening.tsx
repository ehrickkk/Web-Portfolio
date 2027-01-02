import { useCallback, useRef, useState } from 'react'
import { readSoon } from '../engine/scroll'
import { useSteadyHeight } from '../engine/steadyHeight'
import type { Him } from '../scenes/hero/data'
import { Menu } from '../ui/Menu'
import { About } from './About'
import { Hero } from './Hero'
import css from './Opening.module.css'

/**
 * Hero and About are one movement: the camera moves back from the card to him. Both stand in the same window for a
 * moment, with About below, and they share one menu.
 */
export function Opening() {
  const run = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const tall = useRef<HTMLElement>(null)
  const him = useRef<HTMLDivElement>(null)
  const crossed = useRef(false)
  const cross = useCallback(() => {
    if (crossed.current) return
    crossed.current = true
    readSoon() // the visitor may stand where the hero still shows a little
  }, [])
  const [started, setStarted] = useState(false)
  const start = useCallback(() => setStarted(true), [])
  useSteadyHeight(run, bar, tall)

  /** the lower edge of the menu */
  const menu = useCallback(() => {
    const top = bar.current?.getBoundingClientRect().top ?? 0
    return (bar.current?.querySelector('header')?.getBoundingClientRect().bottom ?? top) - top
  }, [])
  const place = useCallback((): Him => {
    const box = him.current?.getBoundingClientRect()
    const stage = him.current?.offsetParent?.getBoundingClientRect()
    return { x: (box?.left ?? 0) - (stage?.left ?? 0), y: (box?.top ?? 0) - (stage?.top ?? 0), size: (box?.width ?? 840) / 840 }
  }, [])

  return (
    <div ref={run} className={css.run}>
      <div ref={bar} className={css.bar}>
        <Menu className={css.menu} />
      </div>
      <i ref={tall} className={css.tall} />
      <Hero menu={menu} him={place} crossed={crossed} onStart={start} />
      <About him={him} onCrossed={cross} started={started} />
    </div>
  )
}
