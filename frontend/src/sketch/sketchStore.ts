// Sketch mode: a free-form Excalidraw drawing next to the sim graph. Each design (the sandbox, each lesson
// variant) keeps its scene side by side with its graph in localStorage: `<design key>.sketch`.
// The view toggle only swaps which one the canvas area shows. No Excalidraw import here, so link.ts can read
// the scene without loading the editor (SketchView.tsx is lazy-loaded).
import { create } from 'zustand'
import { type Design, toDesign } from '../design'
import { load, save } from '../storage'
import { useDesign } from '../store'

/** An Excalidraw scene as we save it: its elements and the image files they use (logos). */
export type Scene = { elements: readonly Record<string, unknown>[]; files: Record<string, unknown> }
export type View = 'sim' | 'sketch'

export const sketchKey = (designKey: string | null) => (designKey ? `${designKey}.sketch` : null)
/** A scene with only well-formed elements (objects with a type), or null if it isn't a scene at all.
 *  A hand-edited or imported file with junk in it must not break the editor or Claude's snapshot. */
export function cleanScene(x: unknown): Scene | null {
  const s = x as Scene
  if (!s || !Array.isArray(s.elements) || typeof s.files !== 'object' || s.files === null) return null
  return { elements: s.elements.filter((e) => !!e && typeof e === 'object' && typeof e.type === 'string'), files: s.files }
}
const loadScene = (key: string | null): Scene | null => (key ? cleanScene(load<unknown>(key, null)) : null)

// rev: bumped when the scene is replaced from outside the editor (import, a file from disk), so SketchView remounts.
export const useSketch = create<{ view: View; key: string | null; scene: Scene | null; rev: number }>(() => {
  const key = sketchKey(useDesign.getState().storageKey)
  return { view: 'sim', key, scene: loadScene(key), rev: 0 }
})

export const setView = (view: View) => useSketch.setState({ view })

/** Keep what the editor shows (non-deleted elements, and only the files they use) and save it. */
export function setScene(elements: readonly Record<string, unknown>[], files: Record<string, unknown>) {
  const { key } = useSketch.getState()
  const live = elements.filter((e) => !e.isDeleted)
  const used = new Set(live.map((e) => e.fileId).filter(Boolean))
  const scene: Scene = { elements: live, files: Object.fromEntries(Object.entries(files).filter(([id]) => used.has(id))) }
  useSketch.setState({ scene })
  if (key) save(key, scene)
}

/** A design with its sketch: what Export JSON downloads and the backend keeps in solutions/designs/. */
export type DesignFile = Design & { sketch?: Scene }

export function toDesignFile(): DesignFile {
  const { nodes, edges } = useDesign.getState(), { scene } = useSketch.getState()
  return { ...toDesign(nodes, edges), ...(scene && { sketch: scene }) }
}

/** Replace the open design (and its sketch, if the file has one) with a file's. Throws on an invalid design. */
export function loadDesignFile(json: unknown) {
  useDesign.getState().loadDesign(json) // ignores the sketch field
  const sketch = cleanScene((json as DesignFile).sketch)
  if (!sketch) return // a file from before Sketch mode: keep the sketch you have
  const { key, rev, scene: old } = useSketch.getState()
  // Images this browser has that the file lacks (a save over the size cap drops them) stay.
  const used = new Set(sketch.elements.map((e) => e.fileId).filter(Boolean))
  const files = Object.fromEntries(Object.entries({ ...old?.files, ...sketch.files }).filter(([id]) => used.has(id)))
  const scene = { elements: sketch.elements, files }
  useSketch.setState({ scene, rev: rev + 1 })
  if (key) save(key, scene)
}

/** The copy in localStorage (graph + sketch), which every tab writes: newer than this tab's if another tab edited. */
export function localDesignFile(designKey: string): DesignFile | null {
  const design = load<Design | null>(designKey, null)
  if (!design) return null
  const sketch = loadScene(sketchKey(designKey))
  return { ...design, ...(sketch && { sketch }) }
}

// A new design (mode, lesson variant) brings its own scene. No design to save to (explainers): back to the sim.
useDesign.subscribe((s, prev) => {
  if (s.storageKey === prev.storageKey) return
  const key = sketchKey(s.storageKey)
  useSketch.setState({ key, scene: loadScene(key), ...(!key && { view: 'sim' as const }) })
})
