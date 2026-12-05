import { expect, it, vi } from 'vitest'
import { useSim } from '../simStore'
import { goStep, setNote, setVariant, startLesson, stopLesson, useLesson } from './lessonStore'

const mem = new Map<string, string>() // the lesson saves progress and designs to localStorage
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })

it('each variant keeps its own notes and step', () => {
  startLesson('mcp-lambda')
  setVariant('runaway-agent')
  setNote('twist', 'back off with jitter')
  goStep(5)
  setVariant('slow-endpoint')
  expect(useLesson.getState().progress).toMatchObject({ variantId: 'slow-endpoint', notes: {}, step: 0 })
  setNote('twist', 'reserve concurrency')
  setVariant('runaway-agent')
  expect(useLesson.getState().progress).toMatchObject({ notes: { twist: 'back off with jitter' }, step: 5 })
  setVariant('slow-endpoint')
  expect(useLesson.getState().progress.notes).toEqual({ twist: 'reserve concurrency' })
  expect([...mem.keys()].filter((k) => k.startsWith('sysdesign.lesson.')).sort()) // one design per variant
    .toEqual(['sysdesign.lesson.mcp-lambda.runaway-agent', 'sysdesign.lesson.mcp-lambda.slow-endpoint'])
})

it('switching variant stops the sim and clears the last run', () => {
  startLesson('mcp-lambda')
  setVariant('runaway-agent')
  useSim.getState().tick()
  expect(useSim.getState().sim.t).toBeGreaterThan(0)
  setVariant('slow-endpoint')
  expect(useSim.getState()).toMatchObject({ running: false, sim: { t: 0 } })
})

it("the Spike button follows the lesson's spike", () => {
  startLesson('rate-limiter')
  setVariant('real-growth')
  expect(useSim.getState().spikePreset).toEqual({ multiplier: 2, seconds: 20 })
  startLesson('retry-storm') // its spike is in the brief
  expect(useSim.getState().spikePreset).toEqual({ multiplier: 2, seconds: 5 })
  stopLesson()
  expect(useSim.getState().spikePreset).toEqual({ multiplier: 3, seconds: 10 })
})
