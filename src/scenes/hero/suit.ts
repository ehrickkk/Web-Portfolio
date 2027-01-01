import { NoGraphics } from '../../engine/scene'
import { loseContext, makeProgram, type Program } from './gl'
import { SUIT_KEPT, SUIT_LIGHT, WHOLE_WINDOW } from './suit.glsl'

interface Box {
  cx: number
  cy: number
  w: number
  h: number
}
export interface SuitLight {
  /** where the lamp should go */
  x: number
  y: number
  /** the card while it hangs still, and where its middle is now */
  card: Box
  nowX: number
  strapWidth: number
  /** the end of the strap */
  clip: [x: number, y: number]
}

const RIPPLES = 6
/** the kept picture needs less detail than the window */
const KEPT_SCALE = 0.6

/** The suit behind the name. A lamp follows the pointer, and a card that stops hard sends a ripple through the cloth. */
export class Suit {
  readonly canvas: HTMLCanvasElement
  readonly lamp = { x: 0, y: 0, vx: 0, vy: 0 }
  private readonly gl: WebGL2RenderingContext
  private readonly folds: Program
  private readonly light: Program
  private readonly kept: WebGLTexture | null
  private readonly buffer: WebGLFramebuffer | null
  private fine: boolean
  private ripples = Array.from({ length: RIPPLES }, () => [0, 0, 0, 0])
  private nextRipple = 0
  private width = 0
  private height = 0
  private keptFor = ''
  private need = true
  private wanted: SuitLight | null = null
  /** pixels for each CSS pixel: now, at best, and while something moves */
  private sharpness = 1
  private sharpest = 1
  private whileMoving = 1
  private speed = { average: 0, count: 0, before: 0, beforeSharpness: 1, done: false }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
    if (!gl) throw new NoGraphics('No WebGL 2 for the suit')
    this.gl = gl
    gl.bindVertexArray(gl.createVertexArray())
    this.folds = makeProgram(gl, WHOLE_WINDOW, SUIT_KEPT)
    this.light = makeProgram(gl, WHOLE_WINDOW, SUIT_LIGHT)
    this.buffer = gl.createFramebuffer()
    this.kept = gl.createTexture()
    this.fine = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))
  }

  size(width: number, height: number, pixelRatio: number) {
    this.width = width
    this.height = height
    this.keptFor = ''
    this.speed = { average: 0, count: 0, before: 0, beforeSharpness: 1, done: false }
    this.sharpest = this.whileMoving = Math.min(pixelRatio, width * height > 2.2e6 ? 1 : 1.5)
    this.sharpness = 0
    this.sharpen(this.sharpest)
    if (!this.lamp.x) {
      this.lamp.x = width * 0.3
      this.lamp.y = height * 0.16
    }
  }

  private sharpen(k: number) {
    if (k === this.sharpness) return
    this.sharpness = k
    this.canvas.width = Math.round(this.width * k)
    this.canvas.height = Math.round(this.height * k)
    this.need = true
  }

  /**
   * A slow computer gets fewer pixels while something moves, never a stuttering card. At rest it is always sharp.
   * If fewer pixels do not help, the sharp picture comes back. took: real milliseconds since the last picture.
   */
  pace(took: number, moving: boolean) {
    const q = this.speed
    if (moving && took && took < 1500 && !q.done) {
      q.average = q.count ? q.average * 0.8 + took * 0.2 : took
      if (++q.count >= 9 && q.average >= 25) this.slower()
    }
    this.sharpen(moving ? this.whileMoving : this.sharpest)
  }

  private slower() {
    const q = this.speed
    q.count = 0
    if (q.before && q.average > q.before * 0.85) {
      q.done = true
      this.whileMoving = q.beforeSharpness
    } else if (this.whileMoving <= 0.5) q.done = true
    else {
      q.before = q.average
      q.beforeSharpness = this.whileMoving
      this.whileMoving = Math.max(0.5, this.whileMoving * (q.average > 60 ? 0.5 : 0.7))
    }
  }

  ripple(x: number, y: number, strength: number) {
    this.ripples[this.nextRipple++ % RIPPLES] = [x, y, 0, strength]
  }

  /** Moves the lamp. Says whether anything still moves. */
  step(seconds: number, wanted: SuitLight, calm: boolean): boolean {
    const l = this.lamp
    let busy = false
    if (calm) {
      l.x = wanted.x
      l.y = wanted.y
    } else {
      const n = Math.max(1, Math.round(seconds * 120))
      const h = seconds / n
      for (let i = 0; i < n; i++) {
        l.vx += ((wanted.x - l.x) * 34 - l.vx * 10.5) * h
        l.vy += ((wanted.y - l.y) * 34 - l.vy * 10.5) * h
        l.x += l.vx * h
        l.y += l.vy * h
      }
      if (Math.hypot(wanted.x - l.x, wanted.y - l.y) + Math.hypot(l.vx, l.vy) * 0.2 < 0.6) {
        l.x = wanted.x
        l.y = wanted.y
        l.vx = l.vy = 0
      } else busy = true
    }
    for (const r of this.ripples) {
      if (r[3] <= 0) continue
      r[2] += seconds
      if (r[2] > 2.4) r[3] = 0
      else busy = true
    }
    this.wanted = wanted
    this.need ||= busy
    return busy
  }

  draw(moved: boolean) {
    const s = this.wanted
    if (!s || !(this.need || moved)) return
    const { gl, width: W, height: H, lamp } = this
    this.keep(s)
    const { program, at } = this.light
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.useProgram(program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.kept)
    gl.uniform1i(at.Z, 0)
    gl.uniform2f(at.R, W, H)
    gl.uniform1f(at.K, this.canvas.width / W)
    gl.uniform3f(at.L, lamp.x, lamp.y, H * 0.42)
    gl.uniform4f(at.C, s.nowX, s.card.cy, s.card.w, s.card.h)
    gl.uniform4f(at.S, s.strapWidth, 1, ...s.clip)
    gl.uniform4fv(at.W, this.ripples.flat())
    gl.uniform1f(at.X, s.nowX - s.card.cx)
    gl.uniform1f(at.port, W / H < 0.9 ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.need = false
  }

  /** Cloth never changes, so it is calculated once for each window size. The live part then only adds light. */
  private keep({ card }: SuitLight) {
    const { gl, width: W, height: H } = this
    const key = [W, H, card.cx | 0, card.cy | 0, card.h | 0].join()
    if (key === this.keptFor) return
    this.keptFor = key
    const w = Math.round(W * KEPT_SCALE)
    const h = Math.round(H * KEPT_SCALE)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.kept)
    const ready = () => {
      if (this.fine) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.kept, 0)
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    }
    if (!ready() && this.fine) {
      this.fine = false
      ready()
    }
    gl.bindTexture(gl.TEXTURE_2D, null)
    const { program, at } = this.folds
    gl.viewport(0, 0, w, h)
    gl.useProgram(program)
    gl.uniform2f(at.R, W, H)
    gl.uniform1f(at.K, h / H)
    gl.uniform4f(at.C, card.cx, card.cy, card.w, card.h)
    gl.uniform1f(at.port, W / H < 0.9 ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  dispose() {
    loseContext(this.gl)
  }
}
