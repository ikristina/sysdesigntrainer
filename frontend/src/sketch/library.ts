// The Sketch library: one item per block in the registry (generic shapes and product presets with their
// logos), then the brand pack (brands.ts), drawn in the app's pastel category fills and the app's block outlines
// (shapes.ts). Built as Excalidraw element skeletons (plain data, so it tests without the editor); SketchView
// turns them into elements. Every element carries customData.blockType (and .brand for the brand pack).
import { blocks, registry, toneOf } from '../blocks'
import type { BlockDef } from '../blocks/types'
import tokensCss from '../tokens.css?raw'
import { brands } from './brands'
import { H, shapeElements, type Skeleton, W } from './shapes'

/** Light-theme token values, read from tokens.css. Excalidraw needs real colors, and it inverts the
 *  canvas itself in dark mode, so the scene always uses the light values. */
export const lightTokens: Record<string, string> = Object.fromEntries(
  [...(tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const tok = (name: string) => lightTokens[name]

export type LogoFile = { id: string; mimeType: 'image/svg+xml'; dataURL: string; created: number }
export type LibraryEntry = { id: string; name: string; elements: Skeleton[] }
type Logo = { id: string; path: string }

const LOGO = 26

/** Simple Icons logo as an SVG data URL, in ink (STYLE.md: logos are drawn in ink, not brand colors). */
function svgFile({ id, path }: Logo): LogoFile {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${tok('--ink')}" d="${path}"/></svg>`
  return { id, mimeType: 'image/svg+xml', dataURL: `data:image/svg+xml;base64,${btoa(svg)}`, created: 0 }
}
const blockLogo = (b: BlockDef): Logo | null => (b.product?.logo ? { id: `logo-${b.type}`, path: b.product.logo.path } : null)

/** A block drawn like the sim draws it: its outline in its fill, an optional logo, its name centered. */
function drawn(id: string, label: string, def: BlockDef | null, logo: Logo | null, tags: Record<string, string>): LibraryEntry {
  const common = { strokeColor: tok('--ink'), roughness: 1, strokeWidth: 1.5, groupIds: [`g-${id}`], customData: tags }
  const tone = def && toneOf(def)
  const body = { ...common, backgroundColor: tone ? tok(`--fill-${tone}`) : tok('--panel'), fillStyle: 'solid' }
  const mark = { ...common, backgroundColor: tok('--ink-faint'), fillStyle: 'solid', strokeColor: tok('--ink-faint') }
  const textX = logo ? 34 : 12 // the label goes in an invisible box beside the logo, so Excalidraw centers it
  return { id: `lib-${id}`, name: label, elements: [
    ...shapeElements(def?.shape ?? 'box', body, mark),
    ...(logo ? [{ type: 'image', x: 10, y: (H - LOGO) / 2 + 2, width: LOGO, height: LOGO, fileId: logo.id, status: 'saved', ...common }] : []),
    { type: 'rectangle', x: textX, y: 14, width: W - 8 - textX, height: H - 24, ...common, strokeColor: 'transparent',
      backgroundColor: 'transparent', label: { text: label, strokeColor: tok('--ink'), fontSize: label.length > 14 ? 13 : 16 } },
  ] }
}

export function blockEntry(b: BlockDef): LibraryEntry {
  if (b.category === 'grouping') { // region / AZ: a big dashed frame, its name at the top
    return { id: `lib-${b.type}`, name: b.label, elements: [{
      type: 'rectangle', x: 0, y: 0, width: 360, height: 220, strokeColor: tok('--ink-faint'), strokeStyle: 'dashed',
      roughness: 1, strokeWidth: 1.5, backgroundColor: 'transparent', customData: { blockType: b.type },
      label: { text: b.label, verticalAlign: 'top', strokeColor: tok('--ink-muted') },
    }] }
  }
  return drawn(b.type, b.label, b, blockLogo(b), { blockType: b.type })
}

/** Library items: blocks in palette order, then the brand pack. Free text (note) is left out: Excalidraw has text. */
export const libraryEntries = (): LibraryEntry[] => [
  ...blocks.filter((b) => b.category !== 'note').map(blockEntry),
  ...brands.map((x) => drawn(`brand-${x.id}`, x.label, x.as ? registry[x.as] : null, { id: `logo-brand-${x.id}`, path: x.path },
    x.as ? { blockType: x.as, brand: x.id } : { brand: x.id })),
]
/** Every logo a library item can drop on the canvas. */
export const logoFiles = (): LogoFile[] => [
  ...blocks.map(blockLogo).filter((l): l is Logo => l !== null),
  ...brands.map((x) => ({ id: `logo-brand-${x.id}`, path: x.path })),
].map(svgFile)
