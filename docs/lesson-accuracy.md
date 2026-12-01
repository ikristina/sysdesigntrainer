# Lesson accuracy

How well the lessons' real-world claims hold up against published books, checked on 2026-12-01.

## Result

| | Claims | Share |
|---|---|---|
| Checked | 330 in 42 lessons | |
| Supported by a book | 277 | 84% of all, **96.5% of the 287 the books cover** |
| Misleading (true, but missing a caveat that changes the conclusion) | 10 | 3% |
| Contradicted | 0 | 0% |
| Not covered by any book | 43 | 13% |
| ...of which looked wrong, checked on the web | 4 | |

All 10 misleading claims and all 4 suspect ones are fixed, plus 4 smaller wording fixes (see "Fixed" below).
An earlier pass the same day, against *Designing Data-Intensive Applications* only, fixed 13 passages in 9 lessons
(CHANGELOG, 2026-12-01).

## Method

- **Claim:** one statement about how a real system, product, protocol or technique behaves, or a real-world
  number (a limit, latency, default, throughput). Read from each lesson's brief, requirements, twists, hints,
  questions, scenario text and grading notes.
- **Not a claim:** anything about the simulator only, numbers labeled as estimates, the lesson's own
  requirements and traffic, prices (approximate on purpose), and lines that already cite a named paper.
- **Verdict:** each claim was searched for in the books below and marked supported, misleading or contradicted
  with a page or chapter, or not covered after at least two searches. A not-covered claim that looked wrong
  was flagged and checked against the vendor's docs.
- **Books:** *Designing Data-Intensive Applications* 2nd ed, *AI Engineering*, *Designing Distributed Systems*
  2nd ed, *Fundamentals of Software Architecture* 2nd ed, *Learning API Styles*, *Software Architecture: The
  Hard Parts*, *System Design on AWS*, Xu & Lam vol. 2 (2023), *Observability Engineering*.

## Limits

- One reader per group of lessons, and the verdicts are judgment calls. Treat the numbers as rough.
- 13% of claims have no book behind them: mostly product limits and latencies (AWS quotas, gateway capacity,
  cross-region round trips). Those depend on vendor docs, which change.
- Supported means a book says the same thing, not that the sim's numbers are right. Sim numbers are checked by
  the tests in `frontend/src/lessons/content.test.ts`.

## Fixed

| Lesson | What changed |
|---|---|
| kafka-vs-sqs | Partitions needed: 20+ to keep up with 4k/s, 30 to use all 30 workers |
| notifications | Real SNS retries and can send failures to a DLQ; drops are only silent without one |
| welcome-emails | Kafka can add partitions later, but keys remap |
| llm-cost | Serving engines already batch live requests; queue-fed batching just goes bigger |
| rag-search | The LLM is usually the biggest cost, not the only one |
| chat | A quorum read usually sees the latest write but doesn't guarantee it |
| collab-editing | OT orders edits on the server, CRDTs merge in any order; gateway capacity is a sim estimate; SSE or long polling can push too |
| bank-aggregator | "No stale reads" still means only as fresh as the last bank pull |
| edge-rate-limiter | 70 ms is one flat figure; real round trips depend on the route |
| redis-vs-memcached | ElastiCache for Redis OSS has no AOF: side A is self-managed Redis or MemoryDB |
| video-platform | 11k GET/s is the sim's blob store (S3 gives 5,500+ GET/s per prefix); adaptive bitrate is by screen and network, not "phones" |
| mcp-lambda | SSM higher throughput (10,000/s) is for GetParameter only |
| driver-locations, metrics-ingest, ledger | Smaller wording: a sim figure labeled, high-cardinality tags kept in events or traces, the debit shard checks the balance |

## Per lesson

Contradicted is 0 everywhere, so it has no column. Counts are before the fixes.

| Lesson | Claims | Supported | Misleading | Not covered | Suspect |
|---|---|---|---|---|---|
| ad-click-aggregation | 20 | 16 | 0 | 4 | 0 |
| agent-backend | 8 | 8 | 0 | 0 | 0 |
| bank-aggregator | 4 | 2 | 1 | 1 | 0 |
| chat | 3 | 2 | 1 | 0 | 0 |
| collab-editing | 6 | 3 | 3 | 0 | 0 |
| consumer-lag | 5 | 4 | 0 | 1 | 0 |
| doc-pipeline | 3 | 3 | 0 | 0 | 0 |
| driver-locations | 5 | 4 | 0 | 1 | 0 |
| edge-rate-limiter | 5 | 2 | 0 | 3 | 1 |
| file-sync | 13 | 8 | 0 | 5 | 0 |
| flash-sale | 8 | 8 | 0 | 0 | 0 |
| hot-key | 7 | 7 | 0 | 0 | 0 |
| job-scheduler | 5 | 5 | 0 | 0 | 0 |
| kafka-vs-sqs | 9 | 8 | 1 | 0 | 0 |
| kinesis-vs-kafka | 9 | 8 | 0 | 1 | 0 |
| kv-store | 25 | 22 | 0 | 3 | 0 |
| leaderboard | 6 | 6 | 0 | 0 | 0 |
| ledger | 11 | 10 | 0 | 1 | 0 |
| llm-cost | 5 | 4 | 1 | 0 | 0 |
| llm-gateway | 6 | 6 | 0 | 0 | 0 |
| mcp-lambda | 14 | 9 | 0 | 5 | 0 |
| metrics-ingest | 6 | 6 | 0 | 0 | 0 |
| news-feed | 3 | 3 | 0 | 0 | 0 |
| notifications | 8 | 6 | 1 | 1 | 0 |
| p99-fix | 5 | 4 | 0 | 1 | 0 |
| payments | 4 | 4 | 0 | 0 | 0 |
| postgres-vs-cockroachdb | 7 | 7 | 0 | 0 | 0 |
| postgres-vs-dynamodb | 11 | 10 | 0 | 1 | 0 |
| proximity-search | 8 | 7 | 0 | 1 | 0 |
| rag-search | 10 | 9 | 1 | 0 | 0 |
| rate-limiter | 4 | 4 | 0 | 0 | 0 |
| read-replicas-vs-leader | 8 | 8 | 0 | 0 | 0 |
| reddit-place | 6 | 5 | 0 | 1 | 0 |
| redis-vs-memcached | 9 | 7 | 0 | 2 | 1 |
| retry-storm | 7 | 7 | 0 | 0 | 0 |
| ticket-booking | 5 | 5 | 0 | 0 | 0 |
| typeahead | 6 | 4 | 0 | 2 | 0 |
| url-shortener | 8 | 6 | 0 | 2 | 0 |
| video-platform | 11 | 7 | 0 | 4 | 2 |
| web-crawler | 16 | 13 | 0 | 3 | 0 |
| webhooks | 7 | 7 | 0 | 0 | 0 |
| welcome-emails | 4 | 3 | 1 | 0 | 0 |

## Writing your own lessons

Check facts against sources, not memory. Put books **and articles** in `library/` with `library/add.sh`
(README, "Your library"): a vendor doc, blog post or paper saved as PDF or Markdown works the same as a book.
Then grep it before writing a claim, cite it in the lesson's `_notes`, and label anything you can't source as
an estimate.
