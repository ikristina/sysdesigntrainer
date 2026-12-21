// The sketch as get_sketch returns it to Claude: Excalidraw's scene JSON without the editor's bookkeeping
// (seeds, versions, image bytes). Bound text is folded into its shape as `label`; arrows say `from` / `to`.
import type { Scene } from './sketchStore'

type El = Record<string, unknown>
const KEEP = ['id', 'type', 'x', 'y', 'width', 'height', 'angle', 'strokeColor', 'backgroundColor', 'strokeStyle',
  'groupIds', 'frameId', 'customData', 'text', 'link', 'points', 'name']
const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v) : Array.isArray(v) ? v.map(round) : v)

export function sketchForClaude(scene: Scene | null) {
  if (!scene) return { elements: [] }
  const all = (scene.elements as El[]).filter((e) => !!e && typeof e === 'object')
  const bound = new Map(all.filter((e) => e.type === 'text' && e.containerId).map((e) => [e.containerId as string, e.text]))
  const elements = all.filter((e) => !(e.type === 'text' && e.containerId)).map((e) => {
    const out: El = {}
    for (const k of KEEP) {
      const v = e[k]
      if (v == null || (Array.isArray(v) && !v.length) || (k === 'angle' && !v)) continue
      out[k] = round(v)
    }
    if (bound.has(e.id as string)) out.label = bound.get(e.id as string)
    const from = (e.startBinding as El | null)?.elementId, to = (e.endBinding as El | null)?.elementId
    if (from) out.from = from
    if (to) out.to = to
    return out
  })
  return { elements }
}
