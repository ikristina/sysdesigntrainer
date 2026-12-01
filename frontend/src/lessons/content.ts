// Loads the lesson and explainer JSON files from the repo root (lessons/, explainers/, explainers/graphs/).
// Vite bundles them at build time (import.meta.glob), so the static build needs no server.
// Formats: docs/SPEC.md "Lessons" and "Explainers". content.test.ts checks every file.
import type { Design } from '../design'
import type { SimState } from '../sim/engine'
import { TRAFFIC_DEFAULTS } from '../sim/types'

export type Traffic = { rps?: number; read_ratio?: number; hot_key?: number; payload_kb?: number; followers?: number; following?: number }
/** Lesson-file traffic (snake_case) -> the sim store's traffic fields, defaults filled in. */
export const simTraffic = (t: Traffic & { rps: number; read_ratio: number }) => ({
  rps: t.rps, readRatio: t.read_ratio, hotKey: t.hot_key ?? TRAFFIC_DEFAULTS.hotKey, payloadKb: t.payload_kb ?? TRAFFIC_DEFAULTS.payloadKb,
  followers: t.followers ?? TRAFFIC_DEFAULTS.followers, following: t.following ?? TRAFFIC_DEFAULTS.following,
})
export type Success = {
  p99_ms: number; error_pct: number; max_cost_hr: number
  max_backlog?: number    // most requests/messages waiting in any one block
  max_stale_pct?: number  // most user reads allowed to come from a copy that may lag (0 = strongly consistent reads)
  needs_fanout?: boolean  // the design must fan out somewhere (an edge marked fan-out carries traffic)
  fits_disk?: boolean     // some store has its disk check on (Days on disk > 0), and every such store's data fits
}
export type Requirements = { requirements: string[]; traffic: Traffic & { rps: number; read_ratio: number }; success: Success }
export type Variant = Requirements & { id: string; twist?: string }
export type StepName = 'requirements' | 'estimation' | 'api_and_data_model' | 'design' | 'load_test' | 'twist' | 'postmortem'
/** Study order: 1 start here, 2 core, 3 deep cuts. solutions/my-order.json can override it (see `tiers`). */
export type Tier = 1 | 2 | 3
export const TIER_LABELS: Record<Tier, string> = { 1: '1 · Start here', 2: '2 · Core', 3: '3 · Deep cuts' }
export const TOPICS = ['caching', 'queues', 'streams', 'consistency', 'replication', 'sharding', 'fan-out',
  'rate-limiting', 'failure', 'real-time', 'storage', 'AI'] as const
export type Topic = typeof TOPICS[number]
export type Lesson = {
  id: string
  title: string
  mode: 'full' | 'targeted'
  tier: Tier
  topics: Topic[]
  brief: string
  variants: Variant[]
  starter_graph: string | null // "graphs/<name>.json", in explainers/graphs/
  hints: string[]              // the ladder: a question, a direction, a near-answer
  steps: StepName[]
  explainers?: string[]        // "Stuck? Watch the explainer"
  _notes?: string              // the math behind the numbers; Claude sees it, the UI doesn't
}

// Trade-off lesson (mode 'compare', docs/SPEC.md): one design, one block swapped between two
// products, the same scenarios run on both. No variants or success checks: the user writes the verdict.
export type ScenarioEvent = {
  at: number                                              // seconds into the scenario
  kill?: string[]
  restore?: string[]
  kill_primary?: string[]                                 // SQL blocks: primary dies (writes fail, read replicas keep serving)
  restore_primary?: string[]                              // a primary is back (failover done)
  partition?: string[]                                    // regions: cut the network at their border
  heal?: string[]                                         // regions: the network is back
  set_params?: Record<string, Record<string, number | string>> // node id -> params (skipped where the block has no such param)
  traffic?: Traffic
  spike?: { multiplier: number; seconds: number }
}
export type Scenario = { id: string; label: string; about?: string; watch?: string; seconds: number; traffic: Traffic & { rps: number; read_ratio: number }; events: ScenarioEvent[] }
export type CompareLesson = {
  id: string
  title: string
  mode: 'compare'
  tier: Tier
  topics: Topic[]
  brief: string
  starter_graph: string | [string, string] // one graph for both sides, or one per side (when B places the node differently)
  swap: { node: string; options: [string, string] } // block types for side A and side B
  scenarios: Scenario[]
  questions: string[]          // what the verdict should answer
  hints: string[]
  explainers?: string[]
  _notes?: string
}

// One explainer step: a caption plus ops applied to the live scene (see explainers/ops.ts).
export type AddOp = { type: string; id: string; params?: Record<string, number | string>; between?: [string, string]; position?: { x: number; y: number } }
export type ExplainerStep = {
  caption: string
  graph?: string                                         // load graphs/<name>.json (resets the sim)
  add?: AddOp[]
  remove?: string[]
  set_params?: Record<string, Record<string, number | string>> // node id -> params
  traffic?: Traffic
  highlight?: string[]                                   // this step only
  kill?: string[]
  spike?: { multiplier: number; seconds: number }
}
export type Explainer = { id: string; title: string; steps: ExplainerStep[]; lessons?: string[] }

const byId = <T extends { id: string }>(mods: Record<string, T>) =>
  Object.values(mods).sort((a, b) => a.id.localeCompare(b.id))

const lessonFiles = byId(import.meta.glob<Lesson | CompareLesson>('../../../lessons/*.json', { eager: true, import: 'default' }))
export const lessons = lessonFiles.filter((l): l is Lesson => l.mode !== 'compare')
export const compareLessons = lessonFiles.filter((l): l is CompareLesson => l.mode === 'compare')
export const explainers: Explainer[] = byId(import.meta.glob<Explainer>('../../../explainers/*.json', { eager: true, import: 'default' }))

// Your own study order, if you have one: solutions/my-order.json (gitignored), { "tiers": [[ids], [ids], [ids]] }.
// Listed lessons go in that tier in that order; the rest keep their file's tier, after the listed ones, A-Z.
type MyOrder = { tiers: string[][] }
const myOrder = Object.values(import.meta.glob<MyOrder>('../../../solutions/my-order.json', { eager: true, import: 'default' }))[0]
/** Lessons and compare lessons grouped by tier, in study order. */
export function tiers(order: MyOrder | undefined = myOrder): { tier: Tier; lessons: (Lesson | CompareLesson)[] }[] {
  const pos = new Map(order?.tiers.flatMap((ids, t) => ids.map((id, i) => [id, { tier: (t + 1) as Tier, i }] as const)) ?? [])
  const tierOf = (l: Lesson | CompareLesson) => pos.get(l.id)?.tier ?? l.tier
  const rank = (l: Lesson | CompareLesson) => pos.get(l.id)?.i ?? Infinity
  return ([1, 2, 3] as Tier[]).map((tier) => ({
    tier, lessons: lessonFiles.filter((l) => tierOf(l) === tier).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id)),
  }))
}
const graphFiles = import.meta.glob<Design>('../../../explainers/graphs/*.json', { eager: true, import: 'default' })

/** "graphs/one-server.json" -> the design in explainers/graphs/one-server.json */
export function graph(path: string): Design {
  const d = graphFiles[`../../../explainers/${path}`]
  if (!d) throw new Error(`No graph file explainers/${path}`)
  return d
}

type Check = { label: string; ok: boolean }
/** The variant's success criteria against the sim's output. */
export function checks({ global: g, metrics }: Pick<SimState, 'global' | 'metrics'>, s: Success): Check[] {
  const list = [
    { label: `p99 under ${s.p99_ms} ms`, ok: g.p99Ms <= s.p99_ms },
    { label: `errors under ${s.error_pct}%`, ok: g.errorPct <= s.error_pct },
    { label: `cost under $${s.max_cost_hr}/hr`, ok: g.costHr <= s.max_cost_hr },
  ]
  // Backlog = the most requests or messages waiting in any one block (a queue's or stream's backlog).
  if (s.max_backlog != null) {
    const backlog = Math.max(0, ...Object.values(metrics).map((m) => m.queue))
    list.push({ label: `backlog under ${s.max_backlog.toLocaleString('en-US')}`, ok: backlog <= s.max_backlog })
  }
  if (s.max_stale_pct != null) {
    list.push({ label: s.max_stale_pct === 0 ? 'no stale reads (no cache or replica on the read path)' : `stale reads under ${s.max_stale_pct}%`,
      ok: g.stalePct <= s.max_stale_pct + 1e-9 })
  }
  if (s.fits_disk) {
    const disks = Object.values(metrics).flatMap((m) => (m.disk === undefined ? [] : [m.disk]))
    list.push({ label: disks.length ? 'data fits on disk' : 'data fits on disk (set Days on disk on the store)',
      ok: disks.length > 0 && Math.max(...disks) <= 1 })
  }
  if (s.needs_fanout) list.push({ label: 'an edge fans out (× followers or × following)', ok: g.fanoutRps > 0 })
  return list
}

export const STEP_GUIDE: Record<StepName, { title: string; prompt: string }> = {
  requirements: { title: 'Requirements', prompt: 'Pick a variant. Note what is unclear and the assumptions you make.' },
  estimation: { title: 'Estimation', prompt: 'Back-of-envelope: reads/s, writes/s, storage, bandwidth. Which numbers decide the design?' },
  api_and_data_model: { title: 'API + data', prompt: 'Endpoints and the data model. What is the key, and how is it read and written?' },
  design: { title: 'Design', prompt: 'Build it on the canvas. Drag blocks from the palette and connect them.' },
  load_test: { title: 'Load test', prompt: 'Run the variant’s traffic. Keep all checks green for 10 s.' },
  twist: { title: 'Twist', prompt: 'The requirements change. Adapt the design.' },
  postmortem: { title: 'Postmortem', prompt: 'What broke, why, and what would you do differently in production?' },
}

/** Lessons to suggest after `l`: most topics in common first, then the earlier study tier, then A-Z.
 *  Skips `l` itself, lessons that share no topic, and ones `done` says are finished. */
export function related(l: Lesson | CompareLesson, done: (x: Lesson | CompareLesson) => boolean, n = 3) {
  const shared = (x: Lesson | CompareLesson) => x.topics.filter((t) => l.topics.includes(t)).length
  return [...lessons, ...compareLessons]
    .filter((x) => x.id !== l.id && shared(x) > 0 && !done(x))
    .sort((a, b) => shared(b) - shared(a) || a.tier - b.tier || a.id.localeCompare(b.id))
    .slice(0, n)
}
