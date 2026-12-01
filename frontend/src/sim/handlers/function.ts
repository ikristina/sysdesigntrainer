// Serverless function (Lambda-like): one pool of instances, not a queue per replica. A request goes to any
// free instance, and past max instances × capacity it's throttled at once (Lambda's 429 on a sync invoke),
// so nothing queues. timeout_ms still caps how long it waits on downstream calls (the engine reads it).
import type { Handler } from '../types'
import { latencyOf } from './common'
import { service } from './service'

export const fn: Handler = (input) => {
  const r = service({ ...input, node: { ...input.node, params: { ...input.node.params, timeout_ms: 0 } } })
  const m = r.metrics
  m.latencyMs = latencyOf(m.baseMs, m.rho, 0, m.mu)
  if (m.dropped > 0 && !input.node.killed) m.note = 'throttled'
  return r
}
