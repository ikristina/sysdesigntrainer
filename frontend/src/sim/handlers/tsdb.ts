// Time-series DB: like a service, but each read costs read_cost writes' worth of capacity
// (a query scans many points, an append writes one).
import type { Handler } from '../types'
import { num, total } from './common'
import { service } from './service'

export const tsdb: Handler = (input) => {
  const { node, inbound } = input
  const work = { read: inbound.read * num(node.params.read_cost, 1), write: inbound.write }
  const r = service({ ...input, inbound: work })
  const lambda = total(inbound), scale = total(work) > 0 ? lambda / total(work) : 1
  r.metrics = { ...r.metrics, lambda, served: r.metrics.served * scale, dropped: r.metrics.dropped * scale }
  return r
}
