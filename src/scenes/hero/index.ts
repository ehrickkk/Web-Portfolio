import { drawLoop } from '../../engine/loop'
import type { MakeScene, Scene, ScenePointer } from '../../engine/scene'
import { clamp } from '../shared/math'
import { Camera } from './camera'
import { Card, type Side } from './card'
import type { HeroData } from './data'
import { layersWith3D, setUpright } from './layers'
import { Pins } from './pins'
import { planHero, type Plan } from './plan'
import { Suit } from './suit'
import { Words } from './words'

/** milliseconds in which the name stands together, before the card falls */
const WAIT = 1150
/** a card that stops harder than this sends a ripple through cloth and pins */
const HARD = 330
/** a press that moves less than this is a tap, not a drag */
const TAP = 8
/** what the arrow keys do to the card */
const PUSH = { side: 5200, up: 6500, down: 3000 }

/** Numbers for the tests and the speed display. */
export interface HeroProbe {
  drawn(): { suit: number; pins: number }
  moving(): boolean
}

class Hero implements Scene<HeroData> {
  private readonly loop = drawLoop((seconds, now) => this.frame(seconds, now))
  private readonly camera: Camera
  private readonly calm: boolean
  private plan: Plan
  private room: HeroData['room']
  private readonly words: Words
  private readonly suit: Suit
  private readonly pins: Pins
  private readonly card: Card
  private readonly made: ReturnType<typeof layersWith3D>
  /** seconds since the name began to rise */
  private age = 0
  private lastSpeed = 0
  private quiet = 0
  private moved = false
  private alive = false
  private cameraMoved = false
  private pointerAt: { x: number; y: number } | null = null
  private press: { x: number; y: number; point: [number, number]; far: number } | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private waiting = false

  constructor(
    made: ReturnType<typeof layersWith3D>, parts: { suit: Suit; pins: Pins; card: Card; words: Words }, plan: Plan,
    data: HeroData, calm: boolean,
  ) {
    this.made = made
    this.suit = parts.suit
    this.pins = parts.pins
    this.card = parts.card
    this.words = parts.words
    this.plan = plan
    this.room = data.room
    this.calm = calm
    this.camera = new Camera(made.layers, calm)
    setUpright(made.layers, plan.upright)
  }

  /** The name rises, then the card falls between the two words. Or everything stands in its place at once. */
  play() {
    clearTimeout(this.timer)
    this.waiting = false
    if (this.calm || this.camera.place > 0.001) {
      this.standStill('el')
      return
    }
    this.age = 0
    this.card.hide()
    this.words.together()
    this.pins.start()
    this.waiting = true
    this.timer = setTimeout(() => {
      this.waiting = false
      this.card.fall()
      this.loop.poke()
    }, WAIT)
    this.loop.poke()
  }

  private standStill(side: Side) {
    this.age = 9
    this.card.rest(side)
    this.words.settle()
    this.pins.settle()
    this.loop.poke()
  }

  resize(width: number, height: number, pixelRatio: number) {
    const { bar, foot } = this.room()
    this.plan = planHero(width, height, bar, foot)
    setUpright(this.made.layers, this.plan.upright)
    clearTimeout(this.timer)
    this.waiting = false
    this.card.resize(this.plan, pixelRatio)
    this.suit.size(width, height, pixelRatio)
    this.words.size(this.plan)
    this.pins.size(this.plan, pixelRatio)
    this.standStill(this.card.side)
    this.progress(this.camera.place)
  }

  progress(place: number) {
    const { card, pins } = this
    pins.camera = this.camera.move(place, this.plan, this.words.left)
    // Nobody sees the card any more: do not draw it.
    const visible = place < 0.43
    if (card.stage.scene.visible !== visible) {
      card.stage.scene.visible = visible
      if (visible) this.loop.poke()
    }
    if (this.alive) this.cameraMoved = true
    else pins.draw(true)
  }

  update(data: HeroData) {
    this.room = data.room
    this.card.update(data)
    this.loop.poke()
  }

  select(id: string | null) {
    if (id === null || id === this.card.side) return
    this.card.turn(1)
    this.loop.poke()
  }

  pointer(e: ScenePointer) {
    const { card, plan } = this
    const { place } = this.camera
    if (e.kind === 'push') {
      const [x, y] = [e.x * PUSH.side, -e.y * (e.y < 0 ? PUSH.up : PUSH.down)]
      if (!this.calm) card.rig.push(x, y)
    } else if (e.kind === 'leave') {
      this.pointerAt = null
    } else {
      this.pointerAt = e.touch ? null : { x: e.x, y: e.y }
      card.lookAt(e.x / plan.width, e.y / plan.height)
      if (e.kind === 'press') this.press = { x: e.x, y: e.y, point: card.pointOn(e.x, e.y), far: 0 }
      else if (e.kind === 'move') this.drag(e)
      else this.letGo(e)
      if (e.kind === 'move' && !this.press && place >= 0.2) return
    }
    this.loop.poke()
  }

  private drag(e: ScenePointer) {
    const p = this.press
    if (!p) return
    p.far = Math.max(p.far, Math.hypot(e.x - p.x, e.y - p.y))
    if (p.far < TAP || this.waiting) return
    if (!this.card.rig.held) this.card.rig.grab(...p.point)
    this.card.dragTo(e.x, e.y)
  }

  private letGo(e: ScenePointer) {
    const p = this.press
    this.press = null
    if (!p) return
    if (this.card.rig.held) this.card.rig.release()
    else if (e.kind === 'release' && p.far < TAP) this.card.turn(e.x < this.card.outline().middle[0] ? -1 : 1)
  }

  anchors() {
    return { ...this.card.outline() }
  }

  awake(on: boolean) {
    this.loop.awake(on)
  }

  /** One picture of everything. Says whether something still moves. */
  private frame(seconds: number, now: number): boolean {
    const { card, suit, pins, words, plan, calm } = this
    const { place } = this.camera
    const { rig, size } = card
    if (this.age > 1.4) {
      suit.pace(now)
      pins.pace(now)
    }
    this.age += seconds
    const cardBusy = card.step(seconds)
    const wordsBusy = words.step(seconds, card.span, this.age)
    const centre = card.stage.px(rig.centre)
    const clip = card.stage.px(rig.clip)
    const moving = !rig.still
    if (!calm) this.ripple(seconds, centre)

    // The lamp follows the pointer. Without one it rests at the upper left and swings a little with the card.
    const swing = centre[0] - size.cx
    const lamp =
      this.pointerAt && !plan.upright
        ? this.pointerAt
        : { x: plan.width * (plan.upright ? 0.2 : 0.3) - swing * 0.9, y: plan.height * 0.17 }
    const suitBusy = suit.step(
      seconds,
      { ...lamp, card: size, nowX: size.cx + swing * 0.05, strapWidth: size.strap, clip: [clip[0], clip[1]] },
      calm,
    )
    if (place < 0.1) suit.draw(wordsBusy || moving || this.moved)

    let pinsBusy = false
    if (place < 0.999)
      pinsBusy = pins.step(seconds, words.left, {
        lamp: [suit.lamp.x, suit.lamp.y],
        pointer: place < 0.02 ? this.pointerAt : null,
        card:
          moving || this.moved
            ? { x: centre[0], y: centre[1], w: size.w, h: size.h, cos: -rig.down.y, sin: rig.down.x }
            : null,
      })
    this.moved = moving
    if (place > 0.001 && place < 0.35) {
      pins.camera = this.camera.move(place, plan, words.left)
      this.cameraMoved = true
    }
    pins.draw(this.cameraMoved)
    this.cameraMoved = false
    card.draw()
    this.alive = wordsBusy || suitBusy || pinsBusy || moving
    return this.alive || cardBusy
  }

  private ripple(seconds: number, centre: [number, number, number]) {
    const { speed } = this.card.rig
    const jolt = Math.abs(speed - this.lastSpeed)
    this.lastSpeed = speed
    this.quiet -= seconds
    if (jolt <= HARD || this.quiet > 0) return
    this.quiet = 0.32
    const strength = clamp(jolt / 900, 0.3, 1)
    this.suit.ripple(centre[0], centre[1], strength)
    if (this.age > 1.3) this.pins.ripple(centre[0], centre[1], strength)
  }

  /** for the tests */
  get probe(): HeroProbe {
    return {
      drawn: () => ({ suit: this.suit.drawn, pins: this.pins.drawn }),
      moving: () => this.alive || this.waiting,
    }
  }

  dispose() {
    clearTimeout(this.timer)
    this.loop.stop()
    this.made.layers.root.remove()
    this.card.dispose()
    this.suit.dispose()
    this.pins.dispose()
  }
}

export const makeHero: MakeScene<HeroData> = async (host, { data, calm, onEvent }) => {
  const made = layersWith3D(host)
  const { clientWidth, clientHeight } = host
  const ratio = window.devicePixelRatio || 1
  const { bar, foot } = data.room()
  const plan = planHero(clientWidth, clientHeight, bar, foot)
  const open: { dispose(): void }[] = []
  try {
    const suit = new Suit(made.suit)
    open.push(suit)
    suit.size(clientWidth, clientHeight, ratio)
    const tell = (side: Side) => onEvent({ type: 'select', id: side })
    const card = await Card.make(made.card, data, plan, ratio, calm, tell)
    open.push(card)
    const words = new Words(made.layers.words, plan, calm)
    const pins = new Pins(made.pins, plan, ratio, calm)
    open.push(pins)

    let lost = false
    for (const canvas of [made.suit, made.pins, made.card])
      canvas.addEventListener('webglcontextlost', () => {
        // dispose() gives the graphics back on purpose. Only a loss that nobody asked for is news.
        if (lost || !made.layers.root.isConnected) return
        lost = true
        onEvent({ type: 'lost' })
      })
    const hero = new Hero(made, { suit, pins, card, words }, plan, data, calm)
    hero.play()
    made.layers.show()
    onEvent({ type: 'ready' })
    return hero
  } catch (e) {
    for (const part of open) part.dispose()
    made.layers.root.remove()
    throw e
  }
}
