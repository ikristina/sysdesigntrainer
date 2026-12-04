import { type BlockDef, replicas, capacity, latency, timeout } from './types'

// Serverless (AWS Lambda-like): replicas = max concurrent instances. Each instance runs one request at a
// time, so capacity per instance = 1000 ÷ its run time in ms, time spent waiting on downstream calls
// included (Little's law: instances needed = rps × run time). Past the max, requests are throttled at
// once (sim/handlers/function.ts). Lambda's own default timeout is 3 s, its max 15 min. Idle costs
// nothing: you pay per request plus memory × run time. AWS Price List (us-east-1, x86, read 2026-11-30):
// $0.20 per million requests, $0.0000166667 per GB-second. At 1 GB (an estimate) and the 50 ms default
// that's 0.05 GB-s, $0.83 per million, so ~$1.03 per million requests in all.
// ponytail: the price is fixed at the 50 ms default, so changing base latency doesn't change it; cold starts aren't modeled.
export const fn: BlockDef = {
  type: 'function', label: 'Function', category: 'compute', simBehavior: 'function', shape: 'lambda',
  cost: 0, requestCost: { read: 1.03, write: 1.03 },
  params: [
    { ...replicas(100), label: 'Max instances', max: 10_000 },
    // A slow call means under 1 call/s per instance (2.5 s -> 0.4), so allow fractions.
    { ...capacity(10), label: 'Capacity / instance', min: 0.01 }, latency(50), timeout(3000),
  ],
}
