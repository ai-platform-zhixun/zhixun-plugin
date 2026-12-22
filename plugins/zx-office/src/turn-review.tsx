// Appended to the pinned ReviewingPane module, alongside its native ReviewRow.
import { useState as useZxState, useId as useZxId, type ReactNode as ZxChild } from 'react'
import type { Node as ZxDoc } from '@tiptap/pm/model'

type ZxReview = (ranges: RevisionRange[], action: 'accept' | 'reject') => void

function useZxWriting() {
  const root = document.documentElement
  const [busy, setBusy] = useZxState(() => root.hasAttribute('data-zx-writing'))
  useEffect(() => {
    const update = () => setBusy(root.hasAttribute('data-zx-writing'))
    const observer = new MutationObserver(update)
    observer.observe(root, { attributes: true, attributeFilter: ['data-zx-writing'] })
    update()
    return () => observer.disconnect()
  }, [root])
  return busy
}

type ZxListProps = {
  entries: ReviewEntry[]
  activeIndex: number
  doc: ZxDoc | null
  disabled: boolean
  decide: ZxReview
  select: (r: RevisionRange) => void
  row: (e: ReviewEntry) => ZxChild
}

// Only the explicit token of a body edit links rows. Imported revisions,
// moves, formatting and other stories stay at their native granularity.
function ZxReviewList(props: ZxListProps) {
  const turns = new Map<string, ReviewEntry[]>()
  const order: (string | ReviewEntry)[] = []
  for (const e of props.entries) {
    const r = e.rev
    if (!r.zxTurn || r.story || (r.kind !== 'ins' && r.kind !== 'del')) {
      order.push(e)
      continue
    }
    if (!turns.has(r.zxTurn)) {
      turns.set(r.zxTurn, [])
      order.push(r.zxTurn)
    }
    turns.get(r.zxTurn)!.push(e)
  }
  return <>{order.map(item => typeof item === 'string'
    ? <ZxTurnRows key={item} {...props} entries={turns.get(item)!} />
    : props.row(item))}</>
}

function ZxTurnRows({ entries, activeIndex, doc, disabled, decide, select, row }: ZxListProps) {
  const [expanded, setExpanded] = useZxState(false)
  const id = useZxId()
  const ranges = entries.map(e => e.rev)
  const first = ranges[0]
  const active = entries.some(e => e.index === activeIndex)
  const added = ranges.filter(r => r.kind === 'ins')
  const removed = ranges.length - added.length
  const summary = [added.length && '插入 ' + added.length + ' 处',
    removed && '删除 ' + removed + ' 处'].filter(Boolean).join(' · ')
  const pair = ranges.length === 2 && removed === 1 && first.to === ranges[1].from
  const preview = pair
    ? entries.find(e => e.rev.kind === 'del')!.excerpt + ' → ' + entries.find(e => e.rev.kind === 'ins')!.excerpt
    : entries[0].excerpt
  const conflict = ranges.some(r => {
    if (r.overlapped) return true
    let protectedText = false
    doc?.nodesBetween(r.from, r.to, node => {
      if (node.marks.some(m => m.type.name === 'comment' || m.type.name === 'rprChange'))
        protectedText = true
    })
    return protectedText
  })
  return <section className="zx-turn-group" data-current={active}>
    <button type="button" className="zx-turn-toggle" aria-expanded={expanded} aria-controls={id}
      data-rev-index={active && !expanded ? activeIndex : undefined}
      onClick={() => {
        setExpanded(!expanded)
        if (!expanded && doc) select(first)
      }}>
      <span className="zx-turn-heading">
        <span aria-hidden="true" className="zx-caret" />
        <strong style={{color:inkVar(entries[0].inkIndex)}}>{first.author}</strong>
        <span>{summary}</span>
        {first.date && <time title={absoluteDate(first.date)}>{revWhen(first.date)}</time>}
      </span>
      {preview && <span className="zx-excerpt" title={preview}>{preview}</span>}
    </button>
    {conflict ? <div className="zx-turn-note">含重叠修订或批注，请展开逐条处理。</div> :
      <div className="zx-turn-controls" onMouseDown={e => { if (e.button === 0) e.preventDefault() }}>
        <button type="button" disabled={!doc || disabled} onClick={() => decide(ranges,'accept')}>接受本轮</button>
        <button type="button" disabled={!doc || disabled} onClick={() => decide(ranges,'reject')}>拒绝本轮</button>
      </div>}
    <div id={id} hidden={!expanded} className="zx-turn-rows">{expanded && entries.map(row)}</div>
  </section>
}
