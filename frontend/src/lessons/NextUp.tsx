// "Next up" after a lesson is passed or a compare run finishes: related lessons by shared topics.
import { related, type CompareLesson, type Lesson } from './content'
import { isDone } from './lessonStore'

export function NextUp({ lesson }: { lesson: Lesson | CompareLesson }) {
  const next = related(lesson, isDone)
  if (!next.length) return null
  return (
    <div className="stack">
      <div className="caps">Next up</div>
      {next.map((l) => (
        <a key={l.id} href={`#/${l.mode === 'compare' ? 'compare' : 'lesson'}/${l.id}`}>
          {l.title}{l.mode === 'compare' ? ' (compare)' : ''}
          <span className="muted"> · {l.topics.filter((t) => lesson.topics.includes(t)).join(', ')}</span>
        </a>
      ))}
    </div>
  )
}
