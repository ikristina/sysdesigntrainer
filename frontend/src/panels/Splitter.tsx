// Drag handle between two columns. Resizes the column on its `side` by setting --left-w / --right-w
// on <html>, so the width survives the column being swapped (palette ↔ lesson, metrics ↔ notes).
// Remembered per browser, like the terminal height.
import type { PointerEvent } from 'react'
import { load, save } from '../storage'

const clamp = (w: number) => Math.round(Math.min(Math.max(w, 180), window.innerWidth * 0.5))
const apply = (side: 'left' | 'right', w: number) => document.documentElement.style.setProperty(`--${side}-w`, `${w}px`)
for (const side of ['left', 'right'] as const) {
  const w = load<number | null>(`${side}-width`, null)
  if (w) apply(side, clamp(w))
}

export function Splitter({ side }: { side: 'left' | 'right' }) {
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    const panel = side === 'left' ? el.previousElementSibling : el.nextElementSibling
    if (!panel) return
    el.setPointerCapture(e.pointerId) // keeps the drag going over the terminal iframe
    const startX = e.clientX, startW = panel.getBoundingClientRect().width
    const width = (x: number) => clamp(startW + (side === 'left' ? x - startX : startX - x))
    el.onpointermove = (m) => apply(side, width(m.clientX))
    el.onpointerup = (u) => { el.onpointermove = el.onpointerup = null; save(`${side}-width`, width(u.clientX)) }
  }
  return <div className="splitter" onPointerDown={drag} role="separator" aria-orientation="vertical" title="Drag to resize" />
}
