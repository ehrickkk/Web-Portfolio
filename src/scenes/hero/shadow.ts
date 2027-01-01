import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three'
import type { Rig } from './rig'

const LIGHT = [-0.34, 0.62, 1] as const

/** The shadow of the card on the suit. It follows the real outline and gets softer when the card lifts. */
export class CardShadow {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly strength: number

  constructor({ w, h, r, strength }: { w: number; h: number; r: number; strength: number }) {
    this.strength = strength
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        c: { value: new Color('#000000') },
        k: { value: strength },
        s: { value: new Vector2(w / 2, h / 2) },
        r: { value: r },
        b: { value: 20 },
        pad: { value: 160 },
        sx: { value: new Vector2(1, 1) },
      },
      vertexShader:
        'varying vec2 q;uniform vec2 s,sx;uniform float pad;void main(){q=position.xy*2.*(s+pad/sx);gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(q,0.,1.);gl_Position.z=gl_Position.w*.9999;}',
      fragmentShader: `varying vec2 q;uniform vec3 c;uniform float k,r,b;uniform vec2 s,sx;
        float sd(vec2 p,vec2 e,float R){vec2 d=abs(p)-e+R;return length(max(d,0.))+min(max(d.x,d.y),0.)-R;}
        void main(){vec2 p=q*sx,e=s*sx;float d=sd(p,e,min(r,min(e.x,e.y)));float a=1.-smoothstep(-b,b,d);float t=1.-smoothstep(-b*.32,b*.32,d-1.);a=a*.72+t*.28;gl_FragColor=vec4(c,a*a*k);}`,
    })
    this.mesh = new Mesh(new PlaneGeometry(1, 1), material)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = -10
  }

  update(rig: Rig) {
    const [lx, ly, lz] = LIGHT
    const up = rig.down.clone().negate()
    const cast = (v: Vector3) => {
      v.x -= (lx * v.z) / lz
      v.y -= (ly * v.z) / lz
      v.z = 0
      return v
    }
    const c = cast(rig.centre.clone())
    const a = cast(rig.right.clone())
    const b = cast(up.clone())
    const la = Math.max(0.04, a.length())
    const lb = Math.max(0.04, b.length())
    if (a.length() < 0.04) a.set(0.04, 0, 0)
    this.mesh.matrix.makeBasis(a, b, new Vector3(0, 0, 1)).setPosition(c.x, c.y, 0)
    this.mesh.matrixWorldNeedsUpdate = true
    const z = Math.max(4, rig.centre.z)
    const { sx, b: blur, k } = this.mesh.material.uniforms
    ;(sx.value as Vector2).set(la, lb)
    blur.value = 7 + z * 0.34
    // Almost gone while the card shows only its edge.
    k.value = this.strength * (1 / (1 + z * 0.0042)) * (0.06 + 0.94 * (rig.right.x * up.y - rig.right.y * up.x) ** 2)
  }
}
