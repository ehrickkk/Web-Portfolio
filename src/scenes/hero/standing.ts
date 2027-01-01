import type { MakeScene } from '../../engine/scene'
import { Camera } from './camera'
import type { HeroData } from './data'
import { layersStanding, setUpright } from './layers'
import { planHero, type Plan } from './plan'
import { Words } from './words'

/** The hero without 3D: the same picture, standing still. The camera move works here too. */
export const makeStandingHero: MakeScene<HeroData> = async (host, { data, calm, onEvent }) => {
  const { layers, flatCard } = layersStanding(host)
  const camera = new Camera(layers, calm)
  let plan: Plan | null = null
  let words: Words | null = null
  let room = data.room
  const move = (place: number) => {
    if (plan && words) camera.move(place, plan, words.left)
  }
  let size: [number, number] = [0, 0]
  const lay = () => {
    if (!size[0]) return
    const { bar, foot } = room()
    plan = planHero(...size, bar, foot)
    setUpright(layers, plan.upright)
    if (words) words.size(plan)
    else words = new Words(layers.words, plan, true)
    new Words(layers.copies, plan, true)
    const k = plan.card.w / 320
    flatCard.style.width = `${480 * k}px`
    flatCard.style.transform = `translate(${plan.card.cx - 240 * k}px,${plan.card.cy - 600 * k}px)`
    move(camera.place)
  }
  queueMicrotask(() => onEvent({ type: 'ready' }))
  return {
    resize(width, height) {
      size = [width, height]
      lay()
      layers.show()
    },
    progress: move,
    update(next) {
      room = next.room
      lay()
    },
    select() {},
    pointer() {},
    play() {},
    anchors: () => ({}),
    awake() {},
    dispose: () => layers.root.remove(),
  }
}
