// Shapes of the block registry. A block type is plain data: the canvas,
// the param panel and (Phase 2) the simulator all read these definitions.

export type Category =
  | 'edge' | 'traffic' | 'compute' | 'data' | 'cache' | 'async' | 'ai' | 'grouping' | 'note'

export type ParamValue = number | string

/** Outline drawn on the canvas (canvas/shapes.ts, docs/STYLE.md "Shapes"). */
export type Shape = 'box' | 'lambda' | 'sparkle' | 'cloud' | 'diamond' | 'cylinder' | 'bucket' | 'pipe' | 'lanes'

export type ParamDef = {
  key: string
  label: string
  default: ParamValue
  min?: number
  max?: number
  int?: boolean        // whole numbers only (replicas, partitions, ...)
  unit?: string
  options?: string[]   // string param with a fixed set of choices -> dropdown
}

export type BlockDef = {
  type: string
  label: string
  category: Category
  params: ParamDef[]
  simBehavior: string  // which simulator handler runs this block (stub until Phase 2)
  cost: number         // USD per replica-hour, order-of-magnitude estimate
  shape?: Shape        // default 'box'
  costPer?: 'partition' // cost is per partition/shard (Kinesis) instead of per replica
  requestCost?: { read: number; write: number } // USD per million requests arriving at the block (SQS, DynamoDB, S3)
  transferCost?: number // USD per GB of read responses it sends out (CDN egress), at the traffic's payload size
  storageCost?: number  // USD per GB-month stored (managed stores), from record_kb × retention_days at the current write rate
  product?: Product    // set on product presets (blocks/presets/)
}

/** What a product preset adds on top of its generic block (shown in the param panel). */
export type Product = {
  base: string                         // the generic block type it's built on
  logo?: { path: string; hex: string } // Simple Icons SVG path (24 × 24) and brand color
  badge?: string                       // initials (Mc, DDB, S3) when Simple Icons has no logo
  facts: string[]                      // what makes this product different, one line each
  sources: Record<string, string>      // param key (or 'cost' / 'requestCost') -> where the number comes from
  estimates: string[]                  // param keys whose value is an estimate (no source found)
  memoryGb?: number                    // in-memory stores: usable memory per node, GiB (compare "memory cost per GB")
  notes: string
}


// Returns an error message, or null if the value is OK for this param.
export function validateParam(def: ParamDef, value: ParamValue): string | null {
  if (typeof def.default === 'string') {
    if (typeof value !== 'string') return 'must be text'
    if (def.options && !def.options.includes(value)) return `must be one of ${def.options.join(', ')}`
    return null
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'must be a number'
  if (def.int && !Number.isInteger(value)) return 'must be a whole number'
  if (def.min !== undefined && value < def.min) return `must be at least ${def.min}`
  if (def.max !== undefined && value > def.max) return `must be at most ${def.max}`
  return null
}

// Common params from the spec, shared by most blocks.
export const replicas = (d = 1): ParamDef =>
  ({ key: 'replicas', label: 'Replicas', default: d, min: 1, max: 100, int: true })
export const capacity = (d: number): ParamDef =>
  ({ key: 'capacity_rps', label: 'Capacity / replica', default: d, min: 1, max: 10_000_000, unit: 'rps' })
export const latency = (d: number): ParamDef =>
  ({ key: 'base_latency_ms', label: 'Base latency', default: d, min: 0, max: 60_000, unit: 'ms' })
// Storage estimate params (sim/handlers/store.ts). Days on disk 0 = no storage check.
export const recordKb = (d = 1): ParamDef =>
  ({ key: 'record_kb', label: 'Record size', default: d, min: 0.01, max: 10_000, unit: 'KB' })
export const retentionDays = (): ParamDef =>
  ({ key: 'retention_days', label: 'Days on disk (0 = off)', default: 0, min: 0, max: 36_500, unit: 'days' })
export const timeout = (d = 1000): ParamDef =>
  ({ key: 'timeout_ms', label: 'Timeout', default: d, min: 1, max: 120_000, unit: 'ms' })
