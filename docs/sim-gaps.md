# Sim gaps

Lesson twists the simulator can't play faithfully. The tutor appends here during lessons (`.claude/skills/sysdesign-tutor/SKILL.md`, "Twist check"); a dev session picks them up and either rewords the lesson or builds the capability.

Entry format (append, newest last):

```
## <lesson id>: <the gap in a few words>
- twist: <the twist text, or the part that doesn't map>
- sim does: <what the tool call actually models>
- real system: <what would happen>
- suggest: lesson change: <new twist wording> | capability: <smallest sim change that models it>
```

## url-shortener: cost limit ignores storage (disk isn't modeled)
- twist: none. The write-heavy variant itself: 6k writes/s at peak, "cost < $3.50/hr".
- sim does: sizes and prices stores for throughput only. 3 Cassandra nodes (~$0.52/hr) pass, because nothing counts bytes on disk.
- real system: 6k writes/s × 500 B is ~300 GB/day. With a 30-day TTL and RF 3 that's ~27 TB of live data, and ~36 TB on disk: expired data stays a tombstone for `gc_grace_seconds` (10 days by default) before compaction frees it. That's ~40+ nodes at ~1 TB each, or ~80 of the i4i.large the preset prices (~468 GB local SSD, unverified). Either way ~$10–15/hr for Cassandra alone, well over the budget. Without a TTL it's 360 TB/year.
- suggest: lesson change: say in the requirements that the budget covers serving capacity only, and ask for the storage estimate and real node count as a written answer (estimation step) | capability: a `disk_gb` param per store node plus a storage-growth estimate (writes/s × record size × retention × RF) that turns the node red when the data doesn't fit.
- done 2026-11-30: wide-column blocks have `record_kb`, `retention_days` (0 = off) and `disk_gb` (`sim/handlers/store.ts`), and the write-heavy requirements say the budget covers serving only. Since then the write-heavy variant checks `fits_disk` with the budget raised to $16/hr.

## url-shortener: managed stores fail the disk check
- twist: none. The write-heavy variant's `fits_disk` check.
- sim does: only wide-column blocks have a disk check. A design on the DynamoDB preset (a valid answer: managed storage, TTL deletes) fails "data fits on disk", and its storage isn't priced.
- real system: DynamoDB stores any amount and bills per GB-month. 31 TB is a real cost, the same order as the Cassandra nodes.
- suggest: capability: a storage price per GB-month on managed stores (DynamoDB, S3) added to cost/hr from the same writes/s × record size × days estimate, and the `fits_disk` check passing for them.
- done 2026-11-30 for DynamoDB (`storageCost`, $0.25/GB-month) and S3 ($0.023/GB-month, first tier). It now fails the variant on request cost instead ($13.50/hr on demand for 6k writes/s): a provisioned-capacity mode (~$3.90/hr) isn't modeled.

## ad-click-aggregation: the raw-click archive isn't sized for disk
- twist: none. The billing variant: "keep every raw click ... for 30 days".
- sim does: no `fits_disk` check, so 3 wide-column archive nodes pass. Turning it on would push the answer the wrong way: the sim can't batch, so the only archive it can size is a row per click in Cassandra.
- real system: at ~200 B a click (an estimate), 19.6k clicks/s × 30 days is ~10 TB per copy, ~30 TB with RF 3 and ~41 TB with Cassandra's 10-day tombstones: ~87 i4i.large (~$15/hr). The usual archive is batched files in S3: ~10 TB × $0.023/GB-month ≈ $0.32/hr, with a few PUTs a second.
- suggest: capability: a batch size on the consumer edge (requests ÷ N, record size × N), then `fits_disk` on billing with S3 as the intended archive.
