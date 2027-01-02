import { BoxGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Shape, Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { join } from '../../src/scenes/shared/join.ts'

/** every triangle as text, sorted, so the order does not count. print: with the place in the printed picture */
function triangles(mesh: Mesh, print = false): string[] {
  const g = mesh.geometry as BufferGeometry
  const { position: p, uv } = g.attributes
  const at = new Vector3()
  const corner = (i: number) => {
    const v = g.index ? g.index.getX(i) : i
    const place = at.fromBufferAttribute(p, v).applyMatrix4(mesh.matrixWorld).toArray()
    return [...place, ...(print ? [uv.getX(v), uv.getY(v)] : [])].map((n) => (Math.abs(n) < 0.0005 ? 0 : n).toFixed(3)).join()
  }
  const list: string[] = []
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) list.push([0, 1, 2].map((k) => corner(i + k)).join(' '))
  return list.sort()
}
const meshes = (group: Group) => {
  const list: Mesh[] = []
  group.updateMatrixWorld(true)
  group.traverse((o) => void (o instanceof Mesh && list.push(o)))
  return list
}
function card() {
  const [steel, black] = [new MeshBasicMaterial(), new MeshBasicMaterial()]
  const group = new Group()
  const shape = new Shape([[0, 0], [3, 0], [3, 2]].map(([x, y]) => ({ x, y }) as never))
  for (const x of [-5, 5]) {
    const screw = new Group()
    screw.position.set(x, 1, 2)
    screw.rotation.y = x
    const head = new Mesh(new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }), [steel, black])
    const hole = new Mesh(new BoxGeometry(1, 2, 3), black)
    hole.position.z = 0.5
    screw.add(head, hole)
    group.add(screw)
  }
  return { group, steel, black }
}

describe('parts that are drawn together', () => {
  it('keep every triangle in its place and its material, with one order for each material', () => {
    const { group, steel, black } = card()
    const all = meshes(group).flatMap((m) => triangles(m, true)).sort()
    join(group)
    const [seen, ...more] = meshes(group).filter((m) => !m.castShadow)
    expect(more).toHaveLength(0)
    expect(seen.material).toEqual([steel, black])
    expect(triangles(seen, true)).toEqual(all)
    // Two triangular lids are steel. Their three sides and the box are black.
    const [lids, rest] = [2 * 2 * 3, 2 * (6 + 12) * 3]
    expect(seen.geometry.groups).toEqual([
      { start: 0, count: lids, materialIndex: 0 },
      { start: lids, count: rest, materialIndex: 1 },
    ])
    const flat = seen.geometry.attributes.normal
    const corner = seen.geometry.index!
    for (let i = 0; i < lids; i++) expect(Math.abs(flat.getY(corner.getX(i))), 'a lid does not look up').toBeLessThan(0.001)
  })
  it('throw one shadow with everything in it, that is never seen itself', () => {
    const { group } = card()
    const all = meshes(group).flatMap((m) => triangles(m)).sort()
    join(group)
    const [shadow, ...more] = meshes(group).filter((m) => m.castShadow)
    expect(more).toHaveLength(0)
    expect(triangles(shadow)).toEqual(all)
    expect(shadow.geometry.drawRange.count).toBe(0)
    const call = (f: unknown) => (f as () => void)()
    call(shadow.onBeforeShadow)
    expect(shadow.geometry.drawRange.count).toBe(Infinity)
    call(shadow.onAfterShadow)
    expect(shadow.geometry.drawRange.count).toBe(0)
  })
  it('have light from the right side: every normal stands on its own triangle', () => {
    const { group } = card()
    join(group)
    for (const { geometry } of meshes(group).filter((m) => !m.castShadow)) {
      const { position, normal } = geometry.attributes
      const [a, b, c, n] = [0, 1, 2, 3].map(() => new Vector3())
      for (let i = 0; i < geometry.index!.count; i += 3) {
        const at = [0, 1, 2].map((k) => geometry.index!.getX(i + k))
        ;[a, b, c].forEach((v, k) => v.fromBufferAttribute(position, at[k]))
        const straight = b.sub(a).cross(c.sub(a)).normalize()
        for (const v of at) expect(n.fromBufferAttribute(normal, v).distanceTo(straight)).toBeLessThan(0.001)
      }
    }
  })
})
