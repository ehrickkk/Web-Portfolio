/**
 * What every drawing (scene) can do, so that one part of the site can start, pause and remove all of them.
 * A scene only draws. All words, links and buttons belong to React, so the page is complete without any scene.
 */
export interface ScenePointer {
  /** `cancel`: the browser took the finger for scrolling. `push`: an arrow key, x and y are its direction */
  kind: 'move' | 'press' | 'release' | 'cancel' | 'leave' | 'push'
  /** pixels from the top left corner of the scene */
  x: number
  y: number
  touch: boolean
}

export interface Scene<D> {
  resize(width: number, height: number, pixelRatio: number): void
  /** place in the section, 0 to 1 */
  progress(p: number): void
  /** new content */
  update(data: D): void
  /** the chosen entry: a track, a key, a project */
  select(id: string | null): void
  /** drag the card, turn the record */
  pointer(e: ScenePointer): void
  /** once more */
  play(): void
  /** where words must stand next to the 3D */
  anchors(): Record<string, [x: number, y: number]>
  /** out of sight: nothing is drawn */
  awake(on: boolean): void
  /** gives the graphics memory back */
  dispose(): void
}

export type SceneEvent = { type: 'select' | 'done' | 'lost'; id?: string }

/** This device has no 3D at all. Trying again makes no sense. */
export class NoGraphics extends Error {
  override name = 'NoGraphics'
}

export type MakeScene<D> = (
  /** the scene makes its own canvases in here. The hero needs three */
  host: HTMLElement,
  options: {
    data: D
    calm: boolean
    /** where the camera is at the start, 0 to 1 */
    place: number
    /** a standing picture is shown until now, so the scene takes over in one step */
    again: boolean
    onEvent: (e: SceneEvent) => void
  },
) => Promise<Scene<D>>
