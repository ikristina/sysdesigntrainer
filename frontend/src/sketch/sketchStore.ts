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
const loadScene = (key: string | null): Scene | null => (key ? load<Scene | null>(key, null) : null)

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
const isScene = (x: unknown): x is Scene =>
  !!x && Array.isArray((x as Scene).elements) && typeof (x as Scene).files === 'object' && (x as Scene).files !== null

export function toDesignFile(): DesignFile {
  const { nodes, edges } = useDesign.getState(), { scene } = useSketch.getState()
  return { ...toDesign(nodes, edges), ...(scene && { sketch: scene }) }
}

/** Replace the open design (and its sketch, if the file has one) with a file's. Throws on an invalid design. */
export function loadDesignFile(json: unknown) {
  useDesign.getState().loadDesign(json) // ignores the sketch field
  const sketch = (json as DesignFile).sketch
  if (!isScene(sketch)) return // a file from before Sketch mode: keep the sketch you have
  const { key, rev } = useSketch.getState()
  useSketch.setState({ scene: sketch, rev: rev + 1 })
  if (key) save(key, sketch)
}

// A new design (mode, lesson variant) brings its own scene. No design to save to (explainers): back to the sim.
useDesign.subscribe((s, prev) => {
  if (s.storageKey === prev.storageKey) return
  const key = sketchKey(s.storageKey)
  useSketch.setState({ key, scene: loadScene(key), ...(!key && { view: 'sim' as const }) })
})
