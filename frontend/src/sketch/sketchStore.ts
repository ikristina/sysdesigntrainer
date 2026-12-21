// Sketch mode: a free-form Excalidraw drawing next to the sim graph. Each design (the sandbox, each lesson
// variant) keeps its scene side by side with its graph in localStorage: `<design key>.sketch`.
// The view toggle only swaps which one the canvas area shows. No Excalidraw import here, so link.ts can read
// the scene without loading the editor (SketchView.tsx is lazy-loaded).
import { create } from 'zustand'
import { load, save } from '../storage'
import { useDesign } from '../store'

/** An Excalidraw scene as we save it: its elements and the image files they use (logos). */
export type Scene = { elements: readonly Record<string, unknown>[]; files: Record<string, unknown> }
export type View = 'sim' | 'sketch'

export const sketchKey = (designKey: string | null) => (designKey ? `${designKey}.sketch` : null)
const loadScene = (key: string | null): Scene | null => (key ? load<Scene | null>(key, null) : null)

export const useSketch = create<{ view: View; key: string | null; scene: Scene | null }>(() => {
  const key = sketchKey(useDesign.getState().storageKey)
  return { view: 'sim', key, scene: loadScene(key) }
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

// A new design (mode, lesson variant) brings its own scene. No design to save to (explainers): back to the sim.
useDesign.subscribe((s, prev) => {
  if (s.storageKey === prev.storageKey) return
  const key = sketchKey(s.storageKey)
  useSketch.setState({ key, scene: loadScene(key), ...(!key && { view: 'sim' as const }) })
})
