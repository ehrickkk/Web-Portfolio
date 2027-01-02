import { NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'

/** The window of a 3D scene. One unit is one CSS pixel at depth 0; x to the right, y up, 0 in the middle. */
export class Stage {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(30, 1, 10, 6000)
  readonly distance: number
  width = 0
  height = 0
  private sharpness = 0
  private best = 1

  constructor(canvas: HTMLCanvasElement, distance: number) {
    this.distance = distance
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0, 0)
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.toneMappingExposure = 1
  }

  size(width: number, height: number, pixelRatio: number) {
    this.width = width
    this.height = height
    this.best = Math.min(pixelRatio, width < 800 ? 2 : 1.75)
    this.sharpness = this.best
    this.renderer.setPixelRatio(this.best)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.fov = (Math.atan(height / 2 / this.distance) * 360) / Math.PI
    this.camera.position.set(0, 0, this.distance)
    this.camera.updateProjectionMatrix()
  }

  /** part: how much of the best sharpness. Never coarser than one pixel for each CSS pixel. */
  sharpen(part: number) {
    const k = Math.max(Math.min(1, this.best), this.best * part)
    if (k === this.sharpness) return
    this.sharpness = k
    this.renderer.setPixelRatio(k)
  }

  /** From pixels of the window to the world. */
  at(px: number, py: number, z = 0): Vector3 {
    const k = (this.distance - z) / this.distance
    return new Vector3((px - this.width / 2) * k, (this.height / 2 - py) * k, z)
  }

  /** From the world to pixels of the window. The third number is the size there. */
  px(v: Vector3): [x: number, y: number, size: number] {
    const k = this.distance / (this.distance - v.z)
    return [v.x * k + this.width / 2, this.height / 2 - v.y * k, k]
  }

  draw() {
    this.renderer.render(this.scene, this.camera)
  }

  /** dispose() alone keeps the graphics context. A phone has only a few of them. */
  dispose() {
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
