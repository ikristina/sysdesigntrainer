import { describe, expect, it } from 'vitest'
import { registry } from '../blocks'
import { libraryEntries, lightTokens, logoFiles } from './library'
import { sketchForClaude } from './summary'

describe('sketch library', () => {
  it('has a shape per block, tagged with its block type, in the light category fills', () => {
    const items = libraryEntries()
    expect(items.map((i) => i.id)).toContain('lib-redis')
    expect(items.map((i) => i.id)).not.toContain('lib-note')
    for (const i of items) for (const e of i.elements) expect(e.customData).toEqual({ blockType: i.id.slice(4) })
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
  })
})
