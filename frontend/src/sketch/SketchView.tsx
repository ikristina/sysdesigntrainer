// Sketch mode's canvas: the MIT Excalidraw editor, lazy-loaded (it's large) so the sim view doesn't pay for it.
// Remounted per design (key), so each design opens its own scene. Saves on every real change, not on pointer moves.
import { CaptureUpdateAction, convertToExcalidrawElements, Excalidraw, FONT_FAMILY, hashElementsVersion } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform'
import type { BinaryFiles, ExcalidrawImperativeAPI, ExcalidrawInitialDataState, LibraryItems } from '@excalidraw/excalidraw/types'
import { useMemo, useRef } from 'react'
import { toDesign } from '../design'
import { useDesign } from '../store'
import { diagramToSketch } from './fromDiagram'
import { load, save } from '../storage'
import { useTheme } from '../theme'
import { libraryEntries, lightTokens, logoFiles } from './library'
import { setScene, useSketch } from './sketchStore'

// Libraries you import (an .excalidrawlib file dropped on the canvas, e.g. AWS icons from libraries.excalidraw.com)
// are kept here, for every sketch. Ours are rebuilt from the registry each time (ids "lib-..."), so not saved.
const IMPORTED_KEY = 'sysdesign.sketch.library'
const ours = (id: string) => id.startsWith('lib-')

function library(): LibraryItems {
  return [...libraryEntries().map((e) => ({
    id: e.id, name: e.name, status: 'unpublished', created: 0,
    elements: convertToExcalidrawElements(e.elements as ExcalidrawElementSkeleton[], { regenerateIds: false }),
  } as const)), ...load<LibraryItems>(IMPORTED_KEY, [])]
}

/** Add the sim diagram to the scene, to the right of what's drawn, as one undoable step. */
function copyDiagram(api: ExcalidrawImperativeAPI) {
  const { nodes, edges } = useDesign.getState()
  const design = toDesign(nodes, edges), tag = `d${Date.now().toString(36)}`
  const raw = diagramToSketch(design, tag)
  if (!raw.length) return
  const existing = api.getSceneElements()
  // Bounds of what's drawn, skipping broken elements (non-finite or absurd coordinates) so they can't fling the copy away.
  const ok = existing.filter((e) => [e.x, e.y, e.width].every((v) => Number.isFinite(v) && Math.abs(v) < 1e6))
  const offset = ok.length ? {
    x: Math.max(...ok.map((e) => e.x + e.width)) + 120 - Math.min(...raw.map((e) => e.x)),
    y: Math.min(...ok.map((e) => e.y)) - Math.min(...raw.map((e) => e.y)),
  } : { x: 0, y: 0 }
  const added = convertToExcalidrawElements(diagramToSketch(design, tag, offset) as ExcalidrawElementSkeleton[], { regenerateIds: false })
  api.updateScene({ elements: [...existing, ...added], captureUpdate: CaptureUpdateAction.IMMEDIATELY })
  api.scrollToContent(added, { fitToContent: true, animate: true })
}

export default function SketchView() {
  const key = useSketch((s) => s.key), rev = useSketch((s) => s.rev)
  const theme = useTheme((s) => s.theme)
  return <div className="sketch"><Editor key={`${key}:${rev}`} theme={theme} /></div>
}

function Editor({ theme }: { theme: 'light' | 'dark' }) {
  const initialData = useMemo<ExcalidrawInitialDataState>(() => {
    const scene = useSketch.getState().scene
    const logos = Object.fromEntries(logoFiles().map((f) => [f.id, f]))
    return {
      elements: (scene?.elements ?? []) as ExcalidrawInitialDataState['elements'],
      files: { ...logos, ...scene?.files } as BinaryFiles, // every logo, so library items show theirs when dropped
      libraryItems: library(),
      appState: {
        viewBackgroundColor: lightTokens['--paper'],
        currentItemStrokeColor: lightTokens['--ink'],
        currentItemBackgroundColor: lightTokens['--fill-compute'],
        currentItemFillStyle: 'solid',
        currentItemFontFamily: FONT_FAMILY.Excalifont,
        currentItemRoughness: 1,
      },
      scrollToContent: true,
    }
  }, [])
  // The editor's first onChange is the scene it was given: start from its version so that isn't saved back as an edit.
  const version = useRef(useMemo(() => hashElementsVersion(initialData.elements ?? []), [initialData]))
  const api = useRef<ExcalidrawImperativeAPI | null>(null)
  const hasDiagram = useDesign((s) => s.nodes.length > 0)
  return (
    <Excalidraw
      excalidrawAPI={(a) => { api.current = a }}
      renderTopRightUI={() => (hasDiagram ? <button className="sketch__copy" title="Draw the Simulate diagram into this sketch"
        onClick={() => api.current && copyDiagram(api.current)}>Copy diagram</button> : null)}
      initialData={initialData}
      theme={theme}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false } }}
      onLibraryChange={(items) => save(IMPORTED_KEY, items.filter((i) => !ours(i.id)))}
      onChange={(elements, _appState, files) => {
        const v = hashElementsVersion(elements)
        if (v === version.current) return
        version.current = v
        setScene(elements as unknown as Record<string, unknown>[], files)
      }}
    />
  )
}
