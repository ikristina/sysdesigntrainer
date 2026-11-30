// The registry: every block type the app knows about.
// To add a block: create a file next to this one and add it to the `blocks` list.
import type { BlockDef, Category, ParamValue } from './types'
import { client } from './client'
import { dns } from './dns'
import { cdn } from './cdn'
import { load_balancer } from './load_balancer'
import { api_gateway } from './api_gateway'
import { service } from './service'
import { worker } from './worker'
import { fn } from './function'
import { sql_db } from './sql_db'
import { kv } from './kv'
import { wide_column } from './wide_column'
import { graph_db } from './graph_db'
import { search } from './search'
import { vector_db } from './vector_db'
import { blob } from './blob'
import { cache } from './cache'
import { queue } from './queue'
import { stream } from './stream'
import { pubsub } from './pubsub'
import { ws_gateway } from './ws_gateway'
import { stream_processor } from './stream_processor'
import { tsdb } from './tsdb'
import { llm } from './llm'
import { embedding } from './embedding'
import { region } from './region'
import { az } from './az'
import { note } from './note'
import { presets } from './presets'

export const blocks: BlockDef[] = [
  client, dns, cdn, load_balancer, api_gateway, ws_gateway, service, worker, fn, stream_processor,
  sql_db, kv, wide_column, graph_db, search, vector_db, tsdb, blob,
  cache, queue, stream, pubsub, llm, embedding, region, az, note,
  ...presets,
]

export const registry: Record<string, BlockDef> = Object.fromEntries(blocks.map((b) => [b.type, b]))

// Palette order and headings.
export const categories: { id: Category; label: string }[] = [
  { id: 'edge', label: 'Edge' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'compute', label: 'Compute' },
  { id: 'data', label: 'Data' },
  { id: 'cache', label: 'Cache' },
  { id: 'async', label: 'Async' },
  { id: 'ai', label: 'AI' },
  { id: 'grouping', label: 'Groups' },
  { id: 'note', label: 'Notes' },
]

/** Generic blocks that products are presets of (cache, sql_db, queue...): these get a "generic" tag. */
export const hasPresets = (type: string) => blocks.some((b) => b.product?.base === type)

/** A block's color family (docs/STYLE.md "Category fills"): fill var(--fill-<tone>), flow dots var(--flow-<tone>).
 *  Mostly the category, but the client stands apart from DNS/CDN, and SQL from the other data stores. */
type Tone = 'client' | 'traffic' | 'compute' | 'cache' | 'async' | 'sql' | 'nosql' | 'ai'
export function toneOf(def: BlockDef): Tone | null {
  const base = def.product?.base ?? def.type
  if (base === 'client') return 'client'
  if (base === 'sql_db') return 'sql'
  const byCategory: Partial<Record<Category, Tone>> = {
    edge: 'traffic', traffic: 'traffic', compute: 'compute', cache: 'cache', async: 'async', data: 'nosql', ai: 'ai',
  }
  return byCategory[def.category] ?? null // regions, AZs and text have no fill
}

export function defaultParams(type: string): Record<string, ParamValue> {
  return Object.fromEntries(registry[type].params.map((p) => [p.key, p.default]))
}
