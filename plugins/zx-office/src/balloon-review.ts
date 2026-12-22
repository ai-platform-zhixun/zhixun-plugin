// Appended to App.tsx so the overlay and the native reviewing pane use the
// same immutable revision objects, permission checks and undo boundaries.
import type { RevItem as ZxBalloon } from './editor/margin-annotations'
import type { Node as ZxPaper } from '@tiptap/pm/model'

type ZxDecision = 'accept' | 'reject'
type ZxAction = (action: ZxDecision) => void
const zxBalloonActions = new WeakMap<HTMLElement, ZxAction>()
const zxBalloonIndex = cachedByDoc((doc) => {
  const ranges = revisionsOfDoc(doc)
  const pairs = zxReplacements(ranges, r => {
    if (!doc.resolve(r.from).sameParent(doc.resolve(r.to))) return false
    let safe = true
    doc.nodesBetween(r.from, r.to, node => {
      if ((node.isInline && !node.isText) || node.attrs.blockRevision || node.attrs.pPrChange ||
          node.marks.some(m => ['comment','rprChange'].includes(m.type.name))) safe = false
      return safe
    })
    return safe
  })
  const keys = new Map<string, RevisionRange | null>()
  for (const r of ranges) {
    const kind = balloonKindOf(r.kind)
    if (!kind || r.story) continue
    // Paragraph formatting anchors at the first inline position. Do not
    // guess which of several property changes at that anchor was intended.
    const paragraph = ['pPrChange','numberingChange','sectPrChange'].includes(r.kind)
    if (!paragraph && !['del','moveFrom','rPrChange'].includes(r.kind)) continue
    const key = [kind, paragraph ? r.from+1 : r.from, paragraph ? r.from+1 : r.to,r.author].join('/')
    keys.set(key, keys.has(key) ? null : r)
  }
  return (item: ZxBalloon) => {
    const target = keys.get([item.kind,item.from,item.to,item.author].join('/'))
    if (!target) return
    return { target, insertion: pairs.get(target) }
  }
})

function zxDecorateBalloon(bubble: HTMLElement, item: ZxBalloon, snapshot: ZxPaper,
  jump: (r: RevisionRange) => void, decide: (items: RevisionRange[], action: ZxDecision) => void) {
  const match = zxBalloonIndex(snapshot)(item)
  if (!match) return
  const {target, insertion} = match
  const head = bubble.querySelector<HTMLElement>('.rev-bubble-head')!
  const when = head.querySelector<HTMLElement>('.rev-bubble-when')!
  const author = head.querySelector<HTMLElement>('.rev-bubble-author')!
  author.title = author.textContent || ''
  if (insertion) {
    bubble.dataset.zxInsert = String(insertion.from)
    bubble.querySelector('.rev-bubble-label')!.textContent = '替换：'
    const next = document.createElement('span')
    next.className = 'zx-balloon-new'
    const text = snapshot.textBetween(insertion.from, insertion.to)
    next.textContent = text.length > 220 ? text.slice(0,220) + '…' : text
    const old = bubble.querySelector('.rev-bubble-text')!
    old.after(' → ',next)
  }
  const action: ZxAction = mode => decide(insertion ? [target, insertion] : [target], mode)
  zxBalloonActions.set(bubble, action)
  bubble.classList.add('zx-actionable')
  bubble.tabIndex = 0
  bubble.setAttribute('role','group')
  bubble.setAttribute('aria-label', author.title + '的' + (insertion ? '替换' : item.kind === 'fmt' ? '格式修订' : '删除修订'))
  const controls = document.createElement('span')
  controls.className = 'zx-balloon-controls'
  for (const mode of ['accept','reject'] as const) {
    const button = document.createElement('button')
    button.type = 'button'
    const label = mode === 'accept' ? '接受' : '拒绝'
    const title = label + (insertion ? '替换' : item.kind === 'fmt' ? '格式修订' : item.moved ? '移动' : '删除')
    button.title = title
    button.setAttribute('aria-label',title)
    const icon = document.createElement('span')
    icon.setAttribute('aria-hidden','true')
    icon.textContent = mode === 'accept' ? '✓' : '×'
    const caption = document.createElement('span')
    caption.className = 'zx-balloon-caption'
    caption.textContent = label
    button.append(icon, caption)
    button.addEventListener('mousedown',e => e.preventDefault())
    button.addEventListener('click',e => { e.stopPropagation(); action(mode) })
    controls.appendChild(button)
  }
  when.after(controls)
  bubble.addEventListener('click', () => jump(target))
  bubble.addEventListener('keydown', e => {
    if (e.target !== bubble || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    jump(target)
  })
}
