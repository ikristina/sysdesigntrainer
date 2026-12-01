// Which handler runs each block. Keys are the `simBehavior` strings in the block registry.
// A new block reuses one of these; a new kind of behavior adds a handler here.
import type { Handler } from '../types'
import { balancer, gateway } from './balancer'
import { cache } from './cache'
import { client } from './client'
import { fn } from './function'
import { consensus } from './consensus'
import { partitioned } from './partitioned'
import { queue } from './queue'
import { service } from './service'
import { sql } from './sql'
import { stream } from './stream'
import { pubsub } from './pubsub'
import { connections } from './connections'
import { windowed } from './window'
import { tsdb } from './tsdb'
import { store } from './store'

export const handlers: Record<string, Handler> = {
  client, balancer, gateway, cache, sql, queue, stream, service, partitioned, consensus,
  pubsub, connections, window: windowed, tsdb,
  kv: store, passthrough: service, function: fn,
}
