// Tutor layer: keeps the backend's mirror up to date so Claude's MCP tools can read and change the app.
// Opens a WebSocket to the backend (ws://<host>:8000/ws), sends a state snapshot every second, and
// applies the commands the backend sends back (set_traffic, kill_node, ...) to the sandbox stores.
// No backend running = the socket fails and retries quietly; the sandbox works the same.
// Lesson notes also sync to solutions/<lesson>.md through the backend (load on open, save on edit), and so do
// designs with their sketch, to solutions/designs/<name>.json: any browser on this machine opens the same ones.
import { create } from 'zustand'
import { play, scenarioOf, selectScenario, showHint as showCompareHint, sides, useCompare } from './compare/compareStore'
import { summarize } from './compare/run'
import { editedAt, markEdited, SANDBOX_KEY, toDesign } from './design'
import { healthOf } from './display'
import { usePlayer } from './explainers/player'
import { checks, STEP_GUIDE } from './lessons/content'
import { active, goStep, HOLD_S, setCustom, setNotes, setVariant, showHint, useLesson } from './lessons/lessonStore'
import { useMode } from './mode'
import { misses, useQuiz } from './quiz/quiz'
import { isDown, useSim } from './simStore'
import { type DesignFile, loadDesignFile, localDesignFile, toDesignFile, useSketch } from './sketch/sketchStore'
import { sketchForClaude } from './sketch/summary'
import { load } from './storage'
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
  // Reply to load_design: the open design's file and when it last changed. The newer copy wins: the file, or this
  // browser's if it was edited since (with no backend, before this reply, or in another tab). No file yet: this browser's.
  design: (a) => {
    const key = useDesign.getState().storageKey, name = designName(key)
    if (!key || !name || a.name !== name) return
    designLoaded = name
    if (a.data && (a.mtime as number) >= editedAt(key) && applyDesign(a.data)) return
    // localStorage holds the newest local copy: another tab of this browser may have made the edit
    const copy = localDesignFile(key)
    if (copy && JSON.stringify(copy) !== JSON.stringify(toDesignFile())) applyDesign(copy)
    saveDesign({ key, name, data: toDesignFile() })
  },
  // Reply to load_notes: the same rule for the variant's notes file.
  notes: (a) => {
    const st = useLesson.getState(), key = notesKey(st)
    if (!key || key !== `${a.lesson}/${a.variant}`) return
    notesLoaded = key
    if (a.notes && (a.mtime as number) >= editedAt(notesEditKey(key))) { applyNotes(a.notes as Record<string, string>); return }
    const stored = load<{ variantId?: string; notes?: Record<string, string>; other?: Record<string, { notes: Record<string, string> }> }>(`sysdesign.progress.${a.lesson}`, {})
    const latest = stored.variantId === a.variant ? stored.notes : stored.other?.[a.variant as string]?.notes
    if (latest && JSON.stringify(latest) !== JSON.stringify(st.progress.notes)) applyNotes(latest)
    saveNotes()
  },
}

// --- Lesson notes on disk ---
let socket: WebSocket | null = null
// Notes are kept per variant: one file each, solutions/<lesson>.<variant>.md.
type LessonState = ReturnType<typeof useLesson.getState>
const notesKey = (s: LessonState) => (s.lesson ? `${s.lesson.id}/${s.progress.variantId}` : null)
const notesEditKey = (key: string) => `sysdesign.notes.${key}` // + ".edited" (design.ts markEdited)
let notesLoaded: string | null = null // lesson/variant whose file we've heard about; never save before that
let saveTimer: ReturnType<typeof setTimeout> | undefined
let notesEdited = false // an edit is waiting for saveTimer: flush it when leaving the variant
let applyingNotes = false // notes from a file (or another tab) going into the store: not an edit
const applyNotes = (notes: Record<string, string>) => { applyingNotes = true; try { setNotes(notes) } finally { applyingNotes = false } }
const sendIfOpen = (msg: object) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)) }
const loadNotes = () => { const { lesson: l, progress: p } = useLesson.getState(); if (l) sendIfOpen({ type: 'load_notes', lesson: l.id, variant: p.variantId }) }
function saveNotes(s: LessonState = useLesson.getState()) {
  const { lesson: l, progress: p } = s
  notesEdited = false
  if (!l || notesLoaded !== notesKey(s)) return // not loaded yet: the edit time makes these win when it is
  const sections = [...l.steps.map((key) => ({ key, title: STEP_GUIDE[key].title, text: p.notes[key] ?? '' })),
    { key: 'solution', title: 'Solution notes', text: p.notes.solution ?? '' }]
  sendIfOpen({ type: 'save_notes', lesson: l.id, variant: p.variantId, title: `${l.title} (${p.variantId})`, sections })
}
useLesson.subscribe((s, prev) => {
  const key = notesKey(s)
  if (key !== notesKey(prev)) {
    clearTimeout(saveTimer)
    if (notesEdited) saveNotes(prev) // flush an edit to the variant or lesson we're leaving
    notesLoaded = null; loadNotes()
  } else if (key && s.progress.notes !== prev.progress.notes && !applyingNotes) {
    markEdited(notesEditKey(key))
    notesEdited = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNotes, 500)
  }
})

// --- Designs on disk ---
// "sandbox", or "<lesson>.<variant>" for a lesson variant's design (lessonStore's key). Explainers aren't saved.
const designName = (key = useDesign.getState().storageKey) =>
  key === SANDBOX_KEY ? 'sandbox' : key?.startsWith('sysdesign.lesson.') ? key.slice('sysdesign.lesson.'.length) : null
let designLoaded: string | null = null // design whose file we've heard about; as with notes, never save before that
let applying = false // loading a file into the stores: those changes aren't edits
// The open design as saved, to tell real edits from React Flow measuring or selecting nodes (those change `nodes` too).
const designJson = () => { const { nodes, edges } = useDesign.getState(); return JSON.stringify(toDesign(nodes, edges)) }
let lastDesign = designJson()
/** Load a design file into the stores; false if it isn't a valid design. */
function applyDesign(d: unknown) {
  applying = true
  try { loadDesignFile(d); return true } catch { return false } finally { applying = false; lastDesign = designJson() }
}
type Save = { key: string; name: string; data: DesignFile }
let pending: Save | null = null // built at edit time, so switching designs can't mix two up
let designTimer: ReturnType<typeof setTimeout> | undefined
// The websocket server takes messages up to 16 MiB. Above ~8 MB (big pasted images), save without the images
// (this browser keeps them: loadDesignFile keeps local images the file lacks).
const MAX_SAVE_CHARS = 8_000_000
function saveDesign(p: Save | null) {
  pending = null
  if (!p || socket?.readyState !== WebSocket.OPEN || designLoaded !== p.name) return // the edit time covers it later
  let msg = JSON.stringify({ type: 'save_design', name: p.name, data: p.data })
  if (msg.length > MAX_SAVE_CHARS && p.data.sketch) {
    console.warn(`Sketch too large to save to disk (${(msg.length / 1e6).toFixed(1)} MB): saving it without its images`)
    msg = JSON.stringify({ type: 'save_design', name: p.name, data: { ...p.data, sketch: { ...p.data.sketch, files: {} } } })
  }
  socket.send(msg)
}
const loadDesign = () => { const name = designName(); if (name) sendIfOpen({ type: 'load_design', name }) }
function queueDesignSave(sketchEdit: boolean) {
  const key = useDesign.getState().storageKey, name = designName(key)
  if (applying || !key || !name) return
  if (!sketchEdit) { const j = designJson(); if (j === lastDesign) return; lastDesign = j } // not a real change
  markEdited(key)
  if (designLoaded !== name) return // no backend, or its reply hasn't come: the edit time makes this copy win then
  pending = { key, name, data: toDesignFile() }
  clearTimeout(designTimer)
  designTimer = setTimeout(() => saveDesign(pending), 500)
}
useDesign.subscribe((s, prev) => {
  if (s.storageKey !== prev.storageKey) {
    clearTimeout(designTimer)
    saveDesign(pending) // flush the design we're leaving
    lastDesign = designJson()
    designLoaded = null; loadDesign()
  } else if (s.nodes !== prev.nodes || s.edges !== prev.edges) queueDesignSave(false)
})
// SketchView only reports real changes (a new elements hash).
useSketch.subscribe((s, prev) => { if (s.scene !== prev.scene && s.key === prev.key) queueDesignSave(true) })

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
    // Always ask for the files, even after a backend restart: the replies decide which copy is newer, so an idle tab
    // with an old copy can't overwrite newer work, and edits made while disconnected still win.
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
