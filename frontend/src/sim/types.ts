// Simulator types. The simulator is plain TypeScript (no React): state in, state out.
import type { ParamValue } from '../blocks/types'
import type { EdgeRoute } from '../design'

/** Requests per second, split into reads and writes. */
export type Flow = { read: number; write: number }

/** One block as the simulator sees it. */
// primaryDown: an SQL DB's primary is dead (writes fail; read replicas keep serving reads).
export type SimNode = { id: string; type: string; params: Record<string, ParamValue>; killed: boolean; primaryDown?: boolean }

/** Handler-private numbers that carry over between ticks (queue depth, lag, ...). */
export type NodeState = Record<string, number>

/** Global traffic controls. `multiplier` is >1 during a spike. The optional ones default to TRAFFIC_DEFAULTS. */
export type Traffic = {
  rps: number; readRatio: number; multiplier: number
  hotKey?: number     // share of requests (0-1) that hit the single hottest key
  payloadKb?: number  // response size per read, KB (priced by blocks with transferCost)
  followers?: number  // copies a write fans out to, on edges marked fanout 'write' (followers per poster)
  following?: number  // fetches a read fans in from, on edges marked fanout 'read' (accounts a reader follows)
}
// ponytail: payload 10 KB and 100 followers/following are round placeholder numbers for the sandbox;
// lessons set their own.
export const TRAFFIC_DEFAULTS = { hotKey: 0, payloadKb: 10, followers: 100, following: 100 }

export type NodeMetrics = {
  lambda: number     // arrival rate λ (rps)
  mu: number         // service rate μ (rps); Infinity = not a bottleneck
  rho: number        // utilization λ/μ
  queue: number      // requests (or messages) waiting
  served: number     // rps that left this node's own processing
  dropped: number    // rps failed here (overload, rate limit, killed)
  limited?: number   // part of `dropped` a rate limit rejected on purpose (the block is fine)
  stuck?: number     // part of `dropped` a retry won't fix (dead primary, no live backend); a killed block counts all of it
  baseMs: number     // base latency
  latencyMs: number  // this node's own latency right now (base + queueing)
  note?: string      // short status shown on the block, e.g. "lag 2.1 s"
  lagS?: number      // SQL replication lag
  hit?: number       // cache: effective hit ratio right now (0-1)
  stale?: number     // reads/s answered from a copy that may lag the primary (cache hits, read replicas)
  redelivered?: number // queue/stream: messages/s that consumers failed on and that went back to be read again
  disk?: number      // store with a disk check: data it would hold ÷ its disk (> 1 = doesn't fit)
}

/** What one tick of a handler gets. */
export type HandlerInput = {
  node: SimNode
  inbound: Flow
  children: SimNode[]               // downstream nodes, one per outgoing edge
  routes?: EdgeRoute[]              // each outgoing edge's carries / share (balancers split by them)
  state: NodeState
  prevPathFail: number              // this node's end-to-end failure share last tick (clients use it for retries)
  prevPathStuck: number             // the part of prevPathFail that fails every retry too (a dead target)
  childFail: number[]               // each child's end-to-end failure share last tick (queues redeliver what failed)
  offered: number                   // rps this node originates (only clients get a non-zero value)
  readRatio: number
  hotKey: number                    // share of requests (0-1) that go to the single hottest key
  dt: number                        // seconds
}

/**
 * How a node's downstream calls combine:
 * - 'one':   each request goes to one child (load balancer)
 * - 'all':   each request calls every child in turn (service calling DB and cache)
 * - 'async': the caller doesn't wait for children (queue, stream)
 */
export type Fanout = 'one' | 'all' | 'async'

export type HandlerOutput = {
  out: Flow[]                       // per child, same order as `children`
  fanout: Fanout
  state: NodeState
  metrics: NodeMetrics
  source?: { offered: number; retries: number; retryShare: number } // set by clients, used for user-facing error %
                                    // retryShare: share of wanted retries the client's retry budget allowed (1 = all)
}

export type Handler = (input: HandlerInput) => HandlerOutput
