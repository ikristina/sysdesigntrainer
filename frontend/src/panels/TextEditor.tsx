// A notes textarea with ⤢: opens a big editor with a markdown preview (same subset as the study notes).
import { useRef } from 'react'
import { renderNote } from '../notes/notes'

type Props = { label: string; value: string; onChange: (v: string) => void; rows: number; placeholder?: string }

export function TextEditor({ label, value, onChange, rows, placeholder }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <div className="text-editor">
      <textarea className="lesson__notes" rows={rows} value={value} aria-label={label} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="text-editor__open" onClick={() => dialog.current?.showModal()} title="Open the big editor" aria-label={`Expand ${label}`}>⤢</button>
      <dialog ref={dialog} className="text-editor__dialog" aria-label={label} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <div className="field__row"><b>{label}</b><button type="button" className="btn sk" onClick={() => dialog.current?.close()}>Done</button></div>
        <div className="text-editor__panes">
          <textarea className="lesson__notes" value={value} aria-label={label} placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)} />
          <div className="note__body text-editor__preview">{value.trim() ? renderNote(value) : <p className="muted">Preview. Markdown: **bold**, `code`, "- " lists, | tables |.</p>}</div>
        </div>
      </dialog>
    </div>
  )
}
