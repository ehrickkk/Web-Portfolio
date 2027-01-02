import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { PinField } from '../../src/scenes/hero/field.ts'
import { planHero } from '../../src/scenes/hero/plan.ts'
import { stripFor } from '../../src/scenes/hero/pins.ts'
import { Rig } from '../../src/scenes/hero/rig.ts'
import { Span } from '../../src/scenes/hero/span.ts'

const hanging = { w: 240, h: 324, arm: 190, strap: 300, z: 40, anchor: new Vector3(0, 400, 40) }
/** all pictures of a glide: where the card is, and how far its face is turned */
function glide(rig: Rig) {
  rig.glide()
  const way: { x: number; face: number }[] = [{ x: rig.centre.x, face: rig.right.x }]
  for (let i = 0; i < 200 && !rig.still; i++) {
    rig.step(1 / 60)
    way.push({ x: rig.centre.x, face: rig.right.x })
  }
  return way
}

describe('the card with reduced motion', () => {
  it('turns once in half a second, begins and ends gently, and never swings', () => {
    const rig = new Rig(hanging)
    rig.side = 1
    const way = glide(rig)
    expect(way.length).toBeGreaterThan(25)
    expect(way.length).toBeLessThan(35)
    expect(way[1].face, 'it does not jump').toBeGreaterThan(0.97)
    way.slice(1).forEach(({ face }, i) => expect(face).toBeLessThanOrEqual(way[i].face + 1e-9))
    expect(way.at(-1)!.face).toBe(-1)
    expect(Math.max(...way.map((w) => Math.abs(w.x)))).toBeLessThan(1e-6)
  })

  it('goes back to its place on the shortest way after it was dragged', () => {
    const rig = new Rig(hanging)
    rig.grab(0, 150)
    for (let i = 0; i < 40; i++) {
      rig.move(150, 0, 80)
      rig.step(1 / 60)
    }
    expect(rig.centre.x).toBeGreaterThan(80)
    const way = glide(rig)
    way.slice(1).forEach(({ x }, i) => expect(x).toBeLessThanOrEqual(way[i].x + 1e-9))
    expect(Math.min(...way.map((w) => w.x)), 'not beyond its place').toBeGreaterThan(-1e-6)
    expect(way.length).toBeLessThan(35)
    expect(rig.still).toBe(true)
  })

  it('can be picked up on its way', () => {
    const rig = new Rig(hanging)
    rig.side = 1
    rig.glide()
    for (let i = 0; i < 10; i++) rig.step(1 / 60)
    const before = rig.centre.clone()
    rig.grab(0, 150)
    rig.step(1 / 60)
    expect(rig.held).toBe(true)
    expect(rig.centre.distanceTo(before)).toBeLessThan(12)
  })
})

describe('what pushes the words', () => {
  it('is the exact edge of the card between two heights', () => {
    const span = new Span(100, 200)
    span.add([0, 0], [300, 300])
    expect(span.edges).toEqual([100, 200])
    span.add([250, 150], [250, 400], 20)
    expect(span.edges).toEqual([100, 260])
  })
  it('moves without jumps when the card turns', () => {
    const edges = Array.from({ length: 200 }, (_, i) => {
      const a = (i / 200) * 0.5
      const at = (x: number, y: number) => [400 + x * Math.cos(a) - y * Math.sin(a), 150 + x * Math.sin(a) + y * Math.cos(a)] as const
      const c = [at(-100, -140), at(100, -140), at(100, 140), at(-100, 140)]
      const span = new Span(100, 200)
      c.forEach((p, k) => span.add(p, c[(k + 1) % 4]))
      return span.edges![1]
    })
    edges.slice(1).forEach((x, i) => expect(Math.abs(x - edges[i])).toBeLessThan(0.6))
  })
  it('is nothing if no line passes there', () => {
    const span = new Span(100, 200)
    span.add([0, 300], [10, 400])
    expect(span.edges).toBeNull()
  })
})

describe('the strip with the name on a phone', () => {
  it('has room for the shadow and for lifted pins, and lies on whole pixels', () => {
    for (const [w, h] of [[320, 568], [360, 640], [393, 712], [430, 932], [768, 1024]]) {
      const plan = planHero(w, h, 64, 150)
      const cell = plan.cap / 16
      const strip = stripFor(plan, cell)
      expect(strip.top % 4).toBe(0)
      expect(plan.top - strip.top).toBeGreaterThan(Math.min(plan.top, cell * 9 + 12) - 1e-6)
      expect(strip.top + strip.height - plan.top - plan.cap).toBeGreaterThan(cell * 9 + 12)
      expect(strip.height, 'and is much smaller than the window').toBeLessThan(h / 2)
    }
  })
  it('is the whole window where the name moves with the camera', () => {
    expect(stripFor(planHero(1280, 720, 80, 90), 9)).toEqual({ top: 0, height: 720 })
  })
})

it('the pins keep still if nothing disturbs them', () => {
  const field = new PinField(true)
  const word = { width: 4, sum: new Float32Array(5 * 16) }
  const plan = planHero(1280, 720, 80, 90)
  field.size(plan, 16, [word, word])
  field.step(1 / 60, plan.apart, { pointer: null, card: null })
  expect(field.step(1 / 60, plan.apart, { pointer: null, card: null })).toEqual({ changed: false, busy: false })
})
