import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { NoGraphics, type MakeScene, type Scene, type SceneEvent } from './scene'
import { useSupport } from './support'

/** A scene is made this many windows before it is needed. */
const AHEAD = 1.5
/** After the 3D failed or the browser took the graphics away, wait this long before the one new try. */
const TRY_AGAIN = 1500
const TRIES = 2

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

/** What the visitor sees: nothing yet, the 3D, or the standing picture. */
export type Shown = 'waiting' | '3d' | 'standing'

/** phones have room for only a few graphics contexts, so a scene that is far away is removed there */
const isSmall = () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820

/**
 * Starts a scene when the visitor comes near, lets it sleep out of sight, and removes it.
 * Without 3D, or after it failed twice, the standing picture takes its place.
 */
export function useScene<D>({ section, host, data, with3D, standing, onEvent }: Use<D>) {
  const { known, gl, calm } = useSupport()
  const [near, setNear] = useState(false)
  const [losses, setLosses] = useState(0)
  const [resting, setResting] = useState(false)
  const [shown, setShown] = useState<Shown>('waiting')
  const scene = useRef<Scene<D> | null>(null)
  /** a standing picture that stays until the 3D is ready */
  const kept = useRef<Scene<D> | null>(null)
  const visible = useRef(true)
  const place = useRef(0)
  const latest = useRef({ data, with3D, standing, onEvent })
  useEffect(() => {
    const changed = latest.current.data !== data
    latest.current = { data, with3D, standing, onEvent }
    if (changed) scene.current?.update(data)
  })

  const use3D = gl && !resting && losses < TRIES

  /** Where the camera is. A scene that is made later begins at this place. */
  const progress = useCallback((p: number) => {
    place.current = p
    scene.current?.progress(p)
  }, [])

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
    const removeKept = () => {
      if (kept.current && kept.current === scene.current) scene.current = null
      kept.current?.dispose()
      kept.current = null
    }
    if (!known || !near || !element) {
      removeKept()
      return
    }
    let over = false
    let failed = false
    let made: Scene<D> | null = null
    let again: ReturnType<typeof setTimeout> | undefined
    let size = ''

    /** the standing picture takes over, and the 3D gets one new try */
    const fail = (e?: unknown) => {
      if (over || failed) return
      failed = true // one failure can arrive twice: as a loss, and as an error from the loading
      if (e) console.warn('The 3D failed, the standing picture takes its place.', e)
      setLosses((n) => (e instanceof NoGraphics ? TRIES : n + 1))
      if (!(e instanceof NoGraphics)) setResting(true)
    }
    const fit = (w = element.clientWidth, h = element.clientHeight) => {
      const ratio = window.devicePixelRatio || 1
      const now = `${w} ${h} ${ratio}`
      if (!made || !w || !h || now === size) return
      size = now
      try {
        made.resize(w, h, ratio)
      } catch (e) {
        if (!use3D) throw e
        fail(e)
      }
    }
    const observer = new ResizeObserver((entries) => {
      // The size that was really laid out. Later, a busy device may be between two sizes, see steadyHeight.
      const { width, height } = entries[entries.length - 1].contentRect
      clearTimeout(again)
      again = setTimeout(fit, 120, Math.round(width), Math.round(height))
    })

    const start = async () => {
      const make = await (use3D ? latest.current.with3D() : latest.current.standing())
      if (over) return
      size = `${element.clientWidth} ${element.clientHeight} ${window.devicePixelRatio || 1}`
      const fresh = await make(element, {
        data: latest.current.data,
        calm,
        place: place.current,
        again: kept.current !== null,
        onEvent(e) {
          if (over) return
          if (e.type === 'lost') fail()
          latest.current.onEvent?.(e)
        },
      })
      if (over) {
        fresh.dispose()
        return
      }
      made = scene.current = fresh
      fit()
      fresh.progress(place.current)
      fresh.awake(visible.current)
      removeKept()
      setShown(use3D ? '3d' : 'standing')
      observer.observe(element)
    }
    start().catch((e: unknown) => {
      if (use3D) fail(e)
      else console.warn('The standing picture failed too.', e)
    })
    return () => {
      over = true
      clearTimeout(again)
      observer.disconnect()
      if (!made) return
      if (!use3D) {
        kept.current = made // still shown, and still told where the camera is
        return
      }
      made.dispose()
      if (scene.current === made) scene.current = null
      setShown('waiting')
    }
  }, [host, known, near, use3D, calm])

  // When the section itself goes away, nothing stays. This must stand after the effect above.
  useEffect(
    () => () => {
      kept.current?.dispose()
      kept.current = scene.current = null
      setShown('waiting')
    },
    [],
  )

  useEffect(() => {
    if (!resting) return
    const timer = setTimeout(() => setResting(false), TRY_AGAIN)
    return () => clearTimeout(timer)
  }, [resting])

  return { scene, shown: near ? shown : ('waiting' as const), progress }
}
