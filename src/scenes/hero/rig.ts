import { Matrix4, Vector3 } from 'three'
import { clamp, mix, ramp } from '../shared/math'

/** One step of the physics. Always the same, so the card behaves the same at 60 and 120 pictures per second. */
const STEP = 1 / 960
export const GRAVITY = 2750
/** beads of the strap */
const BEADS = 14
/** how heavy a bead, the clip and the card are (the larger, the lighter) */
const LIGHT_BEAD = 1
const LIGHT_CLIP = 0.1
const LIGHT_CARD = 0.03
const DRAG = 1.05
const HINGE = 5
const CATCH = 0.2
const TURN_PULL = 31
const TURN_DRAG = 8
const FLIP_SPEED = 4.5
/** seconds to glide to its place, with reduced motion */
const GLIDE = 0.5

const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

/** Where the card hangs and how large it is, in the world of the scene. */
export interface Hanging {
  w: number
  h: number
  /** from the clip to the centre of the card */
  arm: number
  /** length of the strap */
  strap: number
  z: number
  anchor: Vector3
}

interface Hand {
  /** the point of the card that was picked up: across and along */
  u: number
  v: number
  offset: Vector3
  at: Vector3
  goal: Vector3 | null
}

interface Way {
  from: Vector3[]
  turned: number
  time: number
  /** it hung still before, so it also starts gently */
  gently: boolean
}

/** The physics of the ID card: a strap of light beads with a heavy card at its end. */
export class Rig implements Hanging {
  w = 300
  h = 420
  arm = 200
  strap = 400
  z = 40
  anchor = vec(0, 500, 40)
  /** 0: the EL side is in front, 1: the portrait side */
  side: 0 | 1 = 0
  /** the largest speed of a throw, so that the card stays in the window */
  throwLimit = 2300
  /** the beads, then the clip, then the centre of the card */
  readonly x = Array.from({ length: BEADS + 2 }, () => vec())
  private readonly before = this.x.map(() => vec())
  /** from the clip to the centre of the card */
  readonly down = vec(0, -1, 0)
  /** to the right of the card */
  readonly right = vec(1, 0, 0)
  /** nothing moves */
  still = true
  speed = 0
  private yaw = 0
  private hand: Hand | null = null
  /** the way to its place with reduced motion: where everything was, how far the face was turned, and the time so far */
  private way: Way | null = null
  private readonly wind = vec()
  private leftover = 0
  private age = 0

  constructor(hanging: Hanging) {
    this.hang(hanging)
  }

  get clip() {
    return this.x[BEADS]
  }
  get centre() {
    return this.x[BEADS + 1]
  }
  get beads() {
    return this.x.slice(0, BEADS + 1)
  }
  get held() {
    return this.hand !== null
  }

  hang(hanging: Hanging) {
    Object.assign(this, hanging)
    this.rest()
  }

  /** Hangs still at once. */
  rest() {
    for (let i = 0; i <= BEADS; i++)
      this.x[i].set(this.anchor.x, this.anchor.y - (this.strap * i) / BEADS, mix(this.anchor.z, this.z, i / BEADS))
    this.centre.copy(this.clip).y -= this.arm
    this.x.forEach((q, i) => this.before[i].copy(q))
    this.down.set(0, -1, 0)
    this.right.set(this.side ? -1 : 1, 0, 0)
    this.yaw = this.speed = this.leftover = this.age = 0
    this.way = null
    this.still = true
  }

  /** Goes to its place on the shortest way, without swinging. */
  glide() {
    const gently = this.still
    this.hand = null
    this.way = { from: this.x.map((q) => q.clone()), turned: this.turned(), time: 0, gently }
    this.still = false
  }

  /** Lifts everything out of the window until the card falls. */
  hide(distance: number) {
    this.rest()
    for (const q of this.x) q.y += distance
    this.x.forEach((q, i) => this.before[i].copy(q))
  }

  /** Starts bunched up above the window, then falls. */
  dropFrom(dx: number, vx: number) {
    const a = this.anchor
    for (let i = 0; i <= BEADS; i++) {
      const t = i / BEADS
      this.x[i].set(
        a.x + dx * t + Math.sin(i * 1.7) * 16,
        a.y + Math.sin(t * Math.PI) * this.strap * 0.2 + i * 3,
        this.z + Math.cos(i * 1.3) * 10,
      )
    }
    this.centre.set(this.clip.x + dx * 0.35, this.clip.y - this.arm * 0.8, this.z)
    this.x.forEach((q, i) => {
      this.before[i].copy(q)
      this.before[i].x -= vx * STEP
    })
    this.down.copy(this.centre).sub(this.clip).normalize()
    this.yaw = this.age = 0
    this.still = false
  }

  flip(direction: number) {
    this.side = this.side ? 0 : 1
    this.yaw += direction * FLIP_SPEED
    this.age = 0
    this.still = false
  }

  /** A push from the keyboard. */
  push(x: number, y: number) {
    this.wind.set(x, y, 0)
    this.age = Math.min(this.age, 2)
    this.still = false
  }

  /**
   * Picks the card up. Held below its centre, a plate on a taut strap wants to flip and would tremble. The hand then
   * holds the centre and keeps its distance, so nothing jumps.
   */
  grab(u: number, v: number) {
    this.way = null
    const c = Math.min(v, this.arm * 0.77)
    this.hand = {
      u,
      v: c,
      offset: this.down.clone().multiplyScalar(c - v),
      at: this.clip.clone().addScaledVector(this.down, c).addScaledVector(this.right, u),
      goal: null,
    }
    this.still = false
  }

  /** The hand only goes where the strap lets the card go while it hangs naturally, so nothing fights, shakes or sticks. */
  move(x: number, y: number, z: number) {
    const q = this.hand
    if (!q) return
    const a = this.anchor
    const reach = this.strap - 4
    const side = this.right.x < 0 ? -1 : 1
    const ox = x + q.offset.x - a.x
    const oy = y + q.offset.y - a.y
    let wx = 0, wy = -1, px = 0, py = 0
    for (let i = 0; i < 5; i++) {
      px = ox - wx * q.v + wy * q.u * side
      py = oy - wy * q.v - wx * q.u * side
      const l = Math.hypot(px, py) || 1
      if (l > reach) {
        px *= reach / l
        py *= reach / l
      }
      const s = clamp((l / reach) * 6 - 5) * 0.8
      const tx = (px / l) * s
      const ty = (py / l) * s - 1
      const m = Math.hypot(tx, ty) || 1
      wx = mix(wx, tx / m, 0.7)
      wy = mix(wy, ty / m, 0.7)
    }
    q.goal ??= vec()
    q.goal.set(a.x + px + wx * q.v - wy * q.u * side, a.y + py + wy * q.v + wx * q.u * side, z)
    this.still = false
  }

  release() {
    this.hand = null
    this.age = 0
    const v = vec()
    for (let i = 1; i <= BEADS + 1; i++) {
      v.copy(this.x[i]).sub(this.before[i])
      const speed = v.length() / STEP
      if (speed > this.throwLimit) this.before[i].copy(this.x[i]).addScaledVector(v, -this.throwLimit / speed)
    }
    this.still = false
  }

  step(seconds: number) {
    if (this.still) return
    if (this.way) {
      this.goOn(this.way, seconds)
      return
    }
    this.leftover += seconds
    const steps = Math.floor(this.leftover / STEP + 1e-6)
    this.leftover -= steps * STEP
    if (!steps) return
    this.age += seconds

    const h = STEP
    const { hand, x, before } = this
    const n = BEADS
    const t = vec()
    const q = vec()
    // After some seconds the card gets tired and comes to rest.
    const tired = hand ? 0 : clamp((this.age - 3) / 3) * 3
    const pull = 1 + clamp((this.age - 4) / 3) * 4
    const slow = hand ? 0 : clamp(1 - this.speed / 170)
    const keepCard = Math.exp(-(hand ? 15 : DRAG + tired + slow * 1.7) * h)
    const keepStrap = Math.exp(-(hand ? 9 : 3.2) * h)
    const keepDepth = Math.exp(-17 * h)
    const friction = 1 - Math.exp(-HINGE * h)
    const depth = this.z + Math.abs(Math.sin(this.turned())) * this.w * 0.42 + (hand ? 46 : 0)

    for (let s = 0; s < steps; s++) {
      if (!hand) {
        // Friction where the card meets the strap. Without it the two can rock against each other for ever.
        t.copy(x[n]).sub(before[n]).sub(x[n + 1]).add(before[n + 1]).multiplyScalar(friction / (LIGHT_CLIP + LIGHT_CARD))
        before[n].addScaledVector(t, LIGHT_CLIP)
        before[n + 1].addScaledVector(t, -LIGHT_CARD)
      }
      for (let i = 1; i <= n + 1; i++) this.fall(i, i > n - 1 ? keepCard : keepStrap, keepDepth, depth, t)
      if (!hand) this.loosen(slow, pull, t)
      else this.follow(hand, t, q)
      for (let round = 0; round < 3; round++) this.holdTogether(t, q)
      this.turn(hand, q)
    }
    this.speed = Math.hypot(
      this.centre.x - before[n + 1].x, this.centre.y - before[n + 1].y, this.centre.z - before[n + 1].z,
    ) / h
    this.wind.multiplyScalar(Math.exp(-6 * seconds))
    if (this.hangs()) this.rest()
  }

  private goOn(way: Way, seconds: number) {
    way.time += seconds
    const t = way.time / GLIDE
    this.rest()
    if (t >= 1) return
    this.way = way
    this.still = false
    const left = way.gently ? 1 - ramp(0, 1, t) : (1 - t) ** 3
    this.x.forEach((q, i) => {
      q.lerp(way.from[i], left)
      this.before[i].copy(q)
    })
    const { down, right } = this
    down.copy(this.centre).sub(this.clip).normalize()
    const angle = way.turned * left
    right.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(this.side ? -1 : 1)
    right.addScaledVector(down, -right.dot(down)).normalize()
  }

  /** Gravity, air and wind for one bead. */
  private fall(i: number, keep: number, keepDepth: number, depth: number, t: Vector3) {
    const h2 = STEP * STEP
    const now = this.x[i]
    const old = this.before[i]
    t.copy(now).sub(old).multiplyScalar(keep)
    old.copy(now)
    now.add(t)
    now.y -= GRAVITY * h2
    if (i > BEADS - 1) now.addScaledVector(this.wind, h2)
    const dz = now.z - old.z
    now.z = old.z + dz * keepDepth + (mix(this.anchor.z, depth, Math.min(1, i / BEADS)) - now.z) * 150 * h2
  }

  private loosen(slow: number, pull: number, t: Vector3) {
    const { x, before, anchor, down, strap } = this
    const n = BEADS
    const h2 = STEP * STEP
    // A slack strap curls and slips aside. It cannot carry the card like a pole.
    const slack = 1 - t.copy(x[n]).sub(anchor).length() / strap
    if (slack > 0.12 || x[n].y > anchor.y) {
      for (let i = 1; i < n; i++) x[i].x += Math.sin(i * 1.9) * 1400 * h2
      if (x[n].y > anchor.y - strap * 0.5) x[n].x += (x[n].x < anchor.x ? -1 : 1) * 1500 * h2
    }
    // A plate never balances upside down on its clip: help it over.
    if (down.y > -0.2) x[n + 1].x += (x[n + 1].x < x[n].x ? -1 : 1) * 1800 * h2
    if (slow > 0 && down.y < -0.2) {
      const m = slow * slow * pull * 2.6 * STEP
      for (const i of [n, n + 1]) {
        const k = (anchor.x - x[i].x) * m
        x[i].x += k
        before[i].x += k
      }
    }
  }

  /** The hand pulls the exact point that was picked up, with limited strength. */
  private follow(hand: Hand, t: Vector3, q: Vector3) {
    const { clip, centre, anchor, arm, down: d, right: r, strap } = this
    const { u, v, at, goal } = hand
    if (goal) {
      // A hand has weight too: it follows the pointer quickly, but never in one jump.
      t.copy(goal).sub(at)
      const far = t.length()
      if (far > 0.01) at.addScaledVector(t, Math.min(far * 0.045, 4200 * STEP) / far)
    }
    const k = v / arm
    const e = (clamp((r.y * d.x - r.x * d.y) * 1.6, -1, 1) * u) / arm
    q.copy(clip).addScaledVector(d, v).addScaledVector(r, u)
    t.copy(at).sub(q)
    const l = t.length()
    const most = 5.5
    if (l > most) t.multiplyScalar(most / l)
    // Never tug against a taut strap. That tiny tug of war would hold the card up like a stick.
    const out = clip.clone().add(t).sub(anchor)
    const reach = out.length()
    if (reach > strap) t.addScaledVector(out, (strap - reach) / reach)
    const weight = ((1 - k) ** 2 + e * e) * LIGHT_CLIP + (k * k + e * e) * LIGHT_CARD
    t.multiplyScalar(0.5 / weight)
    const { x: tx, y: ty } = t
    clip.x += LIGHT_CLIP * ((1 - k) * tx - e * ty)
    clip.y += LIGHT_CLIP * ((1 - k) * ty + e * tx)
    centre.x += LIGHT_CARD * (k * tx + e * ty)
    centre.y += LIGHT_CARD * (k * ty - e * tx)
    clip.z += t.z * LIGHT_CLIP * (1 - k) * 0.4
    centre.z += t.z * LIGHT_CARD * k * 0.4
    // The wrist turns the card gently towards hanging, or along a taut strap. Without it a quick pull could throw the
    // card over the hand and leave it upside down.
    q.copy(clip).sub(anchor)
    const taut = clamp((q.length() / strap) * 6 - 5)
    q.normalize().multiplyScalar(taut * 0.8)
    q.y -= 1
    q.z = 0
    q.normalize()
    const along = q.dot(d)
    t.copy(q).addScaledVector(d, -along)
    t.z = 0
    if (along < 0) {
      if (t.length() < 0.02) t.set(d.y, -d.x, 0)
      t.normalize()
    }
    const wrist = 95 * arm * STEP * STEP
    centre.addScaledVector(t, wrist)
    clip.addScaledVector(t, -wrist * 0.3)
  }

  /** Keeps the lengths of strap and card. */
  private holdTogether(t: Vector3, q: Vector3) {
    const { x, before, anchor, strap, clip, centre } = this
    const n = BEADS
    const piece = strap / n
    x[0].copy(anchor)
    for (let i = 1; i <= n; i++) {
      t.copy(x[i]).sub(x[i - 1])
      const l = t.length()
      if (l <= piece) continue
      const a = i === 1 ? 0 : LIGHT_BEAD
      const b = i === n ? LIGHT_CLIP : LIGHT_BEAD
      t.multiplyScalar((l - piece) / l / (a + b))
      x[i - 1].addScaledVector(t, a)
      x[i].addScaledVector(t, -b)
    }
    for (let i = 2; i <= n; i++) {
      // The cloth does not fold sharply.
      t.copy(x[i]).sub(x[i - 2])
      const l = t.length() || 1
      const least = piece * 1.72
      if (l >= least) continue
      t.multiplyScalar(((least - l) / l) * 0.045)
      x[i].addScaledVector(t, i === n ? 0.1 : 1)
      if (i > 2) x[i - 2].addScaledVector(t, -1)
    }
    t.copy(centre).sub(clip)
    const l = t.length() || 1
    t.multiplyScalar((l - this.arm) / l / (LIGHT_CLIP + LIGHT_CARD))
    clip.addScaledVector(t, LIGHT_CLIP)
    centre.addScaledVector(t, -LIGHT_CARD)

    // The end of the strap takes the outward speed away and never gives any back: a strap is not a trampoline.
    t.copy(clip).sub(anchor)
    const reach = t.length()
    if (reach <= strap) return
    t.multiplyScalar(1 / reach)
    const f = (reach - strap) * CATCH
    for (const [now, old, m] of [[clip, before[n], f], [centre, before[n + 1], f * 0.9]] as const) {
      const out = Math.min(0, q.copy(now).sub(old).dot(t))
      now.addScaledVector(t, -m)
      const e = out - q.copy(now).sub(old).dot(t)
      if (e > 0) old.addScaledVector(t, -e)
    }
  }

  /** The card turns around the strap until the right side is in front. */
  private turn(hand: Hand | null, q: Vector3) {
    const { clip, centre, down: d, right: r, before } = this
    d.copy(centre).sub(clip).normalize()
    r.addScaledVector(d, -r.dot(d)).normalize()
    const vx = (centre.x - before[BEADS + 1].x) / STEP
    const pull = TURN_PULL * (hand ? 0.55 : 1)
    this.yaw += (-this.turned() * pull - this.yaw * TURN_DRAG + clamp(vx, -900, 900) * 0.011 * (this.side ? -1 : 1)) * STEP
    const angle = clamp(this.yaw, -16, 16) * STEP
    q.crossVectors(d, r)
    r.multiplyScalar(Math.cos(angle)).addScaledVector(q, Math.sin(angle)).normalize()
  }

  /** How far the face is turned away from its resting side, from -pi to pi. */
  private turned(): number {
    const { down: d, right: r } = this
    const angle = Math.atan2(r.z, r.x * -d.y - r.y * -d.x)
    if (!this.side) return angle
    return angle > 0 ? angle - Math.PI : angle + Math.PI
  }

  /** Really hanging, and not at the top of a throw. */
  private hangs(): boolean {
    const { centre, anchor } = this
    return (
      !this.hand &&
      this.speed < 1.6 &&
      Math.abs(this.yaw) < 0.02 &&
      Math.abs(this.turned()) < 0.004 &&
      Math.abs(centre.x - anchor.x) < 0.35 &&
      Math.abs(centre.y - anchor.y + this.strap + this.arm) < 1.5 &&
      this.wind.lengthSq() < 1
    )
  }

  /** The place and direction of the card. */
  basis(m: Matrix4): Matrix4 {
    const up = this.down.clone().negate()
    return m.makeBasis(this.right, up, vec().crossVectors(this.right, up)).setPosition(this.centre)
  }
}
