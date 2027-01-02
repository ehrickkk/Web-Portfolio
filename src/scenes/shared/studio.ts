import {
  BackSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3,
  type WebGLRenderer, type WebGLRenderTarget,
} from 'three'

export interface StudioLight {
  /** colour of the lamps */
  warm?: [number, number, number]
  /** light that comes back from the floor */
  floor?: [number, number, number]
  level?: number
  dark?: number
  /** a dim room with slanted soft lights, for metal on a dark page */
  sheen?: boolean
}

/**
 * The soft part of the light is made by the graphics card. In the Safari engine of a test computer it sometimes stayed
 * black, and then the metal looks dark and dirty. One point is enough to know. The scene then gets one new try.
 */
function isComplete(renderer: WebGLRenderer, target: WebGLRenderTarget): boolean {
  const gl = renderer.getContext()
  const point = new Uint16Array(4)
  while (gl.getError()) {
    // forget older errors
  }
  renderer.readRenderTargetPixels(target, SOFT.x, SOFT.y, 1, 1, point)
  // A device that does not allow this reading is not a device with wrong light.
  return gl.getError() !== gl.NO_ERROR || point[0] + point[1] + point[2] > 0
}
/** a point in the first soft level of the light, in a picture of 768 × 1024 */
const SOFT = { x: 40, y: 600 }

/** The photo studio that the metal reflects. Call dispose() on the result when the scene ends. */
export function studio(renderer: WebGLRenderer, light: StudioLight): WebGLRenderTarget {
  const { warm = [1, 0.985, 0.955], floor = [0.62, 0.58, 0.5], level = 1, dark = 0.16, sheen = false } = light
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      w: { value: new Vector3(...warm) },
      f: { value: new Vector3(...floor) },
      lv: { value: level },
      dk: { value: dark },
    },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `#define LAMPS ${sheen ? '.42\n#define SHEEN' : '1.'}
      varying vec3 d;uniform vec3 w,f;uniform float lv,dk;
      float box(vec2 p,vec2 c,vec2 s,float e){vec2 q=smoothstep(-e,e,s-abs(p-c));return q.x*q.y;}
      void main(){vec3 n=normalize(d);
        vec2 p=vec2(atan(n.x,n.z),asin(clamp(n.y,-1.,1.)));           /* angles seen from the card, 0,0 is the viewer */
        vec3 c=vec3(dk)*mix(.55,1.25,smoothstep(-1.2,1.2,p.y));
        c+=w*(LAMPS*3.1)*box(p,vec2(-.62,.62),vec2(.62,.34),.26);     /* big soft box, upper left */
        #ifdef SHEEN
        vec2 g=vec2(p.x+p.y*.55,p.y);
        c+=w*.47*box(p,vec2(-.05,0.),vec2(1.2,.8),.5);
        c+=w*1.75*box(g,vec2(-.34,.05),vec2(.1,1.2),.1);
        c+=w*1.25*box(g,vec2(.1,.05),vec2(.035,1.2),.075);
        c+=w*.4*box(g,vec2(-.78,.05),vec2(.06,1.2),.1);
        c+=w*.7*box(g,vec2(.62,.05),vec2(.05,1.2),.1);
        #else
        c+=w*1.15*box(p,vec2(.1,.02),vec2(.55,.2),.34);               /* low fill in front */
        c+=w*1.5*box(p,vec2(-.2,.05),vec2(.05,.7),.13);               /* soft band just off centre: the sheen that crosses the card */
        #endif
        c+=w*(LAMPS*6.)*box(p,vec2(.86,.1),vec2(.05,.95),.05);        /* thin strip, right: the travelling highlight */
        c+=w*2.2*box(p,vec2(-1.75,.1),vec2(.16,.8),.12);              /* rim, far left */
        c+=w*2.4*box(p,vec2(2.2,.3),vec2(.4,.6),.3);
        c+=f*.75*smoothstep(-.15,-1.2,p.y);                           /* bounce from the page below */
        gl_FragColor=vec4(c*lv,1.);}`,
  })
  const scene = new Scene()
  const sphere = new SphereGeometry(10, 48, 32)
  scene.add(new Mesh(sphere, material))
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0, 0.1, 100)
  generator.dispose()
  sphere.dispose()
  material.dispose()
  if (!isComplete(renderer, target)) {
    target.dispose()
    throw new Error('The studio light is not complete')
  }
  return target
}
