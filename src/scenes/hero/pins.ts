import { NoGraphics } from '../../engine/scene'
import { clamp } from '../shared/math'
import { PinField, type Disturbance } from './field'
import { loseContext, makeProgram, type Program } from './gl'
import { BORDER, FLOOR_SHADOW, FLOOR_SHAPE, PIN_SHAPE, PIN_STEEL } from './pins.glsl'
import type { Plan } from './plan'

/** How many pins a letter can be high. The stem of a letter is always a whole number of pins wide, so it stays sharp. */
const HEIGHTS = [16, 21, 26, 31, 36, 41]
/** pins lower than this are not drawn */
const LOW = 0.012
/** Up to this width the name stays where it is when the camera moves, so only its own strip of the window is drawn. */
const PHONE = 820

export interface PinsInput extends Disturbance {
  lamp: [x: number, y: number]
}
/** The camera: place and size of both words, how far they have sunk, and how light the page is under them. */
export interface PinsCamera {
  eric: [x: number, y: number, size: number]
  lor: [x: number, y: number, size: number]
  gone: number
  paper: number
  dark: number
}

/** How many pins the letters are high. */
function rowsFor({ width, cap, upright }: Plan): number {
  const wanted = clamp(Math.sqrt(width) * (upright ? 0.135 : 0.215), 2.3, 9.2)
  return HEIGHTS.reduce((best, n) => (Math.abs(cap / n - wanted) < Math.abs(cap / best - wanted) ? n : best))
}

/** The part of the window that is drawn, with room for the shadow and for pins that a ripple lifts. */
export function stripFor({ width, height, cap, top, upright }: Plan, cell: number): { top: number; height: number } {
  if (!upright || width > PHONE) return { top: 0, height }
  const around = (BORDER + 2) * cell + 16
  // In steps of 4, so it lies on whole pixels at every sharpness. Otherwise the browser draws it a little unsharp.
  const from = Math.max(0, Math.floor((top - around) / 4) * 4)
  const to = Math.min(height, Math.ceil((top + cap + around) / 4) * 4)
  return { top: from, height: to - from }
}

/**
 * ERIC LOR as a field of steel pins: draws what PinField calculates. The pins stand still, and the letters travel
 * through them. The card presses pins down, the pointer lifts them.
 */
export class Pins {
  readonly canvas: HTMLCanvasElement
  camera: PinsCamera = { eric: [0, 0, 1], lor: [0, 0, 1], gone: 0, paper: 0, dark: 0 }
  private readonly calm: boolean
  private readonly gl: WebGL2RenderingContext
  private readonly pin: Program
  private readonly floor: Program
  private readonly none: WebGLVertexArrayObject | null
  private readonly heights: WebGLTexture | null
  private shape: { vao: WebGLVertexArrayObject | null; buffers: (WebGLBuffer | null)[]; count: number } | null = null
  private places: WebGLBuffer | null = null
  private plan: Plan
  private readonly field: PinField
  private raised = new Float32Array(0)
  private up = 0
  private maps: Float32Array[] = []
  private blurred = new Float32Array(0)
  private texture = new Uint8Array(0)
  private fresh = true
  private lamp: [number, number] = [0, 0]
  private eye: [number, number] | null = null
  private look = { x: 0, y: 0 }
  /** pixels for each CSS pixel: now, and at best */
  private sharpness = 0
  private best = 1
  /** the strip of the window that is drawn: its top and height */
  private strip = { top: 0, height: 0 }
  /** the same in pixels of the canvas, and the height of the whole window in them */
  private cut = { below: 0, whole: 0 }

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
    this.field = new PinField(calm)
    this.size(plan, pixelRatio)
  }

  size(plan: Plan, pixelRatio: number) {
    this.plan = plan
    const { width: W, height: H, upright } = plan
    const { field } = this
    field.size(plan, rowsFor(plan))
    const { columns, rows, cell } = field
    this.raised = new Float32Array(columns * rows * 3)
    const area = (columns + 2 * BORDER) * (rows + 2 * BORDER)
    this.maps = [0, 1, 2].map(() => new Float32Array(area))
    this.blurred = new Float32Array(area)
    this.texture = new Uint8Array(area * 4)
    this.eye = null // look at the new window from the right place
    this.strip = stripFor(plan, cell)
    this.best = Math.min(upright ? 2.5 : 2, Math.max(pixelRatio, 1.5), Math.sqrt(7e6 / (W * H)))
    this.sharpness = 0
    this.sharpen(1)
    this.makeShape(cell * this.best > 11 ? 14 : 10)
  }

  /** part: how much of the best sharpness, see Pace */
  sharpen(part: number) {
    const k = Math.max(Math.min(1, this.best), this.best * part)
    if (k === this.sharpness) return
    this.sharpness = k
    const whole = Math.round(this.plan.height * k)
    const above = Math.round(this.strip.top * k)
    const height = Math.min(whole - above, Math.round(this.strip.height * k))
    this.cut = { below: whole - above - height, whole }
    this.canvas.width = Math.round(this.plan.width * k)
    this.canvas.height = height
    this.canvas.style.top = `${above / k}px`
    this.canvas.style.height = `${height / k}px`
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

  /** The pins rise, from the middle to the sides. */
  start() {
    this.field.start()
  }

  /** Every pin is at once where it belongs. */
  settle() {
    this.field.settle()
  }

  ripple(x: number, y: number, strength: number) {
    this.field.ripple(x, y, strength)
  }

  /** words: where the two words begin now. Says whether anything still moves. */
  step(seconds: number, words: [number, number], input: PinsInput): boolean {
    const [x, y] = this.lamp
    this.lamp = input.lamp
    const light = !this.calm && Math.hypot(input.lamp[0] - x, input.lamp[1] - y) > 0.3
    const drifts = this.moveEye(seconds, input.pointer)
    const { changed, busy } = this.field.step(seconds, words, input)
    this.fresh ||= changed || drifts || light
    return busy || drifts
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

  /** A box blur, twice, in both directions. */
  private blur(a: Float32Array, r: number) {
    const w = this.field.columns + 2 * BORDER
    const h = this.field.rows + 2 * BORDER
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
    const { gl, raised, maps, texture } = this
    const { columns, rows, height } = this.field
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
    const { gl, eye, shape, plan, cut, camera: at } = this
    const { cell, left, split, columns, rows } = this.field
    if (!eye || !shape || !(this.fresh || camera)) return
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.heights)
    if (this.fresh) this.collect()
    gl.viewport(0, -cut.below, this.canvas.width, cut.whole)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (at.gone >= 1) return
    const { width: W, height: H, top } = plan

    const shared = ({ program, at: u }: Program) => {
      gl.useProgram(program)
      gl.uniform2f(u.R, W, H)
      gl.uniform2f(u.O, left, top)
      gl.uniform3f(u.A, ...at.eric)
      gl.uniform3f(u.B, ...at.lor)
      gl.uniform1f(u.g, cell)
      gl.uniform1f(u.split, split)
      gl.uniform1f(u.gone, at.gone)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(this.none)
    shared(this.floor)
    gl.uniform1i(this.floor.at.hm, 0)
    gl.uniform2f(this.floor.at.grid, columns, rows)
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
  }

  dispose() {
    loseContext(this.gl)
  }
}
