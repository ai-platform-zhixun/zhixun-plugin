import { InsightLogo } from './InsightLogo'
import { useEffect, useRef, useState } from 'react'
import { generationDelay } from './insight-generation'
import type { DimensionCopy } from './dimension-insights'
import { Loading } from './Loading'
import { InsightNumbers } from './InsightText'

export function useDimensionGeneration() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'ready'>('idle')
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return {
    pending: status === 'pending',
    refreshed: status === 'ready',
    regenerate() {
      window.clearTimeout(timer.current)
      setStatus('pending')
      timer.current = window.setTimeout(() => setStatus('ready'), generationDelay.regenerate)
    },
  }
}

export function GroupInsight({ name, copy, primary = true }: {
  name: string
  copy: DimensionCopy
  primary?: boolean
}) {
  const generation = useDimensionGeneration()
  return (
    <section className={'ot-note ly-group-insight' + (primary ? ' ly-note' : '')}
      aria-label={name + ' 智询洞察'}>
      <div className="ly-group-header">
        <h4 className="ly-insight-label"><InsightLogo/>智询洞察</h4>
        <button type="button" disabled={generation.pending} onClick={generation.regenerate}
          aria-label={name + ' 重新生成智询洞察'}>重新生成</button>
      </div>
      {generation.pending ? <Loading inline /> : (
        <div className="ly-group-copy">
          <strong>{copy.title}</strong>
          <p>{copy.analysis}</p>
          {copy.advice&&<p className="hr-insight-attention"><b>关注</b>　<InsightNumbers text={copy.advice} /></p>}
          <details>
            <summary>查看依据</summary>
            <ul>{copy.evidence.map(line => <li key={line}>{line}</li>)}</ul>
          </details>
          {generation.refreshed && <small role="status">洞察已更新</small>}
        </div>
      )}
    </section>
  )
}
