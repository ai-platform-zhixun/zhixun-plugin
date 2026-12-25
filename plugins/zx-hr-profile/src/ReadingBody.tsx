import { readingSections, isNoAction } from './reading-sections'
import type { Result } from './generation'
import { InsightNumbers } from './InsightText'

export function ReadingBody({ result }: { result: Pick<Result, 'title' | 'analysis' | 'advice'> }) {
  return <Paragraphs lines={readingSections(result).filter(([label, text]) => label !== '关注' || !isNoAction(text))} />
}

export function BriefBody({ result, emphasizeAttention }: {
  result: Pick<Result, 'title' | 'analysis' | 'advice'>
  emphasizeAttention?: boolean
}) {
  const lines = [
    ['总结', result.title],
    ['知悉', result.analysis],
  ]
  if (result.advice) lines.push(['关注', result.advice])
  return <Paragraphs lines={lines} emphasizeAttention={emphasizeAttention} />
}

function Paragraphs({ lines, emphasizeAttention }: {
  lines: readonly (readonly string[])[]
  emphasizeAttention?: boolean
}) {
  return (
    <div className="hr-reading-body" aria-label="画像解读">
      {lines.map(([label, text]) => {
        const attention = emphasizeAttention && label === '关注'
        return (
          <p key={label} data-section={label} className={attention ? 'hr-insight-attention' : undefined}>
            <b>{label}</b>　{attention ? <InsightNumbers text={text} /> : text}
          </p>
        )
      })}
    </div>
  )
}
