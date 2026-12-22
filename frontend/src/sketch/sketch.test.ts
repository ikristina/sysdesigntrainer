import { describe, expect, it, vi } from 'vitest'
import { registry } from '../blocks'
import { libraryEntries, lightTokens, logoFiles } from './library'
import { brands } from './brands'
import { sketchForClaude } from './summary'
import { diagramToSketch } from './fromDiagram'
import type { Design } from '../design'

describe('sketch library', () => {
  it('has a shape per block, tagged with its block type, in the light category fills', () => {
    const items = libraryEntries()
    expect(items.map((i) => i.id)).toContain('lib-redis')
    expect(items.map((i) => i.id)).not.toContain('lib-note')
    for (const i of items.filter((x) => !x.id.startsWith('lib-brand-'))) for (const e of i.elements) expect(e.customData).toEqual({ blockType: i.id.slice(4) })
    expect(items.find((i) => i.id === 'lib-cache')!.elements[0].backgroundColor).toBe(lightTokens['--fill-cache'])
    expect(lightTokens['--ink']).toMatch(/^#/)
  })

  it('product presets carry their logo as an image whose file exists', () => {
    const files = new Set(logoFiles().map((f) => f.id))
    const kafka = libraryEntries().find((i) => i.id === 'lib-kafka')!
    const img = kafka.elements.find((e) => e.type === 'image')!
    expect(files.has(img.fileId as string)).toBe(true)
    expect(registry.kafka.product?.logo).toBeDefined()
  })
})

describe('sketch shapes', () => {
  it('draws databases as a closed, filled cylinder with a rim, like the sim', () => {
    const [body, rim] = libraryEntries().find((i) => i.id === 'lib-postgres')!.elements
    expect(body.type).toBe('line')
    const pts = body.points as number[][]
    expect(pts[0]).toEqual(pts[pts.length - 1]) // closed, so Excalidraw fills it
    expect(body.backgroundColor).toBe(lightTokens['--fill-sql'])
    expect(rim.type).toBe('ellipse')
  })

  it('brand items are drawn as the block they stand for, or a plain box', () => {
    const items = libraryEntries(), files = new Set(logoFiles().map((f) => f.id))
    const ch = items.find((i) => i.id === 'lib-brand-clickhouse')!
    for (const e of ch.elements) expect(e.customData).toEqual({ blockType: 'sql_db', brand: 'clickhouse' })
    expect(ch.elements[0].type).toBe('line')
    const graf = items.find((i) => i.id === 'lib-brand-grafana')!
    expect(graf.elements[0]).toMatchObject({ type: 'rectangle', customData: { brand: 'grafana' } })
    for (const i of items) for (const e of i.elements) if (e.type === 'image') expect(files.has(e.fileId as string), i.id).toBe(true)
    for (const i of items) for (const e of i.elements) if (e.customData && 'blockType' in (e.customData as object))
      expect(registry[(e.customData as { blockType: string }).blockType], i.id).toBeDefined()
  })
})

describe('sketch for Claude', () => {
  it('folds bound text into its shape, names arrow ends and drops bookkeeping', () => {
    const scene = { files: {}, elements: [
      { id: 'r', type: 'rectangle', x: 10.4, y: 0, width: 100, height: 50, seed: 1, version: 3, groupIds: [], customData: { blockType: 'service' } },
      { id: 't', type: 'text', containerId: 'r', text: 'API', x: 0, y: 0 },
      { id: 'a', type: 'arrow', x: 0, y: 0, points: [[0, 0], [50.6, 0]], startBinding: { elementId: 'r' }, endBinding: null },
    ] }
    expect(sketchForClaude(scene).elements).toEqual([
      { id: 'r', type: 'rectangle', x: 10, y: 0, width: 100, height: 50, customData: { blockType: 'service' }, label: 'API' },
      { id: 'a', type: 'arrow', x: 0, y: 0, points: [[0, 0], [51, 0]], from: 'r' },
    ])
    expect(sketchForClaude(null)).toEqual({ elements: [] })
    expect(sketchForClaude({ elements: [null as unknown as Record<string, unknown>], files: {} })).toEqual({ elements: [] })
  })
})

describe('brand pack', () => {
  it('every brand found its Simple Icons file', () => {
    for (const x of brands) expect(x.path, x.slug).toMatch(/^[Mm]/)
  })
})

describe('design files', () => {
  it('export carries the sketch; importing an old file keeps the current sketch', async () => {
    const mem = new Map<string, string>() // tests run in Node: no localStorage
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) })
    const { loadDesignFile, toDesignFile, useSketch } = await import('./sketchStore')
    const scene = { elements: [{ id: 'r', type: 'rectangle' }], files: {} }
    loadDesignFile({ version: 1, nodes: [{ id: 's', type: 'service', position: { x: 0, y: 0 }, params: {} }], edges: [], sketch: scene })
    expect(toDesignFile()).toMatchObject({ version: 1, nodes: [{ id: 's' }], sketch: scene })
    const rev = useSketch.getState().rev
    loadDesignFile({ version: 1, nodes: [], edges: [] })
    expect(toDesignFile().sketch).toEqual(scene)
    expect(useSketch.getState().rev).toBe(rev)
    expect(() => loadDesignFile({ nodes: [] })).toThrow()
  })

  it('drops malformed elements and keeps local images a file was saved without', async () => {
    const { cleanScene, loadDesignFile, useSketch } = await import('./sketchStore')
    expect(cleanScene({ elements: [null, 3, { id: 'x' }, { id: 'r', type: 'rectangle' }], files: {} })!.elements).toEqual([{ id: 'r', type: 'rectangle' }])
    expect(cleanScene({ elements: 'no' })).toBeNull()
    const img = { id: 'i', type: 'image', fileId: 'f1' }, file = { id: 'f1', dataURL: 'data:' }
    const empty = { version: 1, nodes: [], edges: [] }
    loadDesignFile({ ...empty, sketch: { elements: [img], files: { f1: file } } })
    loadDesignFile({ ...empty, sketch: { elements: [img, null], files: {} } }) // saved over the size cap: no images
    expect(useSketch.getState().scene).toEqual({ elements: [img], files: { f1: file } })
  })
})

describe('copy diagram to sketch', () => {
  const design: Design = { version: 1, nodes: [
    { id: 'r', type: 'region', position: { x: 100, y: 50 }, size: { w: 500, h: 300 }, params: { name: 'us' } },
    { id: 'api', type: 'service', position: { x: 20, y: 40 }, parentId: 'r', params: {}, label: 'checkout' },
    { id: 'db', type: 'postgres', position: { x: 300, y: 200 }, params: {} },
    { id: 'n', type: 'note', position: { x: 0, y: 0 }, params: {}, label: 'hot path' },
  ], edges: [{ id: 'api-db', source: 'api', target: 'db', label: 'writes' },
    { id: 'db-api', source: 'db', target: 'api', sourceHandle: 't', targetHandle: 'b' }] }

  it('draws each block with its library shape at its absolute position, and edges as bound arrows', () => {
    const els = diagramToSketch(design, 't', { x: 10, y: 0 })
    const ids = els.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(els.find((e) => e.id === 't-r')).toMatchObject({ x: 110, y: 50, width: 500, height: 300, strokeStyle: 'dashed', label: { text: 'region · us' } })
    // The service sits inside the region: 10 + 100 + 20, 0 + 50 + 40. Its name keeps the user's tag under it.
    expect(els.find((e) => e.id === 't-api')).toMatchObject({ type: 'rectangle', x: 130, y: 90 })
    expect(els.find((e) => (e.label as { text?: string })?.text === `${registry.service.label}\ncheckout`)).toBeDefined()
    const db = els.filter((e) => (e.customData as { nodeId?: string })?.nodeId === 'db')
    expect(db[0]).toMatchObject({ type: 'line', backgroundColor: lightTokens['--fill-sql'] })
    expect(new Set(db.map((e) => (e.groupIds as string[])[0])).size).toBe(1)
    // Default sides: out of the service's right edge (130 + 150, 90 + 36), into the db's left edge (310, 200 + 36).
    expect(els.find((e) => e.id === 't-e-api-db')).toMatchObject({ x: 280, y: 126, points: [[0, 0], [30, 110]],
      start: { id: 't-api' }, end: { id: 't-db' }, label: { text: 'writes' } })
    // Set sides: db top (310 + 75, 200) to the service's bottom (130 + 75, 90 + 72).
    expect(els.find((e) => e.id === 't-e-db-api')).toMatchObject({ x: 385, y: 200, points: [[0, 0], [-180, -38]] })
    expect(els.find((e) => e.type === 'text')).toMatchObject({ text: 'hot path' })
  })
})
