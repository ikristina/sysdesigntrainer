import { type BlockDef, replicas, capacity, latency, timeout, recordKb, retentionDays } from './types'

// Cassandra-style wide-column store: write-optimized. ~10k ops/s per node: estimate.
// Disk check (sim/handlers/store.ts), off while Days on disk is 0. ~1 KB records and ~1 TB of disk per node: estimates.
export const wide_column: BlockDef = {
  type: 'wide_column', label: 'Wide-column', category: 'data', simBehavior: 'kv', cost: 0.4, shape: 'cylinder',
  params: [
    replicas(3), capacity(10_000), latency(8), timeout(1000),
    recordKb(), retentionDays(),
    { key: 'disk_gb', label: 'Disk / node', default: 1000, min: 1, max: 1_000_000, unit: 'GB' },
  ],
}
