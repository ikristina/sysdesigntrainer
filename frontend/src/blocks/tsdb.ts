import { type BlockDef, replicas, capacity, latency, timeout } from './types'

// Time-series DB: appends are cheap, queries scan many points. capacity_rps counts appends; a query
// costs read_cost appends' worth of work. Rollups (pre-aggregated series) make reads cheap again.
// Estimates: ~100k points/s per node, a dashboard query over raw points ≈ 100 appends of work.
export const tsdb: BlockDef = {
  type: 'tsdb', label: 'Time-series DB', category: 'data', simBehavior: 'tsdb', cost: 0.3, shape: 'cylinder',
  params: [
    replicas(3), capacity(100_000), latency(5), timeout(1000),
    { key: 'read_cost', label: 'Read cost', default: 100, min: 1, max: 100_000, unit: '× write' },
  ],
}
