// Stream processor: a service that aggregates. Each window it emits one row per key, so its children get
// keys ÷ window_s writes/s (or fewer, if fewer events than that got processed).
import type { Handler } from '../types'
import { fmtRps } from '../../display'
import { asFlow, num } from './common'
import { service } from './service'

export const windowed: Handler = (input) => {
  const r = service(input)
  const p = input.node.params
  const rate = Math.min(r.metrics.served, num(p.keys, 1) / num(p.window_s, 1))
  r.out = input.children.map(() => asFlow(rate, 0))
  r.metrics.note = `→ ${fmtRps(rate)}`
  return r
}
