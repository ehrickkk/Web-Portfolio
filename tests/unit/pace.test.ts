import { afterEach, describe, expect, it, vi } from 'vitest'
import { drawLoop, picturesDrawn } from '../../src/engine/loop.ts'

/** A small browser: pictures come when the test says so. */
function browser() {
  let next: ((now: number) => void)[] = []
  const listeners = new Map<string, () => void>()
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => next.push(f))
  vi.stubGlobal('document', {
    hidden: false,
    addEventListener: (n: string, f: () => void) => listeners.set(n, f),
    removeEventListener: (n: string) => listeners.delete(n),
  })
  return {
    picture(now: number) {
      const due = next
      next = []
      for (const f of due) f(now)
    },
    waiting: () => next.length,
    listeners,
  }
}
afterEach(() => vi.unstubAllGlobals())

describe('the drawing loop', () => {
  it('sleeps after the last movement, and a pause is not a slow picture', () => {
    const b = browser()
    const took: number[] = []
    let moving = true
    const loop = drawLoop((_, t) => (took.push(t), moving))
    for (let i = 1; i <= 5; i++) b.picture(i * 16)
    moving = false
    for (let i = 6; b.waiting(); i++) b.picture(i * 16)
    const before = picturesDrawn()
    b.picture(5000)
    expect(picturesDrawn()).toBe(before)
    loop.poke()
    b.picture(9000)
    expect(took.at(-1)).toBe(0)
    expect(Math.max(...took)).toBe(16)
    loop.stop()
    b.picture(9016) // the picture that was already asked for
    expect(b.waiting()).toBe(0)
    expect(b.listeners.size).toBe(0)
  })
  it('draws nothing out of sight, and goes on afterwards', () => {
    const b = browser()
    let drawn = 0
    const loop = drawLoop(() => !!++drawn)
    b.picture(16)
    loop.awake(false)
    b.picture(32)
    loop.poke()
    b.picture(48)
    expect(drawn).toBe(1)
    loop.awake(true)
    b.picture(64)
    expect(drawn).toBe(2)
    loop.stop()
    b.picture(80)
  })
})
