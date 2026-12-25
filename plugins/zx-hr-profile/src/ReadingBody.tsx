import { readingSections } from './reading-sections'
import type { Result } from './generation'

export function ReadingBody({ result }: { result: Pick<Result, 'title' | 'analysis' | 'advice'> }) {
  return (
    <div className="hr-reading-body" aria-label="画像解读">
      {readingSections(result).map(([label, text]) => (
        <p key={label} data-section={label}><b>{label}</b>　{text}</p>
      ))}
    </div>
  )
}
