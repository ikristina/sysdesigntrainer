// The Sketch library: one item per block in the registry (generic shapes and product presets with their
// logos), drawn in the app's pastel category fills. Built as Excalidraw element skeletons (plain data, so it
// tests without the editor); SketchView turns them into elements. Every shape carries customData.blockType.
import { blocks, toneOf } from '../blocks'
import type { BlockDef, Shape } from '../blocks/types'
import tokensCss from '../tokens.css?raw'

/** Light-theme token values, read from tokens.css. Excalidraw needs real colors, and it inverts the
 *  canvas itself in dark mode, so the scene always uses the light values. */
export const lightTokens: Record<string, string> = Object.fromEntries(
  [...(tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const tok = (name: string) => lightTokens[name]

type Skeleton = Record<string, unknown> & { type: string; x: number; y: number }
export type LogoFile = { id: string; mimeType: 'image/svg+xml'; dataURL: string; created: number }
export type LibraryEntry = { id: string; name: string; elements: Skeleton[] }

const W = 160, H = 70, LOGO = 28
const SHAPE: Partial<Record<Shape, string>> = { diamond: 'diamond', cloud: 'ellipse', sparkle: 'ellipse' }
const logoId = (b: BlockDef) => `logo-${b.type}`

/** Simple Icons logo as an SVG data URL, in ink (STYLE.md: logos are drawn in ink, not brand colors). */
export function logoFile(b: BlockDef): LogoFile | null {
  if (!b.product?.logo) return null
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${tok('--ink')}" d="${b.product.logo.path}"/></svg>`
  return { id: logoId(b), mimeType: 'image/svg+xml', dataURL: `data:image/svg+xml;base64,${btoa(svg)}`, created: 0 }
}

function entry(b: BlockDef): LibraryEntry {
  const tone = toneOf(b), group = `g-${b.type}`, customData = { blockType: b.type }
  const common = { strokeColor: tok('--ink'), roughness: 1, strokeWidth: 1.5, groupIds: [group], customData }
  if (b.category === 'grouping') { // region / AZ: a big dashed frame, its name at the top
    return { id: `lib-${b.type}`, name: b.label, elements: [{
      type: 'rectangle', x: 0, y: 0, width: 360, height: 220, ...common, strokeStyle: 'dashed', strokeColor: tok('--ink-faint'),
      backgroundColor: 'transparent', label: { text: b.label, verticalAlign: 'top', strokeColor: tok('--ink-muted') },
    }] }
  }
  const logo = logoFile(b)
  const box: Skeleton = {
    type: SHAPE[b.shape ?? 'box'] ?? 'rectangle', x: 0, y: 0, width: W, height: H, ...common,
    backgroundColor: tone ? tok(`--fill-${tone}`) : tok('--panel'), fillStyle: 'solid',
    roundness: b.shape === 'diamond' ? null : { type: 3 },
    label: { text: b.label, strokeColor: tok('--ink'), fontSize: 18 },
  }
  return { id: `lib-${b.type}`, name: b.label, elements: logo
    ? [box, { type: 'image', x: 10, y: (H - LOGO) / 2, width: LOGO, height: LOGO, fileId: logo.id, status: 'saved', ...common }]
    : [box] }
}

/** Library items, in palette order. Free text (note) is left out: Excalidraw has its own text tool. */
export const libraryEntries = (): LibraryEntry[] => blocks.filter((b) => b.category !== 'note').map(entry)
/** Every logo a library item can drop on the canvas. */
export const logoFiles = (): LogoFile[] => blocks.map(logoFile).filter((f): f is LogoFile => f !== null)
