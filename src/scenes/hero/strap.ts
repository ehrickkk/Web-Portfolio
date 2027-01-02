import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Mesh, ShaderMaterial, Vector3, type Material,
} from 'three'
import { clamp } from '../shared/math'

const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
/** rings along the strap, and points on each ring: front 2, back 2, edges 4 */
const RINGS = 72
const POINTS = 8

/** The woven strap that you see. It follows the beads of the physics. */
export class Strap {
  readonly mesh: Mesh
  readonly geometry = new BufferGeometry()
  /** middle line, from the anchor to the clip */
  readonly line = Array.from({ length: RINGS }, () => vec())
  /** length after which the woven drawing begins again */
  readonly repeat: number
  width: number
  private readonly thick: number
  private readonly across = Array.from({ length: RINGS }, () => vec())
  private readonly curve = new CatmullRomCurve3([vec(), vec(0, 1)], false, 'centripetal')
  private twist: number | null = null

  constructor(o: { width: number; thick: number; repeat: number; front: Material; back: Material; edge: Material }) {
    this.width = o.width
    this.thick = o.thick
    this.repeat = o.repeat
    const g = this.geometry
    g.setAttribute('position', new BufferAttribute(new Float32Array(RINGS * POINTS * 3), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(RINGS * POINTS * 3), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(RINGS * POINTS * 2), 2))
    const index: number[] = []
    for (const [material, sides] of [[0], [2], [4, 6]].entries()) {
      const start = index.length
      for (const first of sides)
        for (let i = 0; i < RINGS - 1; i++) {
          const a = i * POINTS + first
          const b = a + POINTS
          index.push(a, b, a + 1, a + 1, b, b + 1)
        }
      g.addGroup(start, index.length - start, material)
    }
    g.setIndex(index)
    this.mesh = new Mesh(g, [o.front, o.back, o.edge])
    this.mesh.frustumCulled = false
  }

  /** endAcross: the direction of the width at the clip */
  update(beads: Vector3[], endAcross: Vector3, repeat: number) {
    const { line: P, across: S, curve } = this
    curve.points = beads
    P.forEach((p, i) => curve.getPoint(i / (RINGS - 1), p))
    const along = P.map((_, i) => P[Math.min(RINGS - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize())
    const start = vec(1, 0, 0)
    S[0].copy(start).addScaledVector(along[0], -start.dot(along[0])).normalize()
    for (let i = 1; i < RINGS; i++) S[i].copy(S[i - 1]).addScaledVector(along[i], -S[i - 1].dot(along[i])).normalize()
    const last = RINGS - 1
    const end = endAcross.clone().addScaledVector(along[last], -endAcross.dot(along[last])).normalize()
    const q = vec().crossVectors(along[last], S[last])
    const twist = this.untangle(Math.atan2(end.dot(q), end.dot(S[last])))

    const position = this.geometry.attributes.position.array
    const normal = this.geometry.attributes.normal.array
    const uv = this.geometry.attributes.uv.array
    const w = this.width / 2
    const h = this.thick / 2
    const lengths = [0]
    for (let i = 1; i < RINGS; i++) lengths.push(lengths[i - 1] + P[i].distanceTo(P[i - 1]))
    const whole = lengths[last]
    const side = vec(), front = vec(), back = vec(), left = vec()
    for (let i = 0; i < RINGS; i++) {
      const f = i / last
      const angle = twist * f * f * (3 - 2 * f)
      const v = (whole - lengths[i]) / repeat
      q.crossVectors(along[i], S[i])
      side.copy(S[i]).multiplyScalar(Math.cos(angle)).addScaledVector(q, Math.sin(angle))
      front.crossVectors(side, along[i]).negate()
      back.copy(front).negate()
      left.copy(side).negate()
      const set = (k: number, a: number, b: number, n: Vector3, u: number) => {
        const j = (i * POINTS + k) * 3
        position[j] = P[i].x + side.x * a + front.x * b
        position[j + 1] = P[i].y + side.y * a + front.y * b
        position[j + 2] = P[i].z + side.z * a + front.z * b
        normal[j] = n.x
        normal[j + 1] = n.y
        normal[j + 2] = n.z
        uv[(i * POINTS + k) * 2] = u
        uv[(i * POINTS + k) * 2 + 1] = v
      }
      set(0, -w, h, front, 0)
      set(1, w, h, front, 1)
      set(2, w, -h, back, 0)
      set(3, -w, -h, back, 1)
      set(4, w, h, side, 0)
      set(5, w, -h, side, 1)
      set(6, -w, -h, left, 0)
      set(7, -w, h, left, 1)
    }
    for (const k of ['position', 'normal', 'uv']) this.geometry.attributes[k].needsUpdate = true
  }

  /** A strap that was turned stays turned, but never more than three quarters. */
  private untangle(angle: number): number {
    let a = angle
    if (this.twist !== null) {
      while (a - this.twist > Math.PI) a -= 2 * Math.PI
      while (a - this.twist < -Math.PI) a += 2 * Math.PI
      if (Math.abs(a) > Math.PI * 1.5) a -= Math.sign(a) * 2 * Math.PI
    }
    return (this.twist = a)
  }
}

interface ShadowLook {
  /** where the light comes from */
  light: [number, number, number]
  strength: number
  /** how much wider than the strap, in pixels */
  grow: number
}

/** A soft band along the middle of the strap, shifted by the light. A twist makes it narrower and never tears it. */
export class StrapShadow {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  private readonly geometry = new BufferGeometry()
  private readonly middle = new Float32Array(RINGS * 3)
  private readonly strap: Strap
  private readonly look: ShadowLook

  constructor(strap: Strap, look: ShadowLook) {
    this.strap = strap
    this.look = look
    const g = this.geometry
    const uv = new Float32Array(RINGS * 4)
    const index: number[] = []
    for (let i = 0; i < RINGS; i++) {
      uv[i * 4] = -1
      uv[i * 4 + 2] = 1
      if (i < RINGS - 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(RINGS * 6), 3))
    g.setAttribute('uv', new BufferAttribute(uv, 2))
    g.setIndex(index)
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { c: { value: new Color('#000000') }, k: { value: look.strength } },
        vertexShader:
          'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.9999;}',
        fragmentShader:
          'varying float u;uniform vec3 c;uniform float k;void main(){float a=1.-smoothstep(.25,1.,abs(u));gl_FragColor=vec4(c,a*k);}',
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -11
  }

  update() {
    const out = this.geometry.attributes.position.array
    const g = this.strap.geometry.attributes.position.array
    const [lx, ly, lz] = this.look.light
    const c = this.middle
    for (let i = 0; i < RINGS; i++) {
      const j = i * POINTS * 3
      const x = (v: number) => g[j + v] - (lx * g[j + v + 2]) / lz
      const y = (v: number) => g[j + v + 1] - (ly * g[j + v + 2]) / lz
      c[i * 3] = (x(0) + x(3)) / 2
      c[i * 3 + 1] = (y(0) + y(3)) / 2
      c[i * 3 + 2] = Math.hypot(x(0) - x(3), y(0) - y(3)) / 2
    }
    c[1] += 90 // it starts above the window, so its own end never shows
    const P = this.strap.line
    let length = 0
    for (let i = 1; i < RINGS; i++) length += P[i].distanceTo(P[i - 1])
    // A slack, bunched-up strap casts next to nothing.
    const taut = clamp((P[0].distanceTo(P[RINGS - 1]) / (length || 1) - 0.6) / 0.3)
    const full = (length * 4) / (RINGS - 1)
    this.mesh.material.uniforms.k.value = this.look.strength * taut * taut
    this.mesh.visible = taut > 0.01
    let nx = 1
    let ny = 0
    for (let i = 0; i < RINGS; i++) {
      const a = Math.max(0, i - 2) * 3
      const b = Math.min(RINGS - 1, i + 2) * 3
      const tx = c[b] - c[a]
      const ty = c[b + 1] - c[a + 1]
      const l = Math.hypot(tx, ty)
      if (l > 0.5) {
        nx = -ty / l
        ny = tx / l
      }
      let w = 0
      for (let k = -2; k <= 2; k++) w += c[clamp(i + k, 0, RINGS - 1) * 3 + 2] / 5
      w = (w + this.look.grow) * clamp((l / full) * 1.6)
      const o = i * 6
      out[o] = c[i * 3] - nx * w
      out[o + 1] = c[i * 3 + 1] - ny * w
      out[o + 3] = c[i * 3] + nx * w
      out[o + 4] = c[i * 3 + 1] + ny * w
      out[o + 2] = out[o + 5] = 0
    }
    this.geometry.attributes.position.needsUpdate = true
  }
}
