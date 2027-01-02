import {
  CircleGeometry, Color, Curve, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, PCFSoftShadowMap, Shape, TubeGeometry, Vector3,
  type MeshPhysicalMaterial, type WebGLRenderTarget,
} from 'three'
import { pause, soon } from '../shared/canvas'
import { cloth } from '../shared/cloth'
import { drawMark, MARK_HEIGHT, MARK_WIDTH } from '../shared/mark'
import { clamp, mix } from '../shared/math'
import { bow, CHROME, face, markHoles, metal, plate, printPhoto, roundRect, trash } from '../shared/metal'
import { Stage } from '../shared/stage'
import { studio } from '../shared/studio'
import portraitUrl from './img/portrait.webp'
import type { Plan } from './plan'
import { Rig, type Hanging } from './rig'
import { CardShadow } from './shadow'
import { Strap, StrapShadow } from './strap'

const FONT = 'DM,Helvetica,Arial,sans-serif'
const DISTANCE = 1500
/** how far the card hangs in front of the suit */
const DEPTH = 36
/** seconds after the start of the fall until the card turns once */
const TURN_AFTER = 0.62
const LIGHT_FROM = new Vector3(-0.42, 0.74, 0.72)
const LIGHT_LEVEL = 1.15
/** length of strap after which the woven EL comes again */
const STRAP_REPEAT = 168

const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

export type Side = 'el' | 'portrait'
export interface CardWords {
  elSide: readonly [name: string, role: string]
  portraitSide: readonly [string, string]
}

interface Size {
  w: number
  h: number
  /** corner */
  r: number
  /** thickness of one plate, and of the black core between them */
  t: number
  core: number
  /** width of the strap */
  strap: number
  cx: number
  cy: number
}

/** The ring that connects the card with the strap: an oval with flat sides. */
class Oval extends Curve<Vector3> {
  private readonly w: number
  private readonly h: number
  constructor(w: number, h: number) {
    super()
    this.w = w
    this.h = h
  }
  override getPoint(u: number, out = new Vector3()) {
    const c = Math.cos(u * Math.PI * 2)
    const s = Math.sin(u * Math.PI * 2)
    return out.set(
      (Math.sign(c) * Math.abs(c) ** 0.72 * this.w) / 2,
      (Math.sign(s) * Math.abs(s) ** 0.55 * this.h) / 2,
      0,
    )
  }
}

/**
 * The ID card: two plates of polished chrome, screwed to a black core, on a woven strap. Words and mark are cut or
 * printed into the metal, so a screen reader and a browser without 3D get them from React instead.
 */
export class Card {
  readonly stage: Stage
  readonly rig: Rig
  size!: Size
  private words: CardWords
  private readonly photo: HTMLImageElement
  private readonly calm: boolean
  private readonly tell: (side: Side) => void
  private readonly light = new DirectionalLight('#fffaf0', LIGHT_LEVEL)
  private readonly room: WebGLRenderTarget
  private readonly mirror: WebGLRenderTarget
  private body!: Group
  /** the metal end of the strap */
  private cap!: Group
  private strap!: Strap
  private strapShadow!: StrapShadow
  private shadow!: CardShadow
  /** size of the card at its depth */
  private scale = 1
  private pixelRatio = 1
  private told: Side | null = null
  private hidden = false
  private turnIn = 0
  private readonly look = { x: 0.35, y: 0.4, toX: 0.35, toY: 0.4 }
  private readonly matrix = new Matrix4()

  /** Waits for the font and the portrait, because both are printed on the card. */
  static async make(
    canvas: HTMLCanvasElement, words: CardWords, plan: Plan, pixelRatio: number, calm: boolean,
    tell: (side: Side) => void,
  ): Promise<Card> {
    const photo = new Image()
    photo.src = portraitUrl
    await soon([photo.decode(), ...[500, 600].map((w) => document.fonts.load(`${w} 40px DM`))])
    const stage = new Stage(canvas, DISTANCE)
    const lights: WebGLRenderTarget[] = []
    try {
      const { renderer } = stage
      lights.push(studio(renderer, { warm: [1, 0.998, 0.985], floor: [0.16, 0.16, 0.16], dark: 0.1, level: 1.05, sheen: true }))
      await pause()
      // A mirror needs something dark to reflect.
      lights.push(studio(renderer, { floor: [0.42, 0.41, 0.38], dark: 0.19, level: 0.92 }))
      await pause()
      return new Card(stage, lights[0], lights[1], photo, words, plan, pixelRatio, calm, tell)
    } catch (e) {
      for (const light of lights) light.dispose()
      stage.dispose()
      throw e
    }
  }

  private constructor(
    stage: Stage, room: WebGLRenderTarget, mirror: WebGLRenderTarget, photo: HTMLImageElement, words: CardWords,
    plan: Plan, pixelRatio: number, calm: boolean, tell: (side: Side) => void,
  ) {
    this.room = room
    this.mirror = mirror
    this.photo = photo
    this.words = words
    this.calm = calm
    this.tell = tell
    this.stage = stage
    const { renderer, scene } = this.stage
    scene.environment = this.room.texture
    scene.add(this.light, this.light.target)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap
    this.light.castShadow = true
    this.light.shadow.mapSize.set(1024, 1024)
    this.light.shadow.bias = -0.0006
    this.light.shadow.normalBias = 0.4
    this.rig = new Rig(this.measure(plan, pixelRatio))
    this.build()
    this.pose()
  }

  // ---------------------------------------------------------------- size

  private measure(plan: Plan, pixelRatio: number): Hanging {
    this.pixelRatio = pixelRatio
    this.stage.size(plan.width, plan.height, pixelRatio)
    const w = Math.round(plan.card.w)
    this.size = {
      w,
      h: Math.round(w * 1.35),
      r: w * 0.068,
      t: clamp(w * 0.0115, 2.2, 3.8),
      core: clamp(w * 0.017, 3, 5.5),
      strap: Math.round(plan.card.strap || clamp(w * 0.155, 26, 58)),
      cx: plan.card.cx,
      cy: plan.card.cy,
    }
    const { h, cx, cy } = this.size
    const k = (this.scale = (DISTANCE - DEPTH) / DISTANCE)
    const centre = this.stage.at(cx, cy, DEPTH)
    const top = this.stage.at(cx, -30, DEPTH).y
    const arm = this.lift() * k
    return { w: w * k, h: h * k, arm, z: DEPTH, anchor: vec(centre.x, top, DEPTH), strap: top - (centre.y + arm) }
  }

  /** From the middle of the card to the end of the strap. */
  private lift(): number {
    const { w, h } = this.size
    return h / 2 + w * 0.08 * 0.38 + w * 0.15 - w * 0.02
  }

  resize(plan: Plan, pixelRatio: number) {
    this.rig.hang(this.measure(plan, pixelRatio))
    this.build()
    this.rest(this.facing)
  }

  update(words: CardWords) {
    this.words = words
    this.build()
    this.pose()
  }

  /** the side that is in front now */
  private get side(): Side {
    return this.rig.side ? 'portrait' : 'el'
  }

  /** the side the page was told about. While the card falls, this is already the side it will rest on */
  get facing(): Side {
    return this.told ?? this.side
  }

  // ---------------------------------------------------------------- what is printed on the metal

  private get margin() {
    return this.size.w * 0.1
  }

  private write(
    ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: number, spacing = 0,
  ) {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.textAlign = 'left'
    ctx.letterSpacing = `${spacing * size}px`
    ctx.fillText(text, x, y)
  }

  /** Dark rings in which the four screws sit. */
  private screwSeats(ctx: CanvasRenderingContext2D) {
    const { w, h } = this.size
    const q = w * 0.062
    const r = w * 0.024
    for (const x of [q, w - q])
      for (const y of [q, h - q]) {
        ctx.save()
        ctx.globalAlpha = 0.55
        ctx.beginPath()
        ctx.arc(x, y, r * 1.32, 0, 7)
        ctx.arc(x, y, r * 0.9, 0, 7, true)
        ctx.fill()
        ctx.restore()
      }
  }

  private printElSide(ctx: CanvasRenderingContext2D) {
    const { w, h } = this.size
    const [name, role] = this.words.elSide
    this.screwSeats(ctx)
    this.write(ctx, name, this.margin - w * 0.008, h * 0.85, w * 0.135, 600, -0.025)
    this.write(ctx, role, this.margin, h * 0.909, w * 0.07, 500, -0.005)
  }

  private printPortraitSide(ctx: CanvasRenderingContext2D) {
    const { w, h } = this.size
    const width = w - 2 * this.margin
    const height = h * 0.64
    const part = 700 // width of the part of the photo that is used
    const partHeight = (part * height) / width
    this.screwSeats(ctx)
    printPhoto(
      ctx, this.photo, [30, 760 - partHeight, part, partHeight], [this.margin, h * 0.075, width, height], this.detail,
    )
    const lines = this.words.portraitSide
    const first = 0.06 * w
    ctx.font = `600 ${first}px ${FONT}`
    ctx.letterSpacing = '0px'
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    const size = first * Math.min(1.08, width / widest)
    lines.forEach((line, i) => this.write(ctx, line, this.margin, h * (0.838 + i * 0.058), size, 600))
  }

  private get detail() {
    return Math.min(2.6, this.pixelRatio * 1.35 + 0.55)
  }

  // ---------------------------------------------------------------- the parts

  private build() {
    this.clear()
    const { w, h, r } = this.size
    const { scene } = this.stage
    this.body = new Group()
    this.cap = new Group()
    this.body.matrixAutoUpdate = this.cap.matrixAutoUpdate = false
    this.addPlates()
    this.addScrews()
    this.addHook()
    this.makeStrap()
    const narrow = this.stage.width < 600
    this.strapShadow = new StrapShadow(
      this.strap,
      narrow
        ? { strength: 0.4, grow: 3, light: [-0.12, 0.62, 1] } // little room: keep the shadow off the L
        : { strength: 0.6, grow: 7, light: [-0.34, 0.62, 1] },
    )
    this.shadow = new CardShadow({ w, h, r, strength: 0.8 })
    scene.add(this.strap.mesh, this.strapShadow.mesh, this.shadow.mesh, this.body, this.cap)
    for (const group of [this.body, this.cap])
      group.traverse((part) => {
        if (part instanceof Mesh) part.castShadow = part.receiveShadow = true
      })
    const view = this.light.shadow.camera
    const reach = h * 0.72
    view.left = view.bottom = -reach
    view.right = view.top = reach
    view.near = 10
    view.far = 1400
    view.updateProjectionMatrix()
    this.light.shadow.radius = 2.2
    // A hard throw stays in the window.
    this.rig.throwLimit = clamp(Math.min(this.stage.width * 1.7, this.stage.height * 1.6), 560, 1500)
  }

  private clear() {
    if (!this.body) return
    const parts = [this.body, this.cap, this.strap.mesh, this.strapShadow.mesh, this.shadow.mesh]
    this.stage.scene.remove(...parts)
    trash(...parts)
  }

  private addPlates() {
    const { w, h, r, t, core } = this.size
    const { renderer } = this.stage
    const printed = (draw: (ctx: CanvasRenderingContext2D) => void): MeshPhysicalMaterial => {
      const material = face(renderer, { w, h, scale: this.detail, draw, frostFrom: h * 0.742 })
      material.envMap = this.mirror.texture
      return material
    }
    const bevel = Math.min(1.7, t * 0.46)
    const z = core / 2 + t / 2
    const dark = new MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.7, metalness: 0, envMapIntensity: 0.4 })
    // what you see through the cut-out mark
    const ground = new MeshStandardMaterial({ color: '#1f1f1e', roughness: 0.62, metalness: 0, envMapIntensity: 0.55 })
    const markWidth = w - 2 * this.margin
    const mark = { top: h * 0.235, height: (markWidth * MARK_HEIGHT) / MARK_WIDTH }
    const elPlate = new Mesh(
      plate({ w, h, r, depth: t, bevel, holes: markHoles(-w / 2 + this.margin, h / 2 - mark.top, markWidth), seg: 14 }),
      [printed((c) => this.printElSide(c)), dark, metal(CHROME.edge, CHROME.edgeRough)],
    )
    elPlate.position.z = z
    const portraitPlate = new Mesh(
      plate({ w, h, r, depth: t, bevel, seg: 14 }),
      [printed((c) => this.printPortraitSide(c)), dark, metal(CHROME.edge, CHROME.edgeRough)],
    )
    portraitPlate.position.z = -z
    portraitPlate.rotation.y = Math.PI
    const middle = new Mesh(
      plate({ w: w - 3, h: h - 3, r: r - 1.5, depth: core + 0.4, bevel: 0.3, seg: 12 }),
      [ground, dark, dark],
    )
    this.body.add(elPlate, portraitPlate, middle)
  }

  private addScrews() {
    const { w, h, t, core } = this.size
    const q = w * 0.062
    const z = core / 2 + t - 0.2
    for (const x of [-w / 2 + q, w / 2 - q])
      for (const y of [-h / 2 + q, h / 2 - q]) this.body.add(this.screw(x, y, z), this.screw(x, y, -z))
  }

  private screw(x: number, y: number, z: number): Group {
    const r = this.size.w * 0.024
    const shape = new Shape()
    shape.absarc(0, 0, r, 0, Math.PI * 2)
    const hex = new Path()
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3 * x
      if (i) hex.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5)
      else hex.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5)
    }
    shape.holes = [hex]
    const b = r * 0.22
    const head = new Mesh(
      new ExtrudeGeometry(shape, {
        depth: r * 0.16, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3,
        curveSegments: 20,
      }),
      metal('#dfe0e0', 0.2),
    )
    const hole = new Mesh(new CircleGeometry(r * 0.55, 6), new MeshBasicMaterial({ color: '#070707' }))
    hole.position.z = 0.1
    const screw = new Group()
    screw.add(head, hole)
    screw.position.set(x, y, z)
    if (z < 0) screw.rotation.y = Math.PI
    return screw
  }

  /** Lug at the top edge, ring, pin and the metal end of the strap. */
  private addHook() {
    const { w, h, core, strap } = this.size
    const soft = metal('#b9bbbb', 0.3)
    const bright = () => metal('#d6d8d8', 0.16)
    const lw = w * 0.19
    const lh = w * 0.08
    const slot = roundRect(new Path(), -lw * 0.31, -lh * 0.1, lw * 0.62, lh * 0.34, lh * 0.17)
    const lug = new Mesh(
      bow(plate({ w: lw, h: lh, r: lh * 0.36, depth: core + 1.4, bevel: 1.1, holes: [slot], seg: 10 }), lw, lh, 0.5, 1.6),
      [soft, soft, bright()],
    )
    lug.position.y = h / 2 + lh * 0.3
    const rh = w * 0.15
    const ring = new Mesh(new TubeGeometry(new Oval(w * 0.085, rh), 64, w * 0.0135, 12, true), metal('#e2e3e3', 0.13))
    ring.position.y = h / 2 + lh * 0.38 + rh / 2 - w * 0.012
    ring.rotation.y = 0.95
    this.body.add(lug, ring)

    const post = new Mesh(new CylinderGeometry(w * 0.02, w * 0.027, w * 0.07, 22), metal('#d6d7d7', 0.16))
    post.position.y = -w * 0.026
    const fh = w * 0.1
    const ferrule = new Mesh(
      bow(plate({ w: strap + 7, h: fh, r: 3, depth: w * 0.042, bevel: 1.6, seg: 8 }), strap, fh, 0.7, 1.9),
      [soft, soft, bright()],
    )
    ferrule.position.y = w * 0.046
    this.cap.add(post, ferrule)
  }

  private makeStrap() {
    const w = this.size.strap
    const weave = (lines: boolean) =>
      cloth(this.stage.renderer, {
        w, len: STRAP_REPEAT, scale: 2.4, base: '#2b2b2a', ink: '#e9e4d6', pick: 2.6,
        draw: (ctx) => {
          drawMark(ctx, w * 0.2, STRAP_REPEAT / 2 - w * 0.16, w * 0.6)
          if (!lines) return
          ctx.globalAlpha = 0.2
          ctx.fillRect(w * 0.075, 0, 0.8, STRAP_REPEAT)
          ctx.fillRect(w * 0.925 - 0.8, 0, 0.8, STRAP_REPEAT)
        },
      })
    this.strap = new Strap({
      width: w, thick: 2.2, repeat: STRAP_REPEAT, front: weave(true), back: weave(false),
      edge: new MeshStandardMaterial({ color: new Color('#313130'), roughness: 0.95 }),
    })
  }

  // ---------------------------------------------------------------- movement

  /** Puts card, strap and light where the physics says. */
  private pose() {
    const { rig, matrix: M, scale: k, strap } = this
    const size = vec(k, k, k)
    rig.basis(M).scale(size)
    this.body.matrix.copy(M)
    this.body.matrixWorldNeedsUpdate = true
    const across = vec(1, 0, 0).addScaledVector(rig.down, -rig.down.x)
    if (across.lengthSq() < 0.02) across.copy(rig.right)
    across.normalize()
    strap.width = this.size.strap * k
    strap.update(rig.beads.map((b) => b.clone()), across, strap.repeat * k)
    this.strapShadow.update()
    this.shadow.update(rig)
    const up = rig.down.clone().negate()
    M.makeBasis(across, up, vec().crossVectors(across, up)).setPosition(rig.clip).scale(size)
    this.cap.matrix.copy(M)
    this.cap.matrixWorldNeedsUpdate = true
    // A tilted plate looks straight into a lamp: keep the metal from washing out.
    this.stage.scene.environmentIntensity = 1 - 0.45 * clamp(Math.abs(rig.down.x) / 0.6)
    this.light.intensity = LIGHT_LEVEL - 0.85 * clamp(rig.down.x / 0.5)
    this.light.target.position.copy(rig.centre)
    this.light.position.copy(rig.centre).addScaledVector(LIGHT_FROM, 700)
  }

  /** One picture. Says whether the card or its light still moves. */
  step(seconds: number): boolean {
    const { rig, look } = this
    const ease = Math.min(1, seconds * 6)
    look.x += (look.toX - look.x) * ease
    look.y += (look.toY - look.y) * ease
    this.stage.scene.environmentRotation.set((look.y - 0.5) * 0.34, -(look.x - 0.5) * 0.62, 0)
    const busy = !rig.still
    if (this.turnIn > 0 && (this.turnIn -= seconds) <= 0) rig.flip(rig.centre.x < rig.anchor.x ? 1 : -1)
    if (!this.hidden && this.turnIn <= 0 && this.told && this.side !== this.told) this.say(this.side)
    rig.step(seconds)
    this.pose()
    return busy || Math.abs(look.toX - look.x) + Math.abs(look.toY - look.y) > 0.001
  }

  /** The studio turns a little with the pointer. 0 to 1 across the window. */
  lookAt(x: number, y: number) {
    this.look.toX = x
    this.look.toY = y
  }

  private say(side: Side) {
    this.told = side
    this.tell(side)
  }

  turn(direction: number) {
    if (this.hidden) return
    // Pressed while it falls: the portrait is what you see, so the portrait stays.
    if (this.turnIn > 0) this.turnIn = 0
    else if (this.calm) {
      this.rig.side = this.rig.side ? 0 : 1
      this.glide()
    } else this.rig.flip(direction)
    this.say(this.side)
  }

  /** For reduced motion: goes to its place on the shortest way, without swinging. */
  glide() {
    this.rig.glide()
  }

  /** Falls in with the portrait in front and turns once, so both sides are seen before it rests. */
  fall() {
    this.hidden = false
    const { rig } = this
    rig.side = 1
    rig.dropFrom((Math.random() < 0.5 ? -1 : 1) * (24 + Math.random() * 46), (Math.random() - 0.5) * 260)
    rig.right.set(-1, 0, 0)
    this.turnIn = TURN_AFTER
    this.say('el')
  }

  /** Out of sight until it falls. */
  hide() {
    this.hidden = true
    this.turnIn = 0
    this.rig.hide(this.stage.height * 3)
  }

  /** Hangs still and shows this side, whatever was going on. */
  rest(side: Side) {
    this.turnIn = 0
    this.hidden = false
    this.rig.side = side === 'portrait' ? 1 : 0
    this.rig.rest()
    this.pose()
    this.say(side)
  }

  // ---------------------------------------------------------------- the hand

  /** The point of the card under these pixels, across and along. */
  pointOn(px: number, py: number): [u: number, v: number] {
    const { rig } = this
    const p = this.stage.at(px, py, rig.centre.z).sub(rig.clip)
    return [clamp(p.dot(rig.right), -rig.w / 2, rig.w / 2), clamp(p.dot(rig.down), 0, rig.arm + rig.h / 2)]
  }

  dragTo(px: number, py: number) {
    const p = this.stage.at(px, py, this.rig.z + 40)
    this.rig.move(p.x, p.y, p.z)
  }

  /** Middle of the card, of its right edge and of its top edge in pixels, for the button that lies over it. */
  outline(): { middle: [number, number]; right: [number, number]; top: [number, number] } {
    const { rig, stage } = this
    const [x, y, k] = stage.px(rig.centre)
    const angle = Math.atan2(rig.down.x, -rig.down.y)
    const shown = Math.abs(rig.right.x * -rig.down.y - rig.right.y * -rig.down.x || 1)
    const w = Math.max(60, rig.w * k * shown) / 2
    const h = (rig.h * k) / 2
    const [c, s] = [Math.cos(-angle), Math.sin(-angle)]
    return { middle: [x, y], right: [x + w * c, y + w * s], top: [x + h * s, y - h * c] }
  }

  /** What hangs between two heights of the window, in pixels: left and right edge. */
  span = (from: number, to: number): [number, number] | null => {
    const { rig, stage, strap } = this
    let left = 1e9
    let right = -1e9
    const add = (x: number) => {
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
    const d = rig.down
    const ex = vec(-d.y, d.x, 0).multiplyScalar(rig.w / 2)
    const ey = vec(d.x, d.y, 0).multiplyScalar(-rig.h / 2)
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) =>
      stage.px(rig.centre.clone().addScaledVector(ex, a).addScaledVector(ey, b)),
    )
    /** A line from a to b: only the part between the two heights counts. Exact, so the words are pushed without jumps. */
    const line = (a: readonly number[], b: readonly number[], half: number) => {
      const [low, high] = a[1] < b[1] ? [a, b] : [b, a]
      if (high[1] < from || low[1] > to) return
      const at = (y: number) => mix(low[0], high[0], clamp((y - low[1]) / (high[1] - low[1] || 1)))
      for (const x of [at(from), at(to)]) {
        add(x - half)
        add(x + half)
      }
    }
    corners.forEach((a, i) => line(a, corners[(i + 1) % 4], 0))
    const strapLine = strap.line.map((p) => stage.px(p))
    for (let i = 1; i < strapLine.length; i++) line(strapLine[i - 1], strapLine[i], this.size.strap / 2)
    return right < left ? null : [left, right]
  }

  /** part: how much of the best sharpness, see Pace */
  sharpen(part: number) {
    this.stage.sharpen(part)
  }

  draw() {
    this.stage.draw()
  }

  dispose() {
    this.clear()
    this.room.dispose()
    this.mirror.dispose()
    this.light.dispose()
    this.stage.dispose()
  }
}
