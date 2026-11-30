import { blob } from '../blob'
import { presetBlock } from './preset'
import { awsPrices } from './urls'
import { recordKb, retentionDays } from '../types'

const perf = 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html'

export const s3 = presetBlock({
  id: 's3', base: blob, label: 'S3', badge: 'S3',
  params: { capacity_rps: 11_000, base_latency_ms: 100 },
  addParams: [recordKb(), retentionDays()],
  cost: 0, requestCost: { read: 0.4, write: 5 }, storageCost: 0.023,
  facts: [
    'Per key prefix: at least 11,000 GET/s and 3,500 PUT/s; more prefixes scale further',
    'First byte in roughly 100-200 ms for small objects',
    'Pay per request and per GB stored: set Record size and Days on disk to see storage in the cost',
  ],
  sources: {
    capacity_rps: `${perf} ("at least 3,500 PUT/COPY/POST/DELETE or 11,000 GET/HEAD requests per second")`,
    base_latency_ms: `${perf} ("roughly 100-200 milliseconds")`,
    requestCost: `${awsPrices('AmazonS3')}: GET $0.0004 per 1,000, PUT $0.005 per 1,000`,
    storageCost: `${awsPrices('AmazonS3')} (read 2026-11-30): S3 Standard $0.023 per GB-month for the first 50 TB, $0.022 next 450 TB, $0.021 over 500 TB`,
  },
  estimates: ['record_kb'],
  notes: 'The sim has one capacity number, so the 3,500 PUT/s write limit is not enforced separately. record_kb 1 is an estimate: set your object size. Storage is priced at the first-tier $0.023/GB-month only when Days on disk is set (the cheaper tiers past 50 TB are not modeled, so big archives read a little high). Transfer is not priced.',
})
