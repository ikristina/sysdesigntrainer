// Pub/sub topic: accepts up to capacity_rps and sends a full copy to every child (fan-out).
// Unlike a queue it doesn't hold messages: a child that's down or overloaded fails its copy, and the
// publisher never knows (async). ponytail: real SNS retries HTTP subscribers for a while; not modeled.
import type { Handler } from '../types'
import { asFlow, mixOf, num, total } from './common'

export const pubsub: Handler = ({ node, inbound, children, state }) => {
  const lambda = total(inbound)
  const cap = node.killed ? 0 : num(node.params.capacity_rps, Infinity)
  const accepted = Math.min(lambda, cap)
  const mix = mixOf(inbound, state)
  const baseMs = num(node.params.base_latency_ms, 0)
  return {
    out: children.map(() => asFlow(accepted, mix)), fanout: 'async', state: { mix },
    metrics: { lambda, mu: cap, rho: cap > 0 ? lambda / cap : 0, queue: 0, served: accepted, dropped: lambda - accepted,
      baseMs, latencyMs: baseMs, note: children.length > 1 ? `×${children.length} copies` : undefined },
  }
}
