import { useEffect, useRef, useState, type RefObject } from 'react'
import type { MakeScene, Scene, SceneEvent } from './scene'
import { useSupport } from './support'

/** A scene is made this many windows before it is needed. */
const AHEAD = 1.5
/** After the browser took the graphics away, wait this long before the one new try. */
const TRY_AGAIN = 1500

interface Use<D> {
  /** the section, and the element in it that the scene fills */
  section: RefObject<HTMLElement | null>
  host: RefObject<HTMLElement | null>
  data: D
  /** loaded only when they are needed, so the words of the page never wait for 3D */
  with3D: () => Promise<MakeScene<D>>
  standing: () => Promise<MakeScene<D>>
  onEvent?: (e: SceneEvent) => void
}

/** phones have room for only a few graphics contexts, so a scene that is far away is removed there */
const isSmall = () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820

/**
 * Starts a scene when the visitor comes near, lets it sleep out of sight, and removes it.
 * Without 3D, or after the graphics were lost twice, the standing picture takes its place.
 */
export function useScene<D>({ section, host, data, with3D, standing, onEvent }: Use<D>) {
  const { known, gl, calm } = useSupport()
  const [near, setNear] = useState(false)
  const [losses, setLosses] = useState(0)
  const [broken, setBroken] = useState(false)
  const [resting, setResting] = useState(false)
  const scene = useRef<Scene<D> | null>(null)
  const visible = useRef(true)
  const latest = useRef({ data, with3D, standing, onEvent })
  useEffect(() => {
    latest.current = { data, with3D, standing, onEvent }
  })

  const use3D = gl && !broken && !resting && losses < 2

  useEffect(() => {
    const element = section.current
    if (!element) return
    const watch = (margin: string, tell: (inside: boolean) => void) => {
      const observer = new IntersectionObserver((entries) => tell(entries[entries.length - 1].isIntersecting), {
        rootMargin: margin,
      })
      observer.observe(element)
      return observer
    }
    const both = [
      watch(`${AHEAD * 100}% 0px`, (inside) => setNear((before) => inside || (before && !isSmall()))),
      watch('0px', (inside) => {
        visible.current = inside
        scene.current?.awake(inside)
      }),
    ]
    return () => both.forEach((o) => o.disconnect())
  }, [section])

  useEffect(() => {
    const element = host.current
    if (!known || !near || !element) return
    let over = false
    let made: Scene<D> | null = null
    let again: ReturnType<typeof setTimeout> | undefined
    let size = ''

    const fit = () => {
      const { clientWidth: w, clientHeight: h } = element
      const ratio = window.devicePixelRatio || 1
      const now = `${w} ${h} ${ratio}`
      if (!made || !w || !h || now === size) return
      size = now
      made.resize(w, h, ratio)
    }
    const later = () => {
      clearTimeout(again)
      again = setTimeout(fit, 120)
    }
    const observer = new ResizeObserver(later)

    const start = async () => {
      const first = latest.current
      const make = await (use3D ? first.with3D() : first.standing())
      if (over) return
      size = `${element.clientWidth} ${element.clientHeight} ${window.devicePixelRatio || 1}`
      const scene_ = await make(element, {
        data: latest.current.data,
        calm,
        onEvent(e) {
          if (over) return
          if (e.type === 'lost') {
            setLosses((n) => n + 1)
            setResting(true)
          }
          latest.current.onEvent?.(e)
        },
      })
      if (over) {
        scene_.dispose()
        return
      }
      made = scene.current = scene_
      if (!use3D) size = '' // the standing picture is laid out by its first size
      fit()
      scene_.awake(visible.current)
      observer.observe(element)
    }
    start().catch((e: unknown) => {
      if (over) return
      console.warn('The 3D could not start, the standing picture takes its place.', e)
      if (use3D) setBroken(true)
    })
    return () => {
      over = true
      clearTimeout(again)
      observer.disconnect()
      made?.dispose()
      if (scene.current === made) scene.current = null
    }
  }, [host, known, near, use3D, calm])

  useEffect(() => {
    if (!resting) return
    const timer = setTimeout(() => setResting(false), TRY_AGAIN)
    return () => clearTimeout(timer)
  }, [resting])

  return { scene, flat: known && !use3D, calm }
}
