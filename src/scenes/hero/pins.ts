import { NoGraphics } from '../../engine/scene'
import { clamp, ramp } from '../shared/math'
import { loseContext, makeProgram, type Program } from './gl'
import { lettersOf } from './letters'
import { BORDER, FLOOR_SHADOW, FLOOR_SHAPE, PIN_SHAPE, PIN_STEEL } from './pins.glsl'
import { WORDS, type Plan } from './plan'

/** How many pins a letter can be high. The stem of a letter is always a whole number of pins wide, so it stays sharp. */
const HEIGHTS = [16, 21, 26, 31, 36, 41]
/** pins lower than this are not drawn */
const LOW = 0.012
const RIPPLE_SPEED = 620

export interface PinsInput {
  lamp: [x: number, y: number]
  pointer: { x: number; y: number } | null
  /** the card, if it moves: middle, size and direction */
  card: { x: number; y: number; w: number; h: number; cos: number; sin: number } | null
}
/** The camera: place and size of both words, how far they have sunk, and how light the page is under them. */
export interface PinsCamera {
  eric: [x: number, y: number, size: number]
  lor: [x: number, y: number, size: number]
  gone: number
  paper: number
  dark: number
}
interface Bits {
  width: number
  on: Uint8Array
}

/**
 * ERIC LOR as a field of steel pins. The pins stand still, and the letters travel through them: a pin rises when a
 * letter reaches it and sinks when the letter goes. The card presses pins down, the pointer lifts them.
 */
export class Pins {
  readonly canvas: HTMLCanvasElement
  camera: PinsCamera = { eric: [0, 0, 1], lor: [0, 0, 1], gone: 0, paper: 0, dark: 0 }
  /** pictures drawn so far, for the tests */
  drawn = 0
  private readonly calm: boolean
  private readonly gl: WebGL2RenderingContext
  private readonly pin: Program
  private readonly floor: Program
  private readonly none: WebGLVertexArrayObject | null
  private readonly heights: WebGLTexture | null
  private shape: { vao: WebGLVertexArrayObject | null; buffers: (WebGLBuffer | null)[]; count: number } | null = null
  private places: WebGLBuffer | null = null
  private plan: Plan
  private bits: Bits[] = []
  /** size of a cell, number of columns and rows, left edge */
  private cell = 1
  private columns = 0
  private rows = 0
  private left = 0
  private height = new Float32Array(0)
  private speed = new Float32Array(0)
  private target = new Float32Array(0)
  private delay: Float32Array | null = null
  private raised = new Float32Array(0)
  private up = 0
  private maps: Float32Array[] = []
  private blurred = new Float32Array(0)
  private texture = new Uint8Array(0)
  private clock = 0
  private snap = false
  private awake = true
  private fresh = true
  private offsets = ''
  private split = 0
  private ripples: { x: number; y: number; age: number; strength: number }[] = []
  private lamp: [number, number] = [0, 0]
  private eye: [number, number] | null = null
  private look = { x: 0, y: 0 }
  private sharpness = 1
  private sharpest = 1
  private whileMoving = 0
  private times: number[] = []
  private last = 0

  constructor(canvas: HTMLCanvasElement, plan: Plan, pixelRatio: number, calm: boolean) {
    this.canvas = canvas
    this.calm = calm
    this.plan = plan
    const gl = canvas.getContext('webgl2', {
      alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance',
    })
    if (!gl) throw new NoGraphics('No WebGL 2 for the pins')
    this.gl = gl
    this.pin = makeProgram(gl, PIN_SHAPE, PIN_STEEL)
    this.floor = makeProgram(gl, FLOOR_SHAPE, FLOOR_SHADOW)
    this.none = gl.createVertexArray()
    this.heights = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.heights)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.size(plan, pixelRatio)
  }

  size(plan: Plan, pixelRatio: number) {
    this.plan = plan
    const { width: W, height: H, cap, upright } = plan
    const wanted = clamp(Math.sqrt(W) * (upright ? 0.135 : 0.215), 2.3, 9.2)
    this.rows = HEIGHTS.reduce((best, n) => (Math.abs(cap / n - wanted) < Math.abs(cap / best - wanted) ? n : best))
    const N = this.rows
    this.cell = cap / N
    // Pins also stand beside the window: cut letters come back complete when the camera moves back.
    const beside = Math.ceil(N * 0.62) + 2
    this.columns = Math.ceil(W / this.cell) + beside * 2
    this.left = -beside * this.cell
    this.bits = WORDS.map((w) => this.rasterize(w))
    const count = this.columns * N
    this.height = new Float32Array(count)
    this.speed = new Float32Array(count)
    this.target = new Float32Array(count)
    this.raised = new Float32Array(count * 3)
    const area = (this.columns + 2 * BORDER) * (N + 2 * BORDER)
    this.maps = [0, 1, 2].map(() => new Float32Array(area))
    this.blurred = new Float32Array(area)
    this.texture = new Uint8Array(area * 4)
    this.times = []
    this.delay = null
    this.offsets = ''
    this.awake = true
    this.whileMoving = 0
    this.sharpest = Math.min(upright ? 2.5 : 2, Math.max(pixelRatio, 1.5), Math.sqrt(7e6 / (W * H)))
    this.sharpness = 0
    this.sharpen(this.sharpest)
    this.makeShape(this.cell * this.sharpest > 11 ? 14 : 10)
  }

  private sharpen(k: number) {
    if (k === this.sharpness) return
    this.sharpness = k
    this.canvas.width = Math.round(this.plan.width * k)
    this.canvas.height = Math.round(this.plan.height * k)
    this.fresh = true
  }

  /** One pin: a shaft and a flat dome, as rings of points. */
  private makeShape(corners: number) {
    const { gl } = this
    /** radius, height of the head, place along the shaft, normal outwards, normal up */
    const rings = [
      [0.47, 0, 0, 1, 0], [0.47, -0.201, 1, 1, 0], [0.47, -0.17, 1, 0.9, 0.44],
      [0.44, -0.07, 1, 0.56, 0.83], [0.36, -0.018, 1, 0.24, 0.97], [0, 0, 1, 0, 1],
    ]
    const points: number[] = []
    const index: number[] = []
    rings.forEach(([r, head, along, out, up], j) => {
      for (let i = 0; i < corners; i++) {
        const a = ((i + 0.5) / corners) * Math.PI * 2
        points.push(Math.cos(a) * r, Math.sin(a) * r, head, along, Math.cos(a) * out, Math.sin(a) * out, up)
        if (j === rings.length - 1 || j === 1) continue
        const p = j * corners + i
        const q = j * corners + ((i + 1) % corners)
        index.push(p, q, p + corners, q, q + corners, p + corners)
      }
    })
    if (this.shape) {
      gl.deleteVertexArray(this.shape.vao)
      for (const b of this.shape.buffers) gl.deleteBuffer(b)
    }
    const vao = gl.createVertexArray()
    const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0])
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1])
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[2])
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 12, 0)
    gl.vertexAttribDivisor(2, 1)
    gl.bindVertexArray(null)
    this.places = buffers[2]
    this.shape = { vao, buffers, count: index.length }
  }

  /** Which pins belong to a word. */
  private rasterize(word: string): Bits {
    const N = this.rows
    const fine = 6
    const letters = lettersOf(word)
    const starts = letters.map((l) => Math.round(l.x * N))
    const width = Math.ceil(starts[starts.length - 1] + letters[letters.length - 1].width * N)
    const canvas = document.createElement('canvas')
    canvas.width = width * fine
    canvas.height = N * fine
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('This browser cannot draw in 2D')
    letters.forEach((l, i) => {
      ctx.setTransform(N * fine, 0, 0, N * fine, starts[i] * fine, 0)
      ctx.fill(new Path2D(l.path))
    })
    const d = ctx.getImageData(0, 0, width * fine, N * fine).data
    const on = new Uint8Array(width * N)
    for (let r = 0; r < N; r++)
      for (let c = 0; c < width; c++) {
        let sum = 0
        for (let y = 0; y < fine; y++)
          for (let x = 0; x < fine; x++) sum += d[((r * fine + y) * width * fine + c * fine + x) * 4 + 3]
        on[r * width + c] = sum / (255 * fine * fine) > 0.5 ? 1 : 0
      }
    // No single pin sticks out of a round edge.
    for (let r = 1; r < N - 1; r++)
      for (let c = 1; c < width - 1; c++) {
        const i = r * width + c
        if (on[i] && !on[i - width] && !on[i + width] && on[i - 1] + on[i + 1] === 1) on[i] = 0
      }
    return { width, on }
  }

  /** The pins rise one after the other, from the middle to the sides. */
  start() {
    this.height.fill(0)
    this.speed.fill(0)
    const { together, width: W } = this.plan
    const middle = (together[0] + together[1]) / 2
    this.delay = this.height.map((_, i) => {
      const c = i % this.columns
      const r = (i / this.columns) | 0
      return (Math.abs(this.left + c * this.cell - middle) / W) * 0.95 + (((c * 73 + r * 151) % 17) / 17) * 0.16
    })
    this.clock = 0
    this.awake = true
  }

  /** Every pin is at once where it belongs. */
  settle() {
    this.delay = null
    this.snap = true
    this.awake = true
  }

  ripple(x: number, y: number, strength: number) {
    this.ripples.push({ x, y, age: 0, strength })
    this.awake = true
  }

  /** words: where the two words begin now. Says whether anything still moves. */
  step(seconds: number, words: [number, number], input: PinsInput): boolean {
    this.lamp = input.lamp
    const drifts = this.moveEye(seconds, input.pointer)
    this.placeWords(words)
    for (const r of this.ripples) r.age += seconds
    this.ripples = this.ripples.filter((r) => r.age < 2)
    const pointer = this.calm ? null : input.pointer
    if (pointer || input.card || this.ripples.length || this.delay) this.awake = true
    if (!this.awake) return drifts
    this.clock += seconds
    if (this.delay && this.clock > 1.3) this.delay = null
    const moving = this.movePins(seconds, pointer, input.card)
    this.snap = false
    this.fresh = true
    this.awake = moving > 0.004 || !!this.delay || this.ripples.length > 0
    if (this.whileMoving) this.sharpen(this.awake ? this.whileMoving : this.sharpest)
    return this.awake || drifts
  }

  private moveEye(seconds: number, pointer: PinsInput['pointer']): boolean {
    const { width: W, height: H, cap, top } = this.plan
    if (pointer) {
      const ease = 1 - Math.exp(-seconds * 6)
      this.look.x += (clamp((pointer.x / W - 0.5) * 2, -1, 1) - this.look.x) * ease
      this.look.y += (clamp((pointer.y / H - 0.5) * 2, -1, 1) - this.look.y) * ease
    }
    const old = this.eye ?? [0, 0]
    if (!this.calm || !this.eye)
      this.eye = [W / 2 - this.look.x * W * 0.1, top + cap * 0.5 - H * 0.16 - this.look.y * H * 0.12]
    const eye = this.eye
    return Math.hypot(eye[0] - old[0], eye[1] - old[1]) > 0.4
  }

  private placeWords(words: [number, number]) {
    const { columns, rows, cell, left, target } = this
    const at = words.map((x) => Math.round((x - left) / cell))
    const key = at.join()
    if (key === this.offsets) return
    this.offsets = key
    target.fill(0)
    this.bits.forEach(({ width, on }, k) => {
      for (let r = 0; r < rows; r++)
        for (let c = Math.max(0, -at[k]); c < width && at[k] + c < columns; c++)
          if (on[r * width + c]) target[r * columns + at[k] + c] = 1
    })
    this.split = left + ((at[0] + this.bits[0].width + at[1]) / 2) * cell
    this.awake = true
  }

  /** Gives back how much the most restless pin still moves. */
  private movePins(seconds: number, pointer: PinsInput['pointer'], card: PinsInput['card']): number {
    const { columns, cell, left, height, speed, target, delay, plan } = this
    const { top, cap } = plan
    const reach = Math.max(cap * 0.34, cell * 7)
    const half = seconds / 2
    const pressed = card && card.y + card.h > top && card.y - card.h < top + cap ? card : null
    let most = 0
    for (let i = 0; i < height.length; i++) {
      let goal = target[i]
      if (delay && this.clock < delay[i]) goal = height[i]
      if (!goal && !height[i] && !speed[i]) continue
      const x = left + ((i % columns) + 0.5) * cell
      const y = top + (((i / columns) | 0) + 0.5) * cell
      if (goal) {
        if (pointer) {
          const a = x - pointer.x
          const b = y - pointer.y
          const q = (a * a + b * b) / (reach * reach)
          if (q < 1) goal += 0.62 * (1 - q) * (1 - q)
        }
        for (const r of this.ripples) {
          const d = Math.hypot(x - r.x, y - r.y) - r.age * RIPPLE_SPEED
          if (Math.abs(d) < 150) goal += Math.exp((-d * d) / 4200) * r.strength * 0.55 * Math.exp(-r.age * 1.9)
        }
        if (pressed) {
          const a = x - pressed.x
          const b = y - pressed.y
          const across = Math.abs(a * pressed.cos + b * pressed.sin) - pressed.w / 2
          const along = Math.abs(-a * pressed.sin + b * pressed.cos) - pressed.h / 2
          const far = Math.max(across, along)
          if (far < cell * 2.4) goal *= 0.22 + 0.78 * ramp(-cell, cell * 2.4, far)
        }
      }
      if (this.calm || this.snap) {
        height[i] = goal
        speed[i] = 0
        continue
      }
      const d = goal - height[i]
      for (let k = 0; k < 2; k++) {
        speed[i] += ((goal - height[i]) * 210 - speed[i] * 17) * half
        height[i] += speed[i] * half
      }
      if (height[i] < 0) {
        height[i] = 0
        speed[i] *= -0.2
      }
      const restless = Math.abs(d) + Math.abs(speed[i]) * 0.08
      if (restless > most) most = restless
      if (restless < 0.004) {
        height[i] = goal
        speed[i] = 0
      }
    }
    return most
  }

  /** A slow computer gets fewer pixels while something moves. At rest it is always sharp. */
  pace(now: number) {
    const d = now - (this.last || now)
    this.last = now
    // Only while pins move. Otherwise they could stay unsharp after the last movement.
    if (!this.awake || d <= 0 || d > 120 || this.sharpness <= 1) return
    this.times.push(d)
    if (this.times.length < 24) return
    const middle = [...this.times].sort((a, b) => a - b)[12]
    this.times = []
    if (middle < 24) return
    this.whileMoving = Math.max(1, this.sharpness * 0.75)
    this.sharpen(this.whileMoving)
  }

  /** A box blur, twice, in both directions. */
  private blur(a: Float32Array, r: number) {
    const w = this.columns + 2 * BORDER
    const h = this.rows + 2 * BORDER
    const t = this.blurred
    const k = 1 / (2 * r + 1)
    for (let n = 0; n < 2; n++) {
      for (let y = 0; y < h; y++) {
        const o = y * w
        let s = 0
        for (let x = 0; x < r; x++) s += a[o + x]
        for (let x = 0; x < w; x++) {
          if (x + r < w) s += a[o + x + r]
          if (x > r) s -= a[o + x - r - 1]
          t[o + x] = s * k
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0
        for (let y = 0; y < r; y++) s += t[y * w + x]
        for (let y = 0; y < h; y++) {
          if (y + r < h) s += t[(y + r) * w + x]
          if (y > r) s -= t[(y - r - 1) * w + x]
          a[y * w + x] = s * k
        }
      }
    }
  }

  /** Collects the raised pins, and makes the picture of their shadow. */
  private collect() {
    const { gl, columns, rows, height, raised, maps, texture } = this
    const w = columns + 2 * BORDER
    const [sharp, soft, softer] = maps
    let m = 0
    sharp.fill(0)
    for (let i = 0; i < height.length; i++) {
      const z = height[i]
      if (z < LOW) continue
      const c = i % columns
      const r = (i / columns) | 0
      raised[m++] = c
      raised[m++] = r
      raised[m++] = z
      sharp[(r + BORDER) * w + c + BORDER] = Math.min(1, z)
    }
    this.up = m / 3
    soft.set(sharp)
    this.blur(soft, 1)
    softer.set(soft)
    this.blur(softer, 2)
    for (let i = 0; i < sharp.length; i++) {
      texture[i * 4] = sharp[i] * 255
      texture[i * 4 + 1] = soft[i] * 255
      texture[i * 4 + 2] = softer[i] * 255
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, rows + 2 * BORDER, 0, gl.RGBA, gl.UNSIGNED_BYTE, texture)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.places)
    gl.bufferData(gl.ARRAY_BUFFER, raised.subarray(0, m), gl.DYNAMIC_DRAW)
    this.fresh = false
  }

  /** camera: the camera moved, so draw even if no pin moved */
  draw(camera: boolean) {
    const { gl, eye, shape, plan, cell, camera: at } = this
    if (!eye || !shape || !(this.fresh || camera)) return
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.heights)
    if (this.fresh) this.collect()
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (at.gone >= 1) return
    const { width: W, height: H, top } = plan

    const shared = ({ program, at: u }: Program) => {
      gl.useProgram(program)
      gl.uniform2f(u.R, W, H)
      gl.uniform2f(u.O, this.left, top)
      gl.uniform3f(u.A, ...at.eric)
      gl.uniform3f(u.B, ...at.lor)
      gl.uniform1f(u.g, cell)
      gl.uniform1f(u.split, this.split)
      gl.uniform1f(u.gone, at.gone)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(this.none)
    shared(this.floor)
    gl.uniform1i(this.floor.at.hm, 0)
    gl.uniform2f(this.floor.at.grid, this.columns, this.rows)
    gl.uniform1f(this.floor.at.paper, at.paper)
    for (const word of [0, 1]) {
      gl.uniform1i(this.floor.at.which, word)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.bindVertexArray(shape.vao)
    shared(this.pin)
    const u = this.pin.at
    gl.uniform1f(u.up, Math.min(cell * 3.3, H * 0.05))
    gl.uniform1f(u.D, Math.max(1100, H * 1.9))
    gl.uniform2f(u.eye, ...eye)
    gl.uniform3f(u.L, ...this.lamp, H * 0.5)
    gl.uniform1f(u.paper, at.dark)
    gl.drawElementsInstanced(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0, this.up)
    this.drawn++
  }

  dispose() {
    loseContext(this.gl)
  }
}
