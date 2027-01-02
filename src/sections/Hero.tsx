import {
  useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject,
} from 'react'
import { site } from '../content'
import { afterDraw } from '../engine/loop'
import type { SceneEvent, ScenePointer } from '../engine/scene'
import { onScroll, placeIn } from '../engine/scroll'
import { useSupport } from '../engine/support'
import { useScene } from '../engine/useScene'
import type { HeroData, Him } from '../scenes/hero/data'
import suitUrl from '../scenes/hero/img/suit.webp'
import css from './Hero.module.css'

const with3D = () => import('../scenes/hero/index').then((m) => m.makeHero)
const standing = () => import('../scenes/hero/standing').then((m) => m.makeStandingHero)
const ARROWS: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
/** how much of something is left on the way from one place to another */
const left = (from: number, to: number, place: number) => {
  const t = Math.min(1, Math.max(0, (place - from) / (to - from)))
  return 1 - t * t * (3 - 2 * t)
}
/** the words at the bottom go as soon as the camera moves, and at the end the whole hero gives way to About */
const wordsLeft = (place: number) => left(0.01, 0.08, place)
const LEAVES = 0.91
const heroLeft = (place: number) => left(LEAVES, 1, place)

/** Without JavaScript nothing draws the name, so the heading shows it. */
const NO_SCRIPT = `#name{position:absolute;z-index:1;left:4cqw;top:50%;width:auto;height:auto;clip-path:none;overflow:visible;transform:translateY(-60%);font:400 clamp(2.5rem,10.5cqw,11rem)/1 Boldonse,DM,sans-serif;text-transform:uppercase;letter-spacing:0}#card,#how{display:none}`

interface Props {
  /** the lower edge of the menu, in pixels */
  menu: () => number
  /** his place in About */
  him: () => Him
  crossed: RefObject<boolean>
  /** the hero can be seen, so other things may be loaded now */
  onStart: () => void
}

export function Hero({ menu, him, crossed, onStart }: Props) {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLButtonElement>(null)
  const finger = useRef<number | null>(null)
  /** the side of the card, or none if the window has no room for it */
  const [side, setSide] = useState('el')

  const data = useMemo<HeroData>(
    () => ({
      elSide: site.card.elSide,
      portraitSide: site.card.portraitSide,
      room() {
        // Always with the line "turn the card", also while it is not shown. So the card never changes its size.
        const line = foot.current?.querySelector<HTMLElement>('#how')
        const display = line?.style.display ?? ''
        if (line) line.style.display = ''
        const height = foot.current?.offsetHeight ?? 0
        if (line) line.style.display = display
        return { bar: menu(), foot: height }
      },
      him,
      crossed: () => crossed.current,
    }),
    [menu, him, crossed],
  )
  const onEvent = useCallback((e: SceneEvent) => {
    if (e.type === 'select' && e.id) setSide(e.id)
  }, [])
  const { scene, shown, progress } = useScene<HeroData>({ section, host, data, with3D, standing, onEvent })
  const active = shown === '3d' && side !== 'none'
  const { calm } = useSupport()

  useEffect(
    () =>
      onScroll(({ height }) => {
        const box = section.current?.getBoundingClientRect()
        if (!box) return
        const stageHeight = stage.current?.offsetHeight ?? height
        const place = placeIn(box.top, box.height, stageHeight)
        progress(place)
        section.current?.classList.toggle(css.light, place > 0.5)
        // Name and role stay in the page for a screen reader, so the section itself is never hidden.
        // With reduced motion it does not follow the scrolling, it goes by itself.
        const hero = calm ? Number(place < LEAVES) : heroLeft(place)
        const before = Number(section.current?.style.opacity || 1)
        if (section.current) section.current.style.opacity = hero < 1 ? String(hero) : ''
        if (calm && hero !== before) section.current?.animate([{ opacity: before }, { opacity: hero }], 250)
        section.current?.classList.toggle(css.gone, !hero)
        const words = wordsLeft(place)
        if (foot.current) {
          foot.current.style.opacity = String(words)
          foot.current.style.visibility = words ? '' : 'hidden'
        }
        if (card.current) card.current.style.display = place > 0.03 ? 'none' : ''
      }),
    [progress, calm],
  )

  // The button lies exactly over the card, wherever it swings.
  useEffect(() => {
    if (!active) return
    const follow = () => {
      const button = card.current
      const at = scene.current?.anchors()
      if (!button || !at?.middle) return
      const [x, y] = at.middle
      const [rx, ry] = [at.right[0] - x, at.right[1] - y]
      const w = Math.hypot(rx, ry) * 2
      const h = Math.hypot(at.top[0] - x, at.top[1] - y) * 2
      button.style.width = `${w}px`
      button.style.height = `${h}px`
      button.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${Math.atan2(ry, rx)}rad)`
    }
    follow()
    return afterDraw(follow)
  }, [active, scene])

  // For the speed display: the moment when the hero can really be seen.
  useEffect(() => {
    if (shown === 'waiting') return
    onStart()
    const seen = () => {
      stop()
      performance.mark('hero-seen')
    }
    const stop = shown === '3d' ? afterDraw(seen) : () => {}
    if (shown === 'standing') seen()
    return stop
  }, [shown, onStart])

  const send = (kind: ScenePointer['kind'], e: PointerEvent) => {
    const box = stage.current?.getBoundingClientRect()
    if (!box) return
    scene.current?.pointer({
      kind, x: e.clientX - box.left, y: e.clientY - box.top, touch: e.pointerType === 'touch',
    })
  }
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button || finger.current !== null) return
    finger.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.classList.add(css.pressed)
    send('press', e)
  }
  const letGo = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== finger.current) return
    finger.current = null
    e.currentTarget.classList.remove(css.held)
    send(e.type === 'pointerup' ? 'release' : 'cancel', e)
  }
  const swing = (e: KeyboardEvent<HTMLButtonElement>) => {
    e.currentTarget.classList.remove(css.pressed)
    const arrow = ARROWS[e.key]
    if (!arrow) return
    e.preventDefault()
    scene.current?.pointer({ kind: 'push', x: arrow[0], y: arrow[1], touch: false })
  }
  const turn = () => scene.current?.select(side === 'portrait' ? 'el' : 'portrait')

  return (
    <section id="top" ref={section} className={css.run} aria-labelledby="name">
      <div
        ref={stage}
        className={css.stage}
        data-scene={shown}
        onPointerMove={(e) => {
          if (finger.current !== null && e.pointerId !== finger.current) return
          if (finger.current !== null) card.current?.classList.add(css.held)
          send('move', e)
        }}
        onPointerLeave={(e) => send('leave', e)}
      >
        <div className={css.frame}>
          <img className={css.suit} src={suitUrl} alt="" width={1920} height={1080} fetchPriority="high" />
          <div ref={host} className={css.host} />
          <h1 id="name" className={css.name}>
            {site.name}
          </h1>
          {/* On the card the role is only a picture. */}
          <p className={css.name}>{site.role}</p>
          <noscript>
            <style>{NO_SCRIPT}</style>
          </noscript>
          <button
            id="card"
            ref={card}
            className={css.card}
            type="button"
            hidden={!active}
            aria-label={site.card.label}
            onPointerDown={press}
            onPointerUp={letGo}
            onPointerCancel={letGo}
            onKeyDown={swing}
            onClick={(e) => {
              // A finger or a mouse has turned it already. This is the keyboard, or a screen reader.
              if (e.detail === 0) turn()
            }}
          />
          <div ref={foot} className={css.foot}>
            <div>
              <p className={css.say}>{site.hero.line}</p>
              <p className={css.small}>{site.hero.small}</p>
            </div>
            <p id="how" className={css.how} style={shown === 'standing' || side === 'none' ? { display: 'none' } : undefined}>
              <span>{site.hero.drag}&nbsp;</span>
              <button type="button" onClick={turn} disabled={!active}>
                {side === 'portrait' ? site.hero.turnBack : site.hero.turn}
              </button>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
