# Roadmap: optional items

Ideas worth building later. Not planned; pick one up when a lesson needs it.

## Separate tenants (per-client traffic and limits)
- **Why:** the URL shortener's per-user rate limit can't be tested. Today all clients split one global traffic stream evenly, flows carry no sender, so a gateway can only rate-limit everyone together. The lesson point "one partner's burst must not throttle everyone's redirects" lives only in a canvas note.
- **What it needs:**
  - Each client block gets its own rps share and read ratio (lesson variants and `set_traffic` / `spike` would set them per client).
  - Flows tagged by client through every handler, so a CDN or balancer in between doesn't mix them. This changes `sim/engine.ts` and `Flow`.
  - A per-client limit on the API gateway (`per_client_limit_rps`).
  - Error % and p99 per client, so the check can say "users fine, partner gets 429s".
- **Size:** a phase. Engine, handlers, lesson schema, MCP tools and the metrics panel all change.

## Agent backend: a runaway-loop variant where a step cap is the fix
- **Why:** `agent-backend`'s assistant twist (15 calls per task) asks how to cap steps, but nothing in the sim can enforce a cap, so the answer stays a discussion. A variant where the cap passes the checks would make "the runtime ends the loop, not the model" something you watch work.
- **What it needs:**
  - A cap on the fan-out-on-read edge or the calling Service (for example `max_steps`), so a task that wants 15 calls makes at most N, and the rest count as capped tasks.
  - A capped-task % metric and a check on it ("at most 5% of tasks hit the cap"), so a cap set too low fails too.
  - A third variant in `lessons/agent-backend.json` with its numbers in `_notes` and a test in `content.test.ts`.
- **Size:** about an hour. One handler param, one metric, one variant.

## New lesson: support agent that acts safely and hands off to a human
- **Why:** no lesson covers an agent that takes actions (refunds, plan changes) or escalates. The ideas: actions sorted by how reversible they are (read-only, reversible, consequential under a policy threshold, irreversible needs a human), thresholds in code not the prompt, tools running with the customer's permissions, idempotency keys from conversation + step, explicit escalation triggers, a handoff that carries the context, and measuring resolution instead of deflection.
- **What it needs:** one lesson JSON with two variants, about the size of `agent-backend`. Probably a policy layer as a Service, and a human queue as a Queue with slow workers. Starting numbers in the source: about 100k conversations/day (peak about 10/s), 6 turns each, about $0.02 a turn, about $5 a human contact.
- **Source:** the "Design an AI-Powered Customer Support System" article in `library/` ("Deep dive 3: Taking actions safely", "Deep dive 4").
- **Size:** a lesson (sysdesign-add-lesson skill).
