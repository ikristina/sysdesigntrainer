// "Copy diagram": the sim graph drawn into the sketch with the library's shapes, at the graph's positions.
// Blocks become their library item, regions/AZs dashed frames, notes text, edges arrows bound to both ends
// (so they follow when a shape is moved). Plain skeletons, like library.ts; SketchView converts and adds them.
import { registry } from '../blocks'
import type { Design, SavedNode } from '../design'
import { blockEntry, lightTokens } from './library'
import { H, type Skeleton, W } from './shapes'

/** Skeletons for `design`, shifted by `offset`. `tag` keeps ids unique when the diagram is copied more than once. */
export function diagramToSketch(design: Design, tag: string, offset = { x: 0, y: 0 }): Skeleton[] {
  const byId = new Map(design.nodes.map((n) => [n.id, n]))
  const abs = (n: SavedNode): { x: number; y: number } => { // React Flow positions are relative to the parent
    const p = n.parentId ? byId.get(n.parentId) : undefined
    const o = p ? abs(p) : offset
    return { x: o.x + n.position.x, y: o.y + n.position.y }
  }
  const hit = (id: string) => `${tag}-${id}` // the element arrows bind to
  const out: Skeleton[] = []
  for (const n of design.nodes) {
    const def = registry[n.type], at = abs(n), nodeTag = { nodeId: n.id }
    if (n.type === 'note') {
      if (n.label) out.push({ type: 'text', id: hit(n.id), x: at.x, y: at.y, text: n.label, strokeColor: lightTokens['--ink'], customData: { blockType: 'note', ...nodeTag } })
      continue
    }
    const entry = blockEntry(def)
    if (def.category === 'grouping') { // the library's frame, sized like the region on the canvas
      const [frame] = entry.elements
      out.push({ ...frame, id: hit(n.id), x: at.x, y: at.y, width: n.size?.w ?? frame.width, height: n.size?.h ?? frame.height,
        customData: { ...(frame.customData as object), ...nodeTag } })
      continue
    }
    const group = `${tag}-g-${n.id}`
    for (const [i, e] of entry.elements.entries()) {
      const label = e.label as { text: string; fontSize: number } | undefined
      out.push({ ...e, id: `${tag}-${n.id}-${i}`, x: at.x + e.x, y: at.y + e.y, groupIds: [group],
        customData: { ...(e.customData as object), ...nodeTag },
        ...(label && n.label && { label: { ...label, text: `${label.text}\n${n.label}`, fontSize: 13 } }) })
    }
    // Curved outlines are lines, which arrows can't bind to: an invisible box over the block takes the arrows.
    out.push({ type: 'rectangle', id: hit(n.id), x: at.x, y: at.y, width: W, height: H, strokeColor: 'transparent',
      backgroundColor: 'transparent', groupIds: [group], customData: { blockType: n.type, ...nodeTag } })
  }
  const drawn = new Set(out.map((e) => e.id))
  for (const e of design.edges) {
    const s = byId.get(e.source)!, t = byId.get(e.target)!
    if (!drawn.has(hit(s.id)) || !drawn.has(hit(t.id))) continue // an edge to an empty note
    const a = abs(s), b = abs(t)
    out.push({ type: 'arrow', id: `${tag}-e-${e.id}`, x: a.x + W, y: a.y + H / 2, points: [[0, 0], [b.x - a.x - W, b.y - a.y]],
      strokeColor: lightTokens['--ink'], strokeWidth: 1.5, roughness: 1, start: { id: hit(s.id) }, end: { id: hit(t.id) },
      ...(e.label && { label: { text: e.label, fontSize: 14 } }) })
  }
  return out
}
