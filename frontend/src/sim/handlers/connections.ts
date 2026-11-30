// WebSocket gateway: online users = λ ÷ msgs_per_conn. Past replicas × connections, new users are
// refused (their messages fail); the rest go through a normal service queue for messages/s.
// ρ is the higher of the two, so the block shows whichever limit is closer.
import type { Handler } from '../types'
import { fmtCount } from '../../display'
import { num, total } from './common'
import { service } from './service'

export const connections: Handler = (input) => {
  const { node, inbound } = input
  const lambda = total(inbound)
  const perConn = num(node.params.msgs_per_conn, 1)
  const open = lambda / perConn
  const maxOpen = node.killed ? 0 : num(node.params.replicas, 1) * num(node.params.connections, Infinity)
  const keep = open > maxOpen ? maxOpen / open : 1
  const r = service({ ...input, inbound: { read: inbound.read * keep, write: inbound.write * keep } })
  r.metrics.lambda = lambda
  r.metrics.dropped += lambda * (1 - keep)
  r.metrics.rho = Math.max(r.metrics.rho, maxOpen > 0 ? open / maxOpen : 0)
  r.metrics.note = `${fmtCount(open)} conns`
  return r
}
