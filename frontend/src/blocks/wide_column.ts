import { type BlockDef, replicas, capacity, latency, timeout } from './types'

// Cassandra-style wide-column store: write-optimized. ~10k ops/s per node: estimate.
// Disk check (sim/handlers/store.ts), off while Days on disk is 0. ~1 KB records and ~1 TB of disk per node: estimates.
export const wide_column: BlockDef = {
  type: 'wide_column', label: 'Wide-column', category: 'data', simBehavior: 'kv', cost: 0.4, shape: 'cylinder',
  params: [
    replicas(3), capacity(10_000), latency(8), timeout(1000),
    { key: 'record_kb', label: 'Record size', default: 1, min: 0.01, max: 10_000, unit: 'KB' },
    { key: 'retention_days', label: 'Days on disk (0 = off)', default: 0, min: 0, max: 36_500, unit: 'days' },
    { key: 'disk_gb', label: 'Disk / node', default: 1000, min: 1, max: 1_000_000, unit: 'GB' },
  ],
}
