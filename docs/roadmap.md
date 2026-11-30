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
