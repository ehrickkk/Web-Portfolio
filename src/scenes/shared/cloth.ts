import {
  CanvasTexture, ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial,
  RepeatWrapping, SRGBColorSpace, type WebGLRenderer,
} from 'three'
import { canvas2d, type Draw2D } from './canvas'
import { clamp } from './math'

interface ClothSize {
  w: number
  /** length after which the drawing begins again */
  len: number
  scale: number
  base: string
  ink: string
  draw: Draw2D
  /** width of one thread */
  pick: number
}

/** Woven cloth: a colour with a drawing on it, and the relief of the weave. */
export function cloth(renderer: WebGLRenderer, { w, len, scale, base, ink, draw, pick }: ClothSize): MeshPhysicalMaterial {
  const W = Math.round(w * scale)
  const H = Math.round(len * scale)
  const ctx = canvas2d(W, H)
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)
  ctx.scale(scale, scale)
  ctx.fillStyle = ctx.strokeStyle = ink
  draw(ctx)
  const picture = ctx.getImageData(0, 0, W, H)
  const colour = picture.data
  const thread = pick * scale
  /** height of the weave at one point */
  const weave = (x: number, y: number) => {
    const u = x / thread
    const v = y / (thread * 0.62)
    const over = (Math.floor(u) + Math.floor(v)) & 1
    return (
      (over ? Math.sin((u % 1) * Math.PI) * 0.8 + 0.2 : Math.sin((v % 1) * Math.PI)) *
      (0.75 + 0.25 * Math.sin(Math.floor(v) * 12.9 + Math.floor(u) * 4.1))
    )
  }
  const height = new Float32Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) height[y * W + x] = weave(x, y) * (Math.min(x, W - 1 - x) / scale < 3 ? 0.55 : 1)
  const relief = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const k = 0.74 + 0.3 * height[i]
      for (let c = 0; c < 3; c++) {
        const v = colour[i * 4 + c]
        colour[i * 4 + c] = clamp(v * k + (v < 60 ? 6 * height[i] : 0), 0, 255)
      }
      const a = height[y * W + Math.min(W - 1, x + 1)] - height[y * W + Math.max(0, x - 1)]
      const b = height[Math.min(H - 1, y + 1) * W + x] - height[Math.max(0, y - 1) * W + x]
      const nx = -a * 0.7
      const ny = b * 0.7
      const l = 1 / Math.hypot(nx, ny, 1)
      const o = ((H - 1 - y) * W + x) * 4
      relief[o] = (nx * l * 0.5 + 0.5) * 255
      relief[o + 1] = (ny * l * 0.5 + 0.5) * 255
      relief[o + 2] = (l * 0.5 + 0.5) * 255
      relief[o + 3] = 255
    }
  ctx.putImageData(picture, 0, 0)
  const map = new CanvasTexture(ctx.canvas)
  map.colorSpace = SRGBColorSpace
  const normalMap = new DataTexture(relief, W, H)
  for (const t of [map, normalMap]) {
    t.wrapS = ClampToEdgeWrapping
    t.wrapT = RepeatWrapping
    t.generateMipmaps = true
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    t.needsUpdate = true
  }
  return new MeshPhysicalMaterial({
    map, normalMap, roughness: 0.92, metalness: 0, sheen: 0.35, sheenRoughness: 0.6, envMapIntensity: 0.62,
  })
}
