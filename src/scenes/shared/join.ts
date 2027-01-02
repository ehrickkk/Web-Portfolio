import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, type Group, type Material } from 'three'

interface Piece {
  part: Mesh
  /** its corners: from here, so many */
  start: number
  count: number
}

/**
 * Parts that never move against each other are drawn together: one order for each material, not one for each part. A
 * phone needs about as long for an order with two triangles as for one with a thousand. The shadow does not care about
 * materials at all, so it gets everything in one single order. The picture is the same. The parts may be moved and
 * turned in the group, but not made larger or smaller.
 */
export function join(group: Group) {
  group.updateMatrixWorld(true)
  const piles = new Map<Material, Piece[]>()
  let points = 0
  let corners = 0
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const part = object as Mesh
    const { geometry: g, material } = part
    const materials = [material].flat()
    const all = { start: 0, count: g.index?.count ?? g.attributes.position.count, materialIndex: 0 }
    for (const { start, count, materialIndex = 0 } of materials.length > 1 ? g.groups : [all]) {
      const pile = piles.get(materials[materialIndex]) ?? []
      piles.set(materials[materialIndex], pile)
      pile.push({ part, start, count })
      points += g.index ? g.attributes.position.count : count
      corners += count
    }
  })

  const position = new Float32Array(points * 3)
  const normal = new Float32Array(points * 3)
  const uv = new Float32Array(points * 2)
  const index = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
  const whole = new BufferGeometry()
  let point = 0
  let corner = 0
  for (const [i, pile] of [...piles.values()].entries()) {
    const first = corner
    for (const { part, start, count } of pile) {
      const { attributes: from, index: order } = part.geometry
      const begin = order ? 0 : start
      const n = order ? from.position.count : count
      for (let c = 0; c < count; c++) index[corner + c] = point + (order ? order.getX(start + c) : c)
      turned(from.position.array, begin, n, part.matrixWorld.elements, 1, position, point)
      turned(from.normal.array, begin, n, part.matrixWorld.elements, 0, normal, point)
      uv.set(from.uv.array.slice(begin * 2, (begin + n) * 2), point * 2)
      point += n
      corner += count
    }
    whole.addGroup(first, corner - first, i)
  }
  whole.setAttribute('position', new BufferAttribute(position, 3))
  whole.setAttribute('normal', new BufferAttribute(normal, 3))
  whole.setAttribute('uv', new BufferAttribute(uv, 2))
  whole.setIndex(new BufferAttribute(index, 1))
  const mesh = new Mesh(whole, [...piles.keys()])
  mesh.receiveShadow = true
  group.clear()
  group.add(mesh, shadowOf(whole))
}

/** Writes n points, turned and moved like their part. moves: 1 for places, 0 for directions. */
function turned(from: ArrayLike<number>, begin: number, n: number, m: number[], moves: 0 | 1, to: Float32Array, at: number) {
  for (let i = begin * 3, o = at * 3; i < (begin + n) * 3; i += 3, o += 3) {
    const x = from[i]
    const y = from[i + 1]
    const z = from[i + 2]
    for (let a = 0; a < 3; a++) to[o + a] = m[a] * x + m[a + 4] * y + m[a + 8] * z + m[a + 12] * moves
  }
}

/** Throws the shadow of these triangles and is never seen itself: outside of the shadow it has no triangles. */
function shadowOf(whole: BufferGeometry): Mesh {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', whole.attributes.position)
  geometry.setIndex(whole.index)
  geometry.setDrawRange(0, 0)
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, Infinity)
  mesh.onAfterShadow = () => geometry.setDrawRange(0, 0)
  return mesh
}
