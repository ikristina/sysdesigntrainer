// The app's block outlines (canvas/shapes.ts) as Excalidraw element skeletons, so a sketch reads like the sim:
// databases are cylinders, blob storage a bucket, queues pipes, the CDN a cloud. Same 150 × 72 geometry.
// Excalidraw has no cylinder or path element, so curved outlines are closed `line` elements through sampled
// points (Excalidraw fills a line whose ends meet), plus an ellipse for a cylinder's rim or a pipe's end.
import type { Shape } from '../blocks/types'

export type Skeleton = Record<string, unknown> & { type: string; x: number; y: number }
type Pt = [number, number]
export const W = 150, H = 72

/** Points along an ellipse arc, angles in degrees (0 = right, 90 = down). */
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 10): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })
/** Points along a cubic Bézier. */
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 6): Pt[] => Array.from({ length: n }, (_, i) => {
  const t = (i + 1) / n, u = 1 - t
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]) as Pt
})
/** The cloud from canvas/shapes.ts, segment by segment. */
function cloud(): Pt[] {
  const segs: [Pt, Pt, Pt][] = [[[6, 68], [0, 50], [14, 43]], [[4, 28], [20, 12], [38, 19]], [[44, 3], [72, -1], [84, 13]],
    [[98, 1], [126, 6], [125, 24]], [[146, 22], [152, 48], [136, 56]], [[144, 68], [126, 70], [116, 68]]]
  let at: Pt = [30, 68]
  const pts: Pt[] = [at]
  for (const [a, b, c] of segs) { pts.push(...bez(at, a, b, c)); at = c }
  return [...pts, [30, 68]]
}
const pipe = (): Pt[] => [[12, 3], [138, 3], ...arc(138, 36, 10, 33, -90, 90), [12, 69], ...arc(12, 36, 10, 33, 90, 270)]

/** A closed outline as a line element whose points are relative to its first point. */
function outline(pts: Pt[], style: Record<string, unknown>): Skeleton {
  const [x0, y0] = pts[0]
  const points = [...pts, pts[0]].map(([x, y]) => [Math.round((x - x0) * 10) / 10, Math.round((y - y0) * 10) / 10])
  return { type: 'line', x: x0, y: y0, points, roundness: null, ...style }
}

/** Body elements for a shape. `body` styles the outline (fill, stroke); `mark` the small extras. */
export function shapeElements(shape: Shape, body: Record<string, unknown>, mark: Record<string, unknown>): Skeleton[] {
  const box: Skeleton = { type: 'rectangle', x: 2, y: 2, width: 146, height: 68, roundness: { type: 3 }, ...body }
  const end = { type: 'ellipse', x: 128, y: 3, width: 20, height: 66, ...body }
  switch (shape) {
    case 'lambda': return [box, outline([[131, 46], [142, 63], [136.5, 54.5], [131, 63]], { ...mark, backgroundColor: 'transparent' })]
    case 'sparkle': return [box, outline([[137, 44], [138, 53], [145, 54], [138, 55], [137, 64], [136, 55], [129, 54], [136, 53]], mark)]
    case 'cloud': return [outline(cloud(), body)]
    case 'diamond': return [outline([[2, 36], [26, 2], [124, 2], [148, 36], [124, 70], [26, 70]], body)]
    case 'cylinder': return [outline([[2, 9], [2, 62], ...arc(75, 62, 73, 8, 180, 0), [148, 9], ...arc(75, 9, 73, 6, 0, -180)], body),
      { type: 'ellipse', x: 2, y: 3, width: 146, height: 12, ...body }]
    case 'bucket': return [outline([[2, 8], [16, 70], [134, 70], [148, 8], ...arc(75, 8, 73, 6, 0, -180)], body),
      { type: 'ellipse', x: 2, y: 2, width: 146, height: 12, ...body }]
    case 'pipe': return [outline(pipe(), body), end]
    case 'lanes': return [outline(pipe(), body), end,
      ...[25, 47].map((y) => ({ type: 'line', x: 14, y, points: [[0, 0], [112, 0]], strokeStyle: 'dashed', ...mark, strokeWidth: 1 }))]
    default: return [box]
  }
}
