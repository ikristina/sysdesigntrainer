// Data store: a generic server (service.ts), plus a disk check on blocks that set `retention_days`
// above 0. If writes kept arriving at this rate, the data on disk would be
// writes/s × record size × days kept × copies (storedGb). Self-run stores (a `disk_gb` param,
// wide-column) keep 3 copies on their own disks: past the disk, ρ shows disk used ÷ disk and the
// block goes red, the way partitioned.ts shows a hot key. Managed stores (no `disk_gb`, DynamoDB)
// never run out; they bill per GB stored instead (BlockDef.storageCost, priced in the engine).
// Throughput doesn't change: it's a sizing check.
// ponytail: copies fixed at 3 (Cassandra's usual replication factor), fewer with fewer nodes; add an RF param if a lesson needs one.
import type { Handler } from '../types'
import { fmtGb } from '../../display'
import { num, storedGb } from './common'
import { service } from './service'

export const store: Handler = (input) => {
  const r = service(input)
  const p = input.node.params, days = num(p.retention_days, 0)
  if (days <= 0) return r
  if (p.disk_gb === undefined) {
    r.metrics.disk = 0
    r.metrics.note = `stores ${fmtGb(storedGb(p, input.inbound.write, 1))}`
    return r
  }
  const nodes = num(p.replicas, 1)
  const needGb = storedGb(p, input.inbound.write, Math.min(3, nodes))
  const haveGb = nodes * num(p.disk_gb, Infinity)
  r.metrics.disk = needGb / haveGb
  r.metrics.rho = Math.max(r.metrics.rho, r.metrics.disk)
  r.metrics.note = `disk ${fmtGb(needGb)} of ${fmtGb(haveGb)}`
  return r
}
