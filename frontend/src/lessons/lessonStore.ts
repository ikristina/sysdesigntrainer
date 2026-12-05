// Lesson state: which lesson, variant and step; notes per step; hints shown; and whether the
// success checks have held for 10 s at the variant's traffic. Progress is saved per lesson in
// localStorage. Each variant keeps its own notes, step and design (a separate key from the sandbox design).
// With the backend running, notes are also kept in solutions/<lesson>.<variant>.md (link.ts), so they outlive the browser.
import { create } from 'zustand'
import { TICK_S } from '../sim/engine'
import { SPIKE, useSim } from '../simStore'
import { load, save } from '../storage'
import { useDesign } from '../store'
import { checks, graph, lessons, simTraffic, type CompareLesson, type Lesson, type Requirements, type StepName } from './content'

export const HOLD_S = 10 // checks must stay green this long to pass

/** A step's notes, or the free-form solution notes for the whole lesson. */
export type NoteKey = StepName | 'solution'

type Custom = { requirements?: string[]; traffic?: Partial<Requirements['traffic']>; success?: Partial<Requirements['success']> }
type Progress = {
  variantId: string
  custom: Custom | null // set by Claude's set_requirements (custom) or a twist
  step: number
  notes: Partial<Record<NoteKey, string>> // per step, plus 'solution' (the lesson's own box)
  hints: number // how many hints are shown
  passed: string[] // variant ids (or "custom") whose checks held for HOLD_S
  other?: Record<string, { notes: Progress['notes']; step: number }> // other variants' notes and step, kept while you work on this one
}
type State = { lesson: Lesson | null; progress: Progress; heldS: number }

const progressKey = (id: string) => `sysdesign.progress.${id}`

/** Open a variant's own design (the starter graph the first time). Before designs were per variant they lived
 *  under one key per lesson: that design moves to the variant you're on when you first open the lesson. */
function openDesign(l: Lesson, variantId: string) {
  const key = `sysdesign.lesson.${l.id}.${variantId}`, legacy = `sysdesign.lesson.${l.id}`
  try {
    const old = localStorage.getItem(legacy)
    if (old !== null) { if (localStorage.getItem(key) === null) localStorage.setItem(key, old); localStorage.removeItem(legacy) }
  } catch { /* no storage: the starter graph it is */ }
  useDesign.getState().open(key, l.starter_graph ? graph(l.starter_graph) : undefined)
}
const fresh = (l: Lesson): Progress => ({ variantId: l.variants[0].id, custom: null, step: 0, notes: {}, hints: 0, passed: [] })

export const useLesson = create<State>(() => ({ lesson: null, progress: { variantId: '', custom: null, step: 0, notes: {}, hints: 0, passed: [] }, heldS: 0 }))

/** The requirements in force: the chosen variant, with any custom changes on top. */
export function active({ lesson, progress }: State): Requirements & { id: string; twist?: string } {
  const v = lesson!.variants.find((x) => x.id === progress.variantId) ?? lesson!.variants[0]
  const c = progress.custom
  return c ? {
    ...v, requirements: c.requirements ?? v.requirements,
    traffic: { ...v.traffic, ...c.traffic }, success: { ...v.success, ...c.success },
  } : v
}
const passKey = (p: Progress) => (p.custom ? 'custom' : p.variantId)

// newRequirements: the pass timer restarts, since it was measured against the old ones.
const update = (fn: (p: Progress) => Partial<Progress>, newRequirements = false) =>
  useLesson.setState((s) => ({ progress: { ...s.progress, ...fn(s.progress) }, heldS: newRequirements ? 0 : s.heldS }))

export function startLesson(id: string) {
  const lesson = lessons.find((l) => l.id === id)
  if (!lesson) return
  const progress = { ...fresh(lesson), ...load(progressKey(id), {}) }
  useLesson.setState({ lesson, progress, heldS: 0 })
  openDesign(lesson, progress.variantId)
  setLessonTraffic()
}
export const stopLesson = () => { useLesson.setState({ lesson: null, heldS: 0 }); useSim.setState({ spikePreset: SPIKE }) }

/** Point the traffic controls (and the Spike button) at the active requirements. */
function setLessonTraffic() {
  const st = useLesson.getState(), req = active(st)
  useSim.getState().setTraffic(simTraffic(req.traffic))
  useSim.setState({ spikePreset: lessonSpike(`${req.twist ?? ''} ${st.lesson!.brief}`) })
}
// ponytail: reads "spike(multiplier=2, seconds=20)" or "spike(5, 60)" from the lesson text; add a spike field to lessons if the wording drifts.
export function lessonSpike(text: string) {
  const m = text.match(/spike\((?:multiplier=)?([\d.]+),\s*(?:seconds=)?([\d.]+)\)/)
  return m ? { multiplier: Number(m[1]), seconds: Number(m[2]) } : SPIKE
}
/** "▶ Run load test": the variant's traffic, from a clean sim. */
export function runLoadTest() {
  setLessonTraffic()
  useSim.getState().reset()
  useSim.getState().play()
}

/** Switch variant: park this one's notes and step, bring back the other's (fresh the first time), open its design. */
export function setVariant(variantId: string) {
  const { lesson, progress: p } = useLesson.getState()
  if (lesson && variantId !== p.variantId) {
    const other = { ...p.other, [p.variantId]: { notes: p.notes, step: p.step } }
    const next = other[variantId] ?? { notes: {}, step: 0 }
    update(() => ({ variantId, custom: null, notes: next.notes, step: next.step, other }), true)
    openDesign(lesson, variantId)
    useSim.getState().pause() // the last run's numbers belong to the other variant's design
    useSim.getState().reset()
  } else update(() => ({ variantId, custom: null }), true)
  setLessonTraffic()
}
/** Merge changed requirements over earlier ones (one level deep), then point traffic at them. */
export function setCustom(c: Custom) {
  update((p) => ({ custom: {
    requirements: c.requirements ?? p.custom?.requirements,
    traffic: { ...p.custom?.traffic, ...c.traffic }, success: { ...p.custom?.success, ...c.success },
  } }), true)
  setLessonTraffic()
}
export const goStep = (step: number) => update(() => ({ step }))
export const setNote = (key: NoteKey, text: string) => update((p) => ({ notes: { ...p.notes, [key]: text } }))
/** Replace all notes (loaded from solutions/<lesson>.md). */
export const setNotes = (notes: Progress['notes']) => update(() => ({ notes }))
export const showHint = (level: number) => update((p) => ({ hints: Math.max(p.hints, level) }))

// Save progress whenever it changes.
useLesson.subscribe((s, prev) => {
  if (s.lesson && s.progress !== prev.progress) save(progressKey(s.lesson.id), s.progress)
})

// Every sim tick: are all checks green, at the required traffic? Count how long; pass at HOLD_S.
useSim.subscribe((sim, prev) => {
  const st = useLesson.getState()
  if (!st.lesson || sim.sim === prev.sim) return
  const req = active(st)
  const atTraffic = Object.entries(simTraffic(req.traffic)).every(([k, v]) => sim[k as keyof typeof sim] === v)
    && sim.sim.t >= sim.spikeUntil
  const ok = atTraffic && sim.sim.global.offered > 0 && checks(sim.sim, req.success).every((c) => c.ok)
  const heldS = ok ? st.heldS + TICK_S : 0
  const key = passKey(st.progress)
  if (heldS >= HOLD_S && !st.progress.passed.includes(key)) {
    useLesson.setState({ heldS, progress: { ...st.progress, passed: [...st.progress.passed, key] } })
  } else if (heldS !== st.heldS) {
    useLesson.setState({ heldS })
  }
})

export const isPassed = (s: State) => s.progress.passed.includes(passKey(s.progress))

/** ✓ in the lesson menu: passed any variant (a lesson) or wrote a verdict (a compare lesson), in this browser. */
export function isDone(l: Lesson | CompareLesson) {
  if (l.mode !== 'compare') return load<{ passed?: string[] }>(`sysdesign.progress.${l.id}`, {}).passed?.length ? true : false
  try { return !!localStorage.getItem(`sysdesign.verdict.${l.id}`)?.trim() } catch { return false }
}
