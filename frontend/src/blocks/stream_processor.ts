import { type BlockDef, replicas, capacity, latency } from './types'

// Stream processor (Flink-style): reads events, keeps a running aggregate per key, and emits one
// result per key per window. So it writes keys ÷ window rows/s downstream, however many events come in.
// Behind a stream, partitions cap how many replicas work at once. ~20k events/s per replica and
// $0.10/hr (same VM size as a service): estimates.
export const stream_processor: BlockDef = {
  type: 'stream_processor', label: 'Stream processor', category: 'compute', simBehavior: 'window', cost: 0.1,
  params: [
    replicas(2), capacity(20_000), latency(5),
    { key: 'window_s', label: 'Window', default: 60, min: 1, max: 86_400, unit: 's' },
    { key: 'keys', label: 'Keys / window', default: 1000, min: 1, max: 100_000_000, int: true },
  ],
}
