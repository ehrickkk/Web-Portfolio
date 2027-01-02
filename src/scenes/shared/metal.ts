import {
  BufferAttribute, BufferGeometry, Color, DataTexture, ExtrudeGeometry, LinearFilter, LinearMipmapLinearFilter,
  Material, Mesh, MeshPhysicalMaterial, Path, RGBAFormat, Shape, SRGBColorSpace, Texture,
  type MeshPhysicalMaterialParameters, type Object3D, type WebGLRenderer,
} from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvas2d, type Draw2D } from './canvas'
import { markOutlines } from './mark'
import { clamp, mix } from './math'

/** Polished chrome, the finish Eric chose (A10). */
export const CHROME = {
  /** how much a face is curved, so that reflections travel across it */
  bow: 0.62,
  color: '#eef0f1',
  rough: 0.07,
  edge: '#ffffff',
  edgeRough: 0.05,
  ink: '#0c0c0b',
  inkRough: 0.95,
  /** the frosted strip behind the text (A15) */
  frostRough: 0.62,
  frostMetal: 0.55,
} as const

export const metal = (color: string, roughness: number, more?: MeshPhysicalMaterialParameters) =>
  new MeshPhysicalMaterial({ color, roughness, metalness: 1, ...more })

/** Draws a rectangle with round corners into a shape or a hole. */
export function roundRect<T extends Path>(path: T, x: number, y: number, w: number, h: number, radius: number): T {
  const r = Math.min(radius, w / 2, h / 2)
  path.moveTo(x + r, y)
  path.lineTo(x + w - r, y)
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  path.lineTo(x + w, y + h - r)
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  path.lineTo(x + r, y + h)
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  path.lineTo(x, y + r)
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return path
}

/** The EL mark as holes for a plate. x is the left edge, y the top edge (y up). */
export const markHoles = (x: number, y: number, width: number): Path[] =>
  markOutlines(width).map((part) => {
    const hole = new Path()
    part.forEach(([px, py], i) => (i ? hole.lineTo(x + px, y - py) : hole.moveTo(x + px, y - py)))
    hole.closePath()
    return hole
  })

interface PlateSize {
  w: number
  h: number
  r: number
  depth: number
  bevel: number
  holes?: Path[]
  seg: number
}

/** A plate with a bevelled edge and real holes. Three parts, each with its own material: front, back, edge. */
export function plate({ w, h, r, depth, bevel, holes = [], seg }: PlateSize): BufferGeometry {
  const shape = roundRect(new Shape(), -w / 2, -h / 2, w, h, r)
  shape.holes = holes
  const raw = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: 3, curveSegments: seg,
  })
  raw.translate(0, 0, -(depth - 2 * bevel) / 2)
  const solid = toCreasedNormals(raw, 0.62)
  const P = solid.attributes.position.array
  const N = solid.attributes.normal.array

  // Sort the triangles: front, back, edge. The two flat sides get exactly straight normals.
  const groups: number[][] = [[], [], []]
  for (let i = 0; i < P.length; i += 9) {
    const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2]
    const bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2]
    const cz = ax * by - ay * bx
    const nz = cz / (Math.hypot(ay * bz - az * by, az * bx - ax * bz, cz) || 1)
    const group = nz > 0.999 ? 0 : nz < -0.999 ? 1 : 2
    groups[group].push(i)
    if (group < 2)
      for (let j = 0; j < 9; j += 3) {
        N[i + j] = N[i + j + 1] = 0
        N[i + j + 2] = group ? -1 : 1
      }
  }
  const position = new Float32Array(P.length)
  const normal = new Float32Array(P.length)
  const uv = new Float32Array((P.length / 3) * 2)
  const sorted = new BufferGeometry()
  let k = 0
  groups.forEach((group, side) => {
    sorted.addGroup(k / 3, group.length * 3, side)
    for (const i of group)
      for (let j = 0; j < 9; j += 3, k += 3) {
        for (let a = 0; a < 3; a++) {
          position[k + a] = P[i + j + a]
          normal[k + a] = N[i + j + a]
        }
        const u = P[i + j] / w + 0.5
        uv[(k / 3) * 2] = side === 1 ? 1 - u : u
        uv[(k / 3) * 2 + 1] = P[i + j + 1] / h + 0.5
      }
  })
  sorted.setAttribute('position', new BufferAttribute(position, 3))
  sorted.setAttribute('normal', new BufferAttribute(normal, 3))
  sorted.setAttribute('uv', new BufferAttribute(uv, 2))
  raw.dispose()
  solid.dispose()
  return sorted
}

/** Bends the normals of a small flat part, so that it catches light like a rounded one. */
export function bow(geometry: BufferGeometry, w: number, h: number, ax: number, ay: number): BufferGeometry {
  const p = geometry.attributes.position.array
  const n = geometry.attributes.normal.array
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(n[i + 2]) <= 0.99) continue
    const x = (p[i] / w) * ax
    const y = (p[i + 1] / h) * ay
    const l = 1 / Math.hypot(x, y, 1)
    n[i] = x * l
    n[i + 1] = y * l
    n[i + 2] *= l
  }
  return geometry
}

interface FaceSize {
  w: number
  h: number
  /** pixels for each CSS pixel */
  scale: number
  /** what is printed on the metal */
  draw: Draw2D
  /** where the metal is frosted: from this height down */
  frostFrom: number
}

/** One printed side of the card: the drawing becomes colour, roughness and metalness of a chrome plate. */
export function face(renderer: WebGLRenderer, { w, h, scale, draw, frostFrom }: FaceSize): MeshPhysicalMaterial {
  const W = Math.round(w * scale)
  const H = Math.round(h * scale)
  const ctx = canvas2d(W, H)
  ctx.scale(scale, scale)
  ctx.fillStyle = ctx.strokeStyle = CHROME.ink
  draw(ctx)
  const ink = ctx.getImageData(0, 0, W, H).data
  const bare = new Color(CHROME.color).convertLinearToSRGB()
  const metalColor = [bare.r * 255, bare.g * 255, bare.b * 255]
  const colour = new Uint8Array(W * H * 4)
  const surface = new Uint8Array(W * H * 4) // green: roughness, blue: metalness
  for (let y = 0; y < H; y++) {
    const frosted = y >= frostFrom * scale
    const rough = frosted ? CHROME.frostRough : CHROME.rough
    const metalness = frosted ? CHROME.frostMetal : 1
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const o = ((H - 1 - y) * W + x) * 4 // pictures of three.js start at the bottom
      const a = ink[i + 3] / 255
      for (let c = 0; c < 3; c++) colour[o + c] = clamp(mix(metalColor[c], ink[i + c], a), 0, 255)
      colour[o + 3] = 255
      surface[o + 1] = clamp(mix(rough, CHROME.inkRough, a), 0.03, 1) * 255
      surface[o + 2] = mix(metalness, 0, a) * 255
      surface[o + 3] = 255
    }
  }
  const texture = (data: Uint8Array<ArrayBuffer>) => {
    const t = new DataTexture(data, W, H, RGBAFormat)
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.generateMipmaps = true
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    t.needsUpdate = true
    return t
  }
  const map = texture(colour)
  map.colorSpace = SRGBColorSpace
  const surfaceMap = texture(surface)
  // Chrome has no relief. One flat point is enough, and it switches on the part of the shader that the curve below needs.
  const flat = new DataTexture(new Uint8Array([127, 127, 255, 255]), 1, 1, RGBAFormat)
  flat.needsUpdate = true
  const material = new MeshPhysicalMaterial({
    map, roughnessMap: surfaceMap, metalnessMap: surfaceMap, normalMap: flat, roughness: 1, metalness: 1,
  })
  // A real plate is never perfectly flat: a very slight crown lets reflections travel across the face.
  const bx = CHROME.bow.toFixed(3)
  const by = (CHROME.bow * 0.62).toFixed(3)
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>\nnormal=normalize(normal+tbn[0]*(vMapUv.x-.5)*${bx}+tbn[1]*(vMapUv.y-.5)*${by});`,
    )
  }
  material.customProgramCacheKey = () => `crown${bx}${by}`
  return material
}

/** A photo as print on metal: white paper becomes bare metal, dark tones become ink. */
export function printPhoto(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  from: [x: number, y: number, w: number, h: number],
  to: [x: number, y: number, w: number, h: number],
  scale: number,
) {
  if (!photo.naturalWidth) return
  const W = Math.round(to[2] * scale)
  const H = Math.round(to[3] * scale)
  const print = canvas2d(W, H)
  print.imageSmoothingQuality = 'high'
  print.drawImage(photo, ...from, 0, 0, W, H)
  const picture = print.getImageData(0, 0, W, H)
  const d = picture.data
  for (let i = 0; i < d.length; i += 4) {
    const tone = clamp((0.985 - d[i] / 255) / 0.9)
    d[i] = d[i + 1] = 13
    d[i + 2] = 12
    d[i + 3] = 255 * Math.pow(tone, 1.22)
  }
  print.putImageData(picture, 0, 0)
  ctx.drawImage(print.canvas, ...to)
}

/** Gives the graphics memory of everything below these objects back. */
export function trash(...objects: (Object3D | undefined)[]) {
  for (const object of objects)
    object?.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const mesh = part as Mesh
      mesh.geometry.dispose()
      for (const material of [mesh.material].flat() as Material[]) {
        for (const value of Object.values(material)) if (value instanceof Texture && !value.isRenderTargetTexture) value.dispose()
        material.dispose()
      }
    })
}
