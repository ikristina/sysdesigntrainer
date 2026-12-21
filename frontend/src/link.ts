// Tutor layer: keeps the backend's mirror up to date so Claude's MCP tools can read and change the app.
// Opens a WebSocket to the backend (ws://<host>:8000/ws), sends a state snapshot every second, and
// applies the commands the backend sends back (set_traffic, kill_node, ...) to the sandbox stores.
// No backend running = the socket fails and retries quietly; the sandbox works the same.
// Lesson notes also sync to solutions/<lesson>.md through the backend (load on open, save on edit), and so do
// designs with their sketch, to solutions/designs/<name>.json: any browser on this machine opens the same ones.
import { create } from 'zustand'
import { play, scenarioOf, selectScenario, showHint as showCompareHint, sides, useCompare } from './compare/compareStore'
import { summarize } from './compare/run'
import { isUnsynced, SANDBOX_KEY, setUnsynced, toDesign } from './design'
import { healthOf } from './display'
import { usePlayer } from './explainers/player'
import { checks, STEP_GUIDE } from './lessons/content'
import { active, goStep, HOLD_S, setCustom, setNotes, setVariant, showHint, useLesson } from './lessons/lessonStore'
import { useMode } from './mode'
import { misses, useQuiz } from './quiz/quiz'
import { isDown, useSim } from './simStore'
import { type DesignFile, loadDesignFile, toDesignFile, useSketch } from './sketch/sketchStore'
import { sketchForClaude } from './sketch/summary'
import { useDesign } from './store'

const BACKEND_WS = `ws://${location.hostname}:8000/ws`
const SEND_EVERY_MS = 1000
const RETRY_MS = 3000

export const TTYD_URL = `http://${location.hostname}:7681`
/** Is ttyd running? A no-cors fetch can't read the page, but it only fails if nothing answers.
 *  The timeout covers a ttyd that holds the port but never replies (e.g. suspended with Ctrl+Z). */
export const ttydUp = () =>
  fetch(TTYD_URL, { mode: 'no-cors', signal: AbortSignal.timeout(3000) }).then(() => true, () => false)

export const useLink = create(() => ({ connected: false }))

type Args = Record<string, unknown>
const sim = () => useSim.getState()
// set_traffic argument -> simStore field. Arguments left out keep their current value.
const TRAFFIC_ARGS = { rps: 'rps', read_ratio: 'readRatio', hot_key: 'hotKey', payload_kb: 'payloadKb', followers: 'followers', following: 'following' } as const
const commands: Record<string, (a: Args) => void> = {
  run: (a) => (a.on ? sim().play() : sim().pause()),
  set_traffic: (a) => sim().setTraffic(Object.fromEntries(Object.entries(TRAFFIC_ARGS)
    .filter(([arg]) => typeof a[arg] === 'number').map(([arg, key]) => [key, a[arg]]))),
  spike: (a) => sim().spike(a.multiplier as number, a.seconds as number),
  kill_node: (a) => sim().setFlag('killed', a.id as string, true),
  kill_replica: (a) => sim().setReplicasDown(a.id as string, (sim().replicasDown[a.id as string] ?? 0) + ((a.count as number) ?? 1)),
  restore_replica: (a) => sim().setReplicasDown(a.id as string, (sim().replicasDown[a.id as string] ?? 0) - ((a.count as number) ?? 1)),
  restore_node: (a) => {
    sim().setFlag('killed', a.id as string, false)
    sim().setReplicasDown(a.id as string, 0)
    sim().setFlag('primaryDown', a.id as string, false)
    sim().setFlag('partitioned', a.id as string, false)
  },
  kill_primary: (a) => sim().setFlag('primaryDown', a.id as string, true),
  promote_replica: (a) => {
    const id = a.id as string, node = useDesign.getState().nodes.find((n) => n.id === id)
    sim().setFlag('primaryDown', id, false)
    if (node) useDesign.getState().setParam(id, 'read_replicas', Number(node.data.params.read_replicas) - 1)
  },
  partition_region: (a) => sim().setFlag('partitioned', a.id as string, true),
  highlight: (a) => sim().setHighlight(a.node_ids as string[], a.message as string),
  // Lesson tools. The backend has already checked a lesson is open and the arguments are valid.
  set_requirements: (a) => {
    if (typeof a.variant_id === 'string') setVariant(a.variant_id)
    const pick = (...keys: string[]) => Object.fromEntries(keys.filter((k) => a[k] != null).map((k) => [k, a[k]]))
    const traffic = pick('rps', 'read_ratio')
    const success = pick('p99_ms', 'error_pct', 'max_cost_hr')
    const requirements = a.requirements as string[] | undefined
    if (requirements || Object.keys(traffic).length || Object.keys(success).length) setCustom({ requirements: requirements ?? undefined, traffic, success })
  },
  advance_step: () => goStep(useLesson.getState().progress.step + 1),
  give_hint: (a) => (useMode.getState().mode.kind === 'compare' ? showCompareHint : showHint)(a.level as number),
  // Compare tools.
  run_scenario: (a) => { selectScenario(a.id as string); play() },
  // Reply to load_design: the open design's file. The file wins, unless this browser has edits the file doesn't
  // (made with no backend, or before this reply). With no file yet, or an invalid one, this browser's design becomes it.
  design: (a) => {
    const key = useDesign.getState().storageKey, name = designName(key)
    if (!key || !name || a.name !== name) return
    let loaded = false
    if (a.data && !isUnsynced(key)) {
      applying = true
      try { loadDesignFile(a.data); loaded = true } catch { /* not a valid design */ } finally { applying = false }
    }
    designLoaded = name
    if (!loaded) saveDesign({ key, name, data: toDesignFile() })
  },
  // Reply to load_notes: the variant's file. The file wins, unless this browser has notes the file doesn't
  // (written with no backend, or before this reply), as with designs. With no file yet, this browser's notes become it.
  notes: (a) => {
    const key = notesKey(useLesson.getState())
    if (!key || key !== `${a.lesson}/${a.variant}`) return
    notesLoaded = key
    if (a.notes && !isUnsynced(notesFlag(key))) setNotes(a.notes as Record<string, string>)
    else saveNotes()
  },
}

// --- Lesson notes on disk ---
let socket: WebSocket | null = null
// Notes are kept per variant: one file each, solutions/<lesson>.<variant>.md.
type LessonState = ReturnType<typeof useLesson.getState>
const notesKey = (s: LessonState) => (s.lesson ? `${s.lesson.id}/${s.progress.variantId}` : null)
let notesLoaded: string | null = null // lesson/variant whose file we've read; never save before that, or a stale browser overwrites it
let saveTimer: ReturnType<typeof setTimeout> | undefined
let notesEdited = false // an edit is waiting for saveTimer: flush it when leaving the variant
const notesFlag = (key: string) => `sysdesign.notes.${key}` // + ".unsynced" (design.ts setUnsynced)
const sendIfOpen = (msg: object) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)) }
const loadNotes = () => { const { lesson: l, progress: p } = useLesson.getState(); if (l) sendIfOpen({ type: 'load_notes', lesson: l.id, variant: p.variantId }) }
function saveNotes(s: LessonState = useLesson.getState()) {
  const { lesson: l, progress: p } = s, key = notesKey(s)
  notesEdited = false
  if (!l || !key) return
  const open = socket?.readyState === WebSocket.OPEN && notesLoaded === key
  setUnsynced(notesFlag(key), !open) // not sent: the next load_notes reply pushes these instead of loading the file
  if (!open) return
  const sections = [...l.steps.map((key) => ({ key, title: STEP_GUIDE[key].title, text: p.notes[key] ?? '' })),
    { key: 'solution', title: 'Solution notes', text: p.notes.solution ?? '' }]
  socket!.send(JSON.stringify({ type: 'save_notes', lesson: l.id, variant: p.variantId, title: `${l.title} (${p.variantId})`, sections }))
}
useLesson.subscribe((s, prev) => {
  if (notesKey(s) !== notesKey(prev)) {
    clearTimeout(saveTimer)
    if (notesEdited) saveNotes(prev) // flush an edit to the variant or lesson we're leaving
    notesLoaded = null; loadNotes()
  } else if (s.progress.notes !== prev.progress.notes) { notesEdited = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNotes, 500) }
})

// --- Designs on disk ---
// "sandbox", or "<lesson>.<variant>" for a lesson variant's design (lessonStore's key). Explainers aren't saved.
const designName = (key = useDesign.getState().storageKey) =>
  key === SANDBOX_KEY ? 'sandbox' : key?.startsWith('sysdesign.lesson.') ? key.slice('sysdesign.lesson.'.length) : null
let designLoaded: string | null = null // design whose file we've read; as with notes, never save before that
let applying = false // loading a file into the stores: those changes aren't edits
type Save = { key: string; name: string; data: DesignFile }
let pending: Save | null = null // built at edit time, so switching designs can't mix two up
let designTimer: ReturnType<typeof setTimeout> | undefined
// The websocket server takes messages up to 16 MiB. Above ~8 MB (big pasted images), save without the images.
const MAX_SAVE_CHARS = 8_000_000
function saveDesign(p: Save | null) {
  pending = null
  if (!p) return
  const open = socket?.readyState === WebSocket.OPEN && designLoaded === p.name
  setUnsynced(p.key, !open) // not sent: the next load_design reply pushes this browser's copy instead
  if (!open) return
  let msg = JSON.stringify({ type: 'save_design', name: p.name, data: p.data })
  if (msg.length > MAX_SAVE_CHARS && p.data.sketch) {
    console.warn(`Sketch too large to save to disk (${(msg.length / 1e6).toFixed(1)} MB): saving it without its images`)
    msg = JSON.stringify({ type: 'save_design', name: p.name, data: { ...p.data, sketch: { ...p.data.sketch, files: {} } } })
  }
  socket!.send(msg)
}
const loadDesign = () => { const name = designName(); if (name) sendIfOpen({ type: 'load_design', name }) }
function queueDesignSave() {
  const key = useDesign.getState().storageKey, name = designName(key)
  if (applying || !key || !name) return
  if (designLoaded !== name) { setUnsynced(key, true); return } // no backend, or its reply hasn't come: this copy wins later
  pending = { key, name, data: toDesignFile() }
  clearTimeout(designTimer)
  designTimer = setTimeout(() => saveDesign(pending), 500)
}
useDesign.subscribe((s, prev) => {
  if (s.storageKey !== prev.storageKey) {
    clearTimeout(designTimer)
    saveDesign(pending) // flush the design we're leaving
    designLoaded = null; loadDesign()
  } else if (s.nodes !== prev.nodes || s.edges !== prev.edges) queueDesignSave()
})
useSketch.subscribe((s, prev) => { if (s.scene !== prev.scene && s.key === prev.key) queueDesignSave() })

// The compare view, as get_compare returns it. Rows say which side is better per metric.
function compareState() {
  if (useMode.getState().mode.kind !== 'compare') return null
  const st = useCompare.getState(), l = st.lesson, sc = scenarioOf(st)
  const [a, b] = sides.map((s) => s.getState())
  const rows = a.run.history.length > 10 ? summarize([a.run, b.run], sc) : []
  return {
    id: l?.id ?? null, title: l?.title ?? 'Two saved designs', brief: l?.brief ?? null, swap: l?.swap ?? null,
    sides: [a.label, b.label], designs: [a.run.design, b.run.design],
    scenarios: st.scenarios.map(({ id, label, about, seconds, traffic, events }) => ({ id, label, about, seconds, traffic, events })),
    scenario: sc.id, t: a.run.sim.t, running: st.running, done: a.run.sim.t >= sc.seconds - 1e-9,
    now: [a.sim.global, b.sim.global],
    table: rows.map((r) => ({ metric: r.label, a: r.values[0], b: r.values[1], better: r.winner === null ? null : 'AB'[r.winner], about: r.about })),
    questions: l?.questions ?? [], verdict: st.verdict,
    hints_shown: l?.hints.slice(0, st.hints) ?? [], hint_count: l?.hints.length ?? 0, _hints: l?.hints ?? [],
    tutor_notes: l?._notes ?? null,
  }
}

function explainerState() {
  const { explainer: e, index } = usePlayer.getState()
  return e && { id: e.id, title: e.title, index, count: e.steps.length, caption: e.steps[index].caption }
}

// The quiz question on screen, as get_quiz returns it. The answer is left out until the user picks.
function quizState() {
  const r = useQuiz.getState().run
  if (!r) return null
  if (r.i >= r.questions.length) return { topic: r.topic, done: true, right: r.right, of: r.questions.length }
  const q = r.questions[r.i]
  return {
    topic: r.topic, number: r.i + 1, of: r.questions.length, right_so_far: r.right,
    question: q.q, choices: q.choices, picked: r.picked === null ? null : q.choices[r.picked],
    ...(r.picked !== null && { answer: q.choices[q.answer], why: q.why, note: q.note ?? null }),
  }
}

// The open lesson, as get_lesson returns it. _hints (all hint texts) is for give_hint; get_lesson drops it.
function lessonState(simState: ReturnType<typeof sim>['sim']) {
  const st = useLesson.getState()
  const { lesson: l, progress: p } = st
  if (!l) return null
  const req = active(st)
  return {
    id: l.id, title: l.title, mode: l.mode, brief: l.brief, explainers: l.explainers ?? [],
    steps: l.steps, step: p.step, step_name: l.steps[p.step],
    variants: l.variants, variant_id: p.variantId, custom: p.custom, active: req,
    notes: p.notes, hints_shown: l.hints.slice(0, p.hints), hint_count: l.hints.length, _hints: l.hints,
    checks: checks(simState, req.success), held_s: Math.round(st.heldS * 10) / 10, hold_s: HOLD_S, passed: p.passed,
    tutor_notes: l._notes ?? null,
  }
}

// What Claude sees. Numbers rounded to 3 significant digits so get_metrics stays readable.
function snapshot() {
  const { nodes, edges } = useDesign.getState()
  const s = sim()
  const round = (_: string, v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(3)) : v)
  const metrics = Object.fromEntries(Object.entries(s.sim.metrics).map(([id, m]) =>
    [id, { ...m, mu: Number.isFinite(m.mu) ? m.mu : 'unlimited', health: healthOf(m, isDown(s.killed, id)) }]))
  return {
    design: toDesign(nodes, edges), // design and lesson unrounded: their numbers are exact settings
    sketch: { view: useSketch.getState().view, ...sketchForClaude(useSketch.getState().scene) }, // the Excalidraw scene, trimmed
    mode: useMode.getState().mode, explainer: explainerState(), lesson: lessonState(s.sim), quiz: quizState(), quiz_misses: misses(),
    ...JSON.parse(JSON.stringify({
      running: s.running, t: s.sim.t,
      traffic: { rps: s.rps, readRatio: s.readRatio, hotKey: s.hotKey, payloadKb: s.payloadKb, followers: s.followers, following: s.following, spike: s.sim.t < s.spikeUntil ? s.spikeMultiplier : null },
      killed: s.killed, replicasDown: s.replicasDown, primaryDown: s.primaryDown, partitioned: s.partitioned, cutEdges: s.sim.cut,
      global: s.sim.global, nodes: metrics, compare: compareState(),
    }, round)),
  }
}

export function startLink() {
  const ws = new WebSocket(BACKEND_WS)
  socket = ws
  let timer: ReturnType<typeof setInterval> | undefined
  const send = () => ws.send(JSON.stringify({ type: 'state', state: snapshot() }))
  ws.onopen = () => {
    useLink.setState({ connected: true })
    send()
    timer = setInterval(send, SEND_EVERY_MS)
    // Already synced this lesson before the socket dropped (e.g. a backend reload): push what's here, offline edits included.
    // Notes and designs: always ask for the file. The reply keeps this browser's copy only if it has unsynced edits,
    // so an idle tab with an old copy can't overwrite the file after a backend restart.
    notesLoaded = null
    loadNotes()
    designLoaded = null
    loadDesign()
  }
  ws.onmessage = (e) => {
    const { op, args } = JSON.parse(e.data)
    commands[op]?.(args ?? {})
    send() // so a get_* right after a command sees it
  }
  ws.onclose = () => {
    clearInterval(timer)
    useLink.setState({ connected: false })
    setTimeout(startLink, RETRY_MS)
  }
}
