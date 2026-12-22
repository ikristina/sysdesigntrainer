# Changelog

What's new in System Design Trainer, newest first. Full detail: `git log`.

## 2026-12-22

- **Moving or resizing a region picks up the blocks under it.** Before, a block only joined a region or AZ when you dragged the block itself in, so a region dragged or stretched over it left it outside as far as the sim knew (no cross-region latency, not cut by a partition). Now any block whose center ends up inside the box joins it, and shrinking a box off a block lets it go.
- **Copy diagram to sketch.** In Sketch mode, the **Copy diagram** button (top right) draws your Simulate diagram into the sketch: each block in its library shape at the same spot, regions as dashed frames, text notes as text, and every edge as an arrow attached to both blocks, so it follows when you move them. It adds to what you've drawn (placed to the right of it) and Ctrl/Cmd+Z undoes it.

## 2026-12-21

- **Designs are saved to disk, not just the browser.** With the backend running, the sandbox and every lesson variant are kept in `solutions/designs/<name>.json` (diagram and sketch together), so any browser on your machine opens the same designs and clearing site data loses nothing. Without the backend it works as before, from the browser's storage. To use them on another machine, sync the `solutions/` folder (a private git repo, Dropbox, iCloud).
- **Lesson notes written while the backend is off are kept.** Before, starting the backend replaced them with the older notes file. A tab left open with old notes also no longer overwrites newer ones when the backend restarts.
- **Export / Import JSON include the sketch.** Older files without one still import, and keep the sketch you have.
- **Sketch mode.** A **Simulate | Sketch** toggle over the canvas swaps the simulator for a free-form Excalidraw whiteboard. Its library has every block, in the same pastel colors, and the products (Redis, Kafka, Postgres...) with their logos. Blocks keep their sim shapes: databases are cylinders, blob storage a bucket, queues and streams pipes, the CDN a cloud. A brand pack adds ~60 more tools (NGINX, Kubernetes, ClickHouse, Grafana, Google Cloud...). Libraries you import, such as a community AWS icon set from libraries.excalidraw.com dropped onto the canvas, stay for every sketch. The sandbox and each lesson variant keep their own sketch next to their diagram. Ask Claude to critique your sketch: it can read it the same way it reads the diagram.

## 2026-12-06

- **Dark theme.** A 🌙/☀️ button in the header switches between light and dark. It remembers your choice and, the first time, follows your system setting.

## 2026-12-04

- **Spike button:** in a lesson it fires that lesson's own spike (for example ×2 for 20 s), so you can replay the twist yourself. Outside lessons it's still ×3 for 10 s.
- **Traffic:** type an exact rps in the box next to the slider (Enter to apply). The slider still works for rough changes.

## 2026-12-03

- **Function (Lambda) block:** Capacity / instance now takes fractions like 0.4, for calls slower than 1 s (it stopped at 1 before). The field is labelled per instance, as the lessons call it.
- **AI agent backend lesson:** the twists now also ask what happens to a task that hits its step cap, and what stops a replayed step from issuing a refund twice. Claude's notes for the agent, RAG, LLM cost and document pipeline lessons cover more to discuss: loop budgets, idempotent tool calls, reranking and hybrid search, routing by model size, and re-embedding.
- **Each lesson variant has its own notes, step and diagram.** Switching variants no longer carries the other variant's postmortem or design across; switching back brings yours back. Switching also stops the simulator and clears the last run, so its numbers aren't shown on the new diagram. Notes files are now `solutions/<lesson>.<variant>.md`; an old `solutions/<lesson>.md` moves to the first variant you open.
- **Rate limits no longer look like overload:** an API gateway rejecting calls above its rate limit stays green and shows "N% limited" instead of turning red with "N% err". It still turns red if it is saturated or failing for other reasons.
- **MCP tools on Lambda lesson:** the starting diagram now names each box (partner agent, MCP gateway, interceptor, config cache, SSM Parameter Store, tools Lambda, backend API).
- **Weak spots in Anki (optional):** put `{ "deck": "<deck name>" }` in `solutions/anki.json` and, with an Anki MCP server connected, Claude also sends each weak-spot question it writes, and each quiz question you miss, to that deck as a card: the question on the front, the answer and why on the back. The in-app quiz stays as it is.

## 2026-12-01

- **Hot keys hit streams too:** with a hot-key share set, a stream (Kafka, Kinesis) puts that key's messages on one partition, so the one consumer that owns it falls behind however many you add. Kafka vs SQS has a new scenario: one big merchant sends 30% of the events (Kafka's lag grows to ~21k, SQS stays flat but loses per-merchant order).
- **New compare lesson, exact or fast across regions:** a balance service in 3 regions on CockroachDB (every write waits for a quorum in other regions) against a DynamoDB global table (a local copy per region, last writer wins). Cut one region off for 20 s: CockroachDB refuses there, the global table keeps answering, and you decide what that costs a balance. Compare scenarios can now partition and heal a region.
- **Lesson accuracy check:** 330 real-world claims in 42 lessons checked against nine books. 96.5% of the ones the books cover hold up, none is contradicted. 18 passages fixed, among them: ElastiCache for Redis OSS has no AOF, a quorum read isn't a full guarantee, OT vs CRDT, SNS retries and DLQs, S3's per-prefix GET rate. Numbers and method: `docs/lesson-accuracy.md`.

- **Next up:** when you pass a lesson, or finish a compare run, the panel suggests up to 3 lessons you haven't done yet that share its topics (most shared first, then the earlier study tier). Click one to open it.
- **New compare lesson, read replicas or leader reads:** a profile service on Postgres with 3 async read replicas (cheap, 75% of reads may be stale, reads stay up when the primary dies) against a bigger Postgres with a synchronous standby that takes no reads (never stale, about $0.90/hr more, fully down until failover). Three scenarios: steady, a ×1.5 spike that grows replication lag, and the primary dying.
- **Compare table shows stale reads** when either side serves reads from a copy that may lag, and compare scenarios can kill and restore an SQL primary.
- **Postgres Multi-AZ block:** a bigger primary with a synchronous standby in another AZ that serves no reads (failover typically 60-120 s). Price and capacity are estimates.
- **Lesson fixes, checked against *Designing Data-Intensive Applications*:** ledger no longer suggests a multi-writer database for exact balances, and its cross-shard twist says distributed SQL runs two-phase commit inside itself. A ticket hold in Redis can't stop a double sale (the seat needs a DB constraint). Flash-sale buys take stock in one atomic update. Hot-key write sharding helps writes only. Smaller wording fixes in chat, postgres-vs-cockroachdb, kv-store, job-scheduler and kafka-vs-sqs.
- **Claude brings in your books while tutoring:** at the design, twist and postmortem steps, when you choose between strategies (leader style, quorum size, isolation level, delivery guarantee), Claude names the trade-off your library's books describe and cites the page or chapter. Needs books in `library/`.
- **Your own library:** put your system design books and articles in `library/` with `library/add.sh <file>` (PDF, EPUB, text or Markdown), and Claude checks facts against them and cites the page or chapter. They stay on your machine: the folder is gitignored. See README, "Your library".
- **Study notes are yours now:** `docs/study-notes.md` is no longer committed. Copy `docs/study-notes_example.md` to start it (README, Setup). Until you do, 📓 Notes shows the example.

## 2026-11-30

- **New lesson, MCP tools on Lambda:** partner agents call an MCP gateway that runs an interceptor Lambda and a tools Lambda. Two variants: a partner's agent stuck in a loop (rate limit before you pay for every call) and a 2.5 s backend endpoint (size Lambda concurrency with Little's law, raise every timeout). Twists: SSM throttling the config refresh, and the account's 1,000-concurrency pool.
- **Function block acts like Lambda:** its instances share one pool and requests over Max instances are throttled at once, instead of each instance keeping its own queue. Set Capacity / instance to 1000 ÷ run time in ms, backend waits included.
- **Function block is priced like Lambda:** no idle cost, ~$1.03 per million requests (requests plus 1 GB × 50 ms of run time). The Cold start field is gone: the sim never used it.
- **S3 prices storage:** set **Record size** and **Days on disk** and cost/hr adds $0.023 per GB-month. The file sync twist now has you set 4 MB chunks kept 30 days: storing them costs ~$1,000/hr, far more than the PUTs.
- **Fewer dead fields:** cache TTL and Eviction and LLM Tokens/s are gone. The sim never read them; the cache's hit ratio stands in for TTL and eviction.
- **Disk check on wide-column stores:** set **Record size** and **Days on disk** on a wide-column or Cassandra block and it shows how much data it would hold at the current write rate (3 copies) against its disk, and goes red when the data doesn't fit. Cassandra nodes come with 468 GB (an i4i.large). **DynamoDB** gets the same two fields: it never runs out of disk, but its storage is now priced ($0.25 per GB-month) in cost/hr.
- **URL shortener, write-heavy:** two new checks. Batch backlog under 10k messages, so the 20k twist goes red when the batch workers fall behind instead of staying all green. And the data must fit on disk, with the budget raised from $3.50 to $16/hr to pay for the nodes: disk, not writes/s, now decides how many Cassandra nodes you need.
- **Lessons by study order:** the lesson menu is grouped into 1 · Start here, 2 · Core and 3 · Deep cuts, with ✓ next to the ones you've passed. Each lesson shows its topics (caching, queues, consistency...). Put your own order in `solutions/my-order.json` (not committed).
- **Solution notes:** a new box in every lesson for your final answer.
- **Notes survive any browser:** with the backend running, a lesson's step notes and solution notes are saved to `solutions/<lesson>.md` on your machine (not committed). Opening the lesson in another browser loads them from there.
- **Ad click aggregation** now uses the stream processor, so you can draw the per-minute flush to the database. **Metrics ingestion** stores points in a time-series DB, and the incident variant needs real rollups: a stream processor writing 1-minute rows to a second, cheap-to-read store.
- **Four new lessons:** ticket booking (holds in memory, bookings in SQL), notifications (a queue per channel, then a log for a campaign blast), nearby search (cache by map cell, or scale the index when results must be current) and collaborative docs (size WebSocket gateways by connections or by messages, whichever runs out first).
- **Four new blocks:** pub/sub topic (every subscriber gets a copy), WebSocket gateway (runs out of connections before messages/s), stream processor (counts per window, writes one row per key) and time-series DB (queries cost far more than appends).
- **Resize the side panels:** drag the border between a side panel and the canvas. The width is remembered.
- **Big editor for notes:** ⤢ on a lesson step's notes or the compare verdict opens a large editor with a markdown preview.

## 2026-11-27

- **Split traffic at a gateway or load balancer.** Click a connection out of one and set **Share %**: e.g. API 10, Kafka (writes only) 90 sends every read and 10% of writes to the API, 90% of writes to Kafka. Connections without a share split what's left evenly.
- **Fix:** a gateway or load balancer with *reads only* / *writes only* connections used to drop half the traffic without counting it as errors. Requests no connection carries now show up as errors.
- **One command to start everything:** `./start.sh` runs the backend, frontend and Claude terminal and opens the app. Ctrl+C stops all three.
- A selected text note now gets the same lilac ring as a selected block.
- **Hide hints:** click **Hints (n)** to fold them away. A new hint, from the button or from Claude, opens them again.
- **Fix:** after a reload, the terminal no longer hides the bottom of the design: the canvas refits when the terminal opens.
- The terminal panel stops waiting after 3 s when ttyd is stuck and shows how to start it.

## 2026-11-26

- **Notes on the canvas:** free text blocks (Notes in the palette), and labels on connections.
- **Your own label on a block**, set in the Selected panel, shown as a tag under the block.
- **Copy, paste and duplicate** blocks: Cmd/Ctrl+C, Cmd/Ctrl+V, Cmd/Ctrl+D. Regions come with their contents.

## 2026-11-25

- **Cache fallback:** a cache can be set to *bypass* when it's down (cache-aside): requests go straight to the database.
- **Failover:** promote an SQL read replica to primary (`promote_replica`).
- **Uneven partitions:** with fewer consumers than partitions, the busiest consumer falls behind first.

## 2026-11-24

- **Kill single replicas:** a dot per replica on each block; Claude can kill and restore them.
- **SQL primary down:** writes fail, read replicas keep serving reads (`kill_primary`).
- **Four connection dots per block**, and drag a connection's end to reconnect it.
- **Quick quizzes** by topic (🧠 Quiz). Claude adds questions on what you got wrong to your own weak-spots quiz.
- **Terminal:** Claude runs inside tmux so a page reload keeps the session; drag the bar to resize.
- **New lessons:** web crawler, ad-click aggregation, key-value store.
