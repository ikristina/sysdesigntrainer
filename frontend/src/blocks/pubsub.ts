import { type BlockDef, capacity, latency } from './types'

// Pub/sub topic (SNS-style): every subscriber (each downstream block) gets its own copy of every message.
// No buffer: a subscriber that can't keep up loses what it can't take, so put a queue per subscriber.
// ~10k publishes/s and ~20 ms to deliver: estimates.
export const pubsub: BlockDef = {
  type: 'pubsub', label: 'Pub/sub topic', category: 'async', simBehavior: 'pubsub', cost: 0.05, shape: 'pipe',
  params: [capacity(10_000), latency(20)],
}
