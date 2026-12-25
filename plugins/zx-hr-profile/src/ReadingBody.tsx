import { readingSections, isNoAction } from './reading-sections'
import type { Result } from './generation'

export function ReadingBody({ result }: { result: Pick<Result, 'title' | 'analysis' | 'advice'> }) {
  return <Paragraphs lines={readingSections(result).filter(([label, text]) => label !== '关注' || !isNoAction(text))} />
}

export function BriefBody({ result }: { result: Pick<Result, 'title' | 'analysis' | 'advice'> }) {
  const lines = [
    ['总结', result.title],
    ['知悉', result.analysis],
  ]
  if (result.advice) lines.push(['关注', result.advice])
  return <Paragraphs lines={lines} />
}

function Paragraphs({ lines }: { lines: readonly (readonly string[])[] }) {
  return (
    <div className="hr-reading-body" aria-label="画像解读">
      {lines.map(([label, text]) => (
        <p key={label} data-section={label}>
          <b>{label}</b>　{text}
        </p>
      ))}
    </div>
  )
}
