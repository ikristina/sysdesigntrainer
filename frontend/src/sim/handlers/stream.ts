// Stream (log): every child is a separate consumer group and reads every message.
// Within a group, each partition has one owner, so partitions cap parallelism. Spread over fewer
// consumers, some own one partition more than the rest (`hot`) and fall behind first, even when
// the group's total capacity is enough. Each group has its own lag; `hot:` holds those owners' part.
// A hot key (traffic hotKey: one key's share, e.g. a big merchant) lands on one partition, so one
// owner gets that share on top of its partitions' part; `key:` holds its lag.
// At-least-once: what a group fails on isn't committed, so it's read again (adds to that group's lag).
import type { Handler } from '../types'
import { asFlow, backlogNote, mixOf, num, total } from './common'
import { fmtCount } from '../../display'

export const stream: Handler = ({ node, inbound, children, childFail, state, hotKey, dt }) => {
  const p = node.params
  const partitions = num(p.partitions, 1)
  const lambda = total(inbound)
  const cap = node.killed ? 0 : partitions * num(p.capacity_rps, Infinity)
  const accepted = Math.min(lambda, cap)
  const mix = mixOf(inbound, state)
  const next: Record<string, number> = { mix }
  let maxLag = 0, redelivered = 0
  const out = children.map((c, i) => {
    const owners = Math.min(num(c.params.replicas, 1), partitions)
    const hot = partitions % owners, each = Math.floor(partitions / owners) // `hot` owners hold each + 1
    const perOwner = node.killed || c.killed ? 0 : num(c.params.capacity_rps, Infinity)
    const redeliver = (state[`sent:${c.id}`] ?? 0) * (childFail[i] ?? 0)
    redelivered += redeliver
    const inflow = (accepted + redeliver) * dt
    const available = (state[`lag:${c.id}`] ?? 0) + inflow
    // ponytail: the key's partition can take more than capacity_rps here; Kafka would cap it per partition.
    const h = owners > 1 ? hotKey : 0 // with one owner, the hot key changes nothing
    const keyN = h ? 1 : 0, hotN = h && hot ? hot - 1 : hot // the key sits on a busiest owner
    const bucket = (k: string, share: number, n: number) => {
      const avail = n ? (state[`${k}:${c.id}`] ?? 0) + inflow * share : 0
      const r = Math.min(avail / dt, n * perOwner)
      next[`${k}:${c.id}`] = avail - r * dt
      return [avail, r]
    }
    const [keyAvail, keyRate] = bucket('key', h + (1 - h) * (hot ? each + 1 : each) / partitions, keyN)
    const [hotAvail, hotRate] = bucket('hot', (1 - h) * hotN * (each + 1) / partitions, hotN)
    const rate = keyRate + hotRate + Math.min((available - keyAvail - hotAvail) / dt, (owners - keyN - hotN) * perOwner)
    next[`lag:${c.id}`] = available - rate * dt
    next[`sent:${c.id}`] = rate
    maxLag = Math.max(maxLag, next[`lag:${c.id}`])
    return asFlow(rate, mix)
  })
  const baseMs = num(p.base_latency_ms, 0)
  return {
    out, fanout: 'async', state: next,
    metrics: { lambda, mu: cap, rho: cap > 0 ? lambda / cap : 0, queue: maxLag, served: accepted,
      dropped: lambda - accepted, baseMs, latencyMs: baseMs, redelivered,
      note: backlogNote(maxLag >= 1 && `lag ${fmtCount(maxLag)} msgs`, redelivered) },
  }
}
