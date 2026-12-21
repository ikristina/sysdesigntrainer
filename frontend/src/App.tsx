// Page layout: header (mode, traffic controls, save/load), left column | canvas (+ Claude terminal) | metrics + params.
// The left column depends on the mode: palette (sandbox), lesson panel + palette, or explainer player.
// Rendered inside <ReactFlowProvider> (see main.tsx) so it can use React Flow hooks like fitView.
import { useReactFlow } from '@xyflow/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AlertLights } from './canvas/AlertLights'
import { Canvas } from './canvas/Canvas'
import { useCompare } from './compare/compareStore'
import { CompareBar, ComparePanel, CompareTable, CompareView } from './compare/CompareView'
import { toDesign } from './design'
import { ExplainerPanel } from './explainers/ExplainerPanel'
import { usePlayer } from './explainers/player'
import { explainers, TIER_LABELS, tiers } from './lessons/content'
import { LessonPanel, StepNav, SuccessPanel } from './lessons/LessonPanel'
import { active, isDone, useLesson } from './lessons/lessonStore'
import { toggleTheme, useTheme } from './theme'
import { go, hashOf, parseHash, useMode } from './mode'
import { NotesPanel } from './notes/NotesPanel'
import { QuizPanel } from './quiz/QuizPanel'
import { setRun, useQuiz } from './quiz/quiz'
import { MetricsPanel } from './panels/MetricsPanel'
import { Palette } from './panels/Palette'
import { ParamPanel } from './panels/ParamPanel'
import { Splitter } from './panels/Splitter'
import { TerminalPanel } from './panels/TerminalPanel'
import { TrafficBar } from './panels/TrafficBar'
import { ttydUp } from './link'
import { setView, useSketch } from './sketch/sketchStore'
import { useDesign } from './store'

const SketchView = lazy(() => import('./sketch/SketchView')) // Excalidraw is large: load it on first use

export default function App() {
  const loadDesign = useDesign((s) => s.loadDesign)
  const { fitView } = useReactFlow()
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [terminal, setTerminal] = useState(false)
  const [side, setSideRaw] = useState<'notes' | 'quiz' | null>(() => (useQuiz.getState().run ? 'quiz' : null)) // swaps the right column
  // Closing the quiz (or switching to Notes) ends the run; a refresh with a run saved reopens the quiz.
  const setSide = (next: 'notes' | 'quiz' | null) => { if (side === 'quiz' && next !== 'quiz') setRun(null); setSideRaw(next) }
  useEffect(() => { ttydUp().then((up) => up && setTerminal(true)) }, []) // open it if ttyd is running
  const lessonState = useLesson()
  useCompare((s) => s.verdict.trim() !== '') // re-render the menu's ✓ when a verdict is first written
  const mode = useMode((s) => s.mode)
  const theme = useTheme((s) => s.theme)
  const explainer = mode.kind === 'explainer'
  const compare = mode.kind === 'compare'
  const step = usePlayer((s) => s.index)
  const { view, key: sketchKey } = useSketch()
  const sketch = view === 'sketch' && !explainer && !compare
  // New mode or explainer step = new graph: frame it. React Flow queues fitView until the nodes are measured.
  useEffect(() => { fitView({ padding: '10%', duration: 300 }) }, [mode, step, sketch, fitView])
  // The terminal opens after the first fit (once ttyd answers) and covers the bottom: refit to the space left.
  useEffect(() => { if (terminal) fitView({ padding: '10%', duration: 300 }) }, [terminal, fitView])

  // Download the current design as a .json file.
  const exportFile = () => {
    const { nodes, edges } = useDesign.getState()
    const blob = new Blob([JSON.stringify(toDesign(nodes, edges), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'design.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // Read a .json file picked by the user and replace the canvas with it.
  const importFile = async (file: File | undefined) => {
    if (!file) return
    try {
      loadDesign(JSON.parse(await file.text()))
      requestAnimationFrame(() => fitView()) // after React Flow has drawn the new nodes
      setError(null)
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`)
    }
    if (fileInput.current) fileInput.current.value = '' // allow re-importing the same file
  }

  return (
    <div className="app">
      <header className="header">
        <a className="logo" href="#/" title="Back to sandbox">sysdesign<span>/</span>trainer</a>
        <select className="mode-select sk" aria-label="Mode" value={hashOf(mode)} onChange={(e) => go(parseHash(e.target.value))}>
          <option value="#/">Sandbox (autosaved)</option>
          {tiers().map(({ tier, lessons: ls }) => (
            <optgroup key={tier} label={TIER_LABELS[tier]}>
              {ls.map((l) => (
                <option key={l.id} value={`#/${l.mode === 'compare' ? 'compare' : 'lesson'}/${l.id}`}>
                  {isDone(l) ? '✓ ' : ''}{l.title}{l.mode === 'compare' ? ' (compare)' : l.mode === 'targeted' ? ' (fix-it)' : ''}
                </option>
              ))}
            </optgroup>
          ))}
          <optgroup label="Compare">
            <option value="#/compare/">Two saved designs</option>
          </optgroup>
          <optgroup label="Explainers">{explainers.map((x) => <option key={x.id} value={`#/explainer/${x.id}`}>{x.title}</option>)}</optgroup>
        </select>
        {error && <span className="field__error" role="alert">{error}</span>}
        {mode.kind === 'lesson' && <StepNav />}
        {compare ? <CompareBar /> : !explainer && <TrafficBar />}
        <div className="header__actions">
          <button className="btn btn--claude sk" onClick={() => setTerminal(!terminal)} aria-pressed={terminal}>✦ Ask Claude</button>
          <button className="btn sk" onClick={toggleTheme} aria-label="Toggle dark theme" title="Light / dark theme">{theme === 'dark' ? '☀️' : '🌙'}</button>
          <button className="btn sk" onClick={() => setSide(side === 'notes' ? null : 'notes')} aria-pressed={side === 'notes'}>📓 Notes</button>
          <button className="btn sk" onClick={() => setSide(side === 'quiz' ? null : 'quiz')} aria-pressed={side === 'quiz'}>🧠 Quiz</button>
          {!compare && <button className="btn sk" onClick={exportFile}>Export JSON</button>}
          {!explainer && !compare && <button className="btn sk" onClick={() => fileInput.current?.click()}>Import JSON</button>}
          <input ref={fileInput} type="file" accept=".json,application/json" hidden
            onChange={(e) => importFile(e.target.files?.[0])} />
        </div>
      </header>
      <div className="body">
        {explainer ? <ExplainerPanel />
          : compare ? <div className="left"><ComparePanel /></div>
          : mode.kind === 'lesson' ? <div className="left"><LessonPanel /><Palette /></div>
            : <Palette />}
        <Splitter side="left" />
        <div className="center">
          {!compare && !explainer && sketchKey && <div className="view-bar">
            <div className="view-toggle sk" role="group" aria-label="Canvas view">
              <button className={view === 'sim' ? 'on' : ''} aria-pressed={view === 'sim'} onClick={() => setView('sim')}>Simulate</button>
              <button className={view === 'sketch' ? 'on' : ''} aria-pressed={view === 'sketch'} onClick={() => setView('sketch')}>Sketch</button>
            </div>
          </div>}
          {compare ? <CompareView /> : <main className="canvas">
            {sketch ? <Suspense fallback={<p className="sketch__loading muted">Loading sketch…</p>}><SketchView /></Suspense>
              : <><Canvas readOnly={explainer} /><AlertLights /></>}
          </main>}
          {terminal && <TerminalPanel onClose={() => setTerminal(false)} />}
        </div>
        <Splitter side="right" />
        {side === 'notes' ? <NotesPanel /> : side === 'quiz' ? <QuizPanel /> : <aside className="inspector">
          {compare ? <CompareTable /> : <MetricsPanel p99Target={mode.kind === 'lesson' && lessonState.lesson ? active(lessonState).success.p99_ms : undefined} />}
          {mode.kind === 'lesson' && <SuccessPanel />}
          {!explainer && !compare && <ParamPanel />}
        </aside>}
      </div>
    </div>
  )
}
