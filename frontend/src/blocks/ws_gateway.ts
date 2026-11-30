import { type BlockDef, replicas, capacity, latency, timeout } from './types'

// WebSocket gateway: holds one long-lived connection per online user. The limit is usually open
// connections (memory, file descriptors), not messages/s. Connections = messages/s ÷ messages per
// connection per second. Estimates: ~50k connections per server, a user sends one message every ~10 s,
// ~10k messages/s per server.
export const ws_gateway: BlockDef = {
  type: 'ws_gateway', label: 'WebSocket gateway', category: 'traffic', simBehavior: 'connections', cost: 0.1, shape: 'diamond',
  params: [
    replicas(2),
    { key: 'connections', label: 'Connections / replica', default: 50_000, min: 1, max: 10_000_000, int: true },
    { key: 'msgs_per_conn', label: 'Messages / connection', default: 0.1, min: 0.001, max: 100, unit: '/s' },
    capacity(10_000), latency(5), timeout(1000),
  ],
}
