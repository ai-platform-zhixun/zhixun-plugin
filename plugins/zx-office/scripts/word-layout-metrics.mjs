// Keep the upstream tree frozen. Generate this conservative repertoire once at
// build time. This is a legacy charset heuristic, not a complete font cmap.
function hanRange(encoding, start, end, low, high) {
  const decoder = new TextDecoder(encoding)
  const set = new Set()
  for (let lead=start;lead<=end;lead++) {
    for (let trail=low;trail<=high;trail++) {
      const ch=decoder.decode(Uint8Array.of(lead,trail))
      if (/^[\u4e00-\u9fff]$/u.test(ch)) set.add(ch)
    }
  }
  return set
}
const japanese = hanRange('shift_jis',0x81,0xfc,0x40,0xfc)
const chinese = hanRange('gb18030',0xb0,0xf7,0xa1,0xfe)
const zxChineseGap = new RegExp('['+[...chinese].filter(ch=>!japanese.has(ch)).join('')+']')

export function zxChineseLift(face,text,rule) {
  if (!face || (rule && rule!=='auto')) return false
  return /^(?:ＭＳ 明朝|MS Mincho)$/i.test(face) && zxChineseGap.test(text)
}

// The engine draws integer-width borders. Blink snaps them to device pixels.
// Keep the fallback equivalent to KW for print hosts without a DOM.
const zxMaxBorder = 16
export function zxBorderDelta(trueWidth,drawn) {
  if (!drawn) return '0px'
  if (drawn>zxMaxBorder) return (trueWidth-drawn).toFixed(3)+'px'
  return 'calc('+Number(trueWidth.toFixed(6))+'px - var(--zx-border-'+drawn+','+drawn+'px))'
}

export function zxMeasureBorders(doc,computed) {
  const box=doc.createElement('div')
  box.style.cssText='position:fixed;visibility:hidden;pointer-events:none;contain:strict;width:0;height:0'
  const probes=[]
  for (let i=1;i<=zxMaxBorder;i++) {
    const el=doc.createElement('div')
    el.style.borderTop=i+'px solid transparent'
    probes.push(el)
    box.append(el)
  }
  doc.documentElement.append(box)
  try {
    const widths=probes.map(el=>computed(el).borderTopWidth)
    widths.forEach((width,i)=>{
      doc.documentElement.style.setProperty('--zx-border-'+(i+1),parseFloat(width)>0 ? width : (i+1)+'px')
    })
  } finally {
    box.remove()
  }
}

const measure = String.raw`
const zxMaxBorder = ${zxMaxBorder}
${zxMeasureBorders}
let zxMeasuredScale = 0
function zxRefreshBorders() {
  const scale = window.devicePixelRatio || 1
  if (zxMeasuredScale === scale) return false
  zxMeasureBorders(document, el => window.getComputedStyle(el))
  zxMeasuredScale = scale
  return true
}
if (typeof window !== 'undefined') zxRefreshBorders()
`

const lift = String.raw`
import { openDocumentText as zxOpenText } from '../text-layout/open-document'
import { yaheiLineFactor as zxYahei } from '../text-layout/font-rules'
const zxChineseGap = ${zxChineseGap}
const zxMaxBorder = ${zxMaxBorder}
${zxChineseLift}
${zxBorderDelta}
// Preserve local font and spacing overrides. The CJK factor is consumed by
// KW's existing mixed Latin/CJK decorations and paragraph line expressions.
function zxFallbackStyle(node: PmNode, eaOf: EaFamilyOf) {
  const face = eaOf(node.attrs.styleId) ?? zxOpenText().bodyEa
  if (!zxChineseLift(face,node.textContent,node.attrs.lineRule)) return ''
  const overridden=node.content.content.some(child=>{
    const a=child.marks.find(m=>m.type.name==='docTextStyle')?.attrs
    if (!a || a.eaSlotEmpty) return false
    return a.eastAsiaFont || (a.font && isEaLayoutFace(a.font))
  })
  return overridden ? '' : ';--doc-line-factor-cjk:'+zxYahei()
}
`

// KW computes trailing paragraph space from the last child box. A ProseMirror
// column handle follows the text and spans the *filled* row. Including it feeds
// pagination's own added height back into the next natural measurement. Keep
// original indices (including empty paragraphs) and never mutate editor DOM.
export function zxCellChildren(children) {
  let end=children.length
  while (end>0 && children[end-1].classList.contains('column-resize-handle')) end--
  return end===children.length ? children : Array.prototype.slice.call(children,0,end)
}

export function withWordLayoutMetrics(file,source,replace) {
  if (file.endsWith('/apps/docs/src/renderer/pagination-slices.ts')) {
    // Do not spend the final-row rounding allowance to *start* a split.
    // Its first line plus the border must fit under KW's usual 0.01px test.
    return replace(source,'+ pad <= avail + 0.5) fit = i + 1',
      '+ pad <= avail + (i === 0 && !last ? 0.01 : 0.5)) fit = i + 1')
  }
  if (file.endsWith('/apps/docs/src/renderer/pagination-lines.ts')) {
    const hook='const childBox = Array.from(cell.children, (ch): [number, number] => {'
    return replace(source,hook,hook.replace('cell.children','zxCellChildren(cell.children)'))+
      '\n'+zxCellChildren.toString()+'\n'
  }
  if (file.endsWith('/apps/docs/src/renderer/text-layout/open-document.ts')) {
    source=replace(source,'  bodyEaSlot: string | null','  bodyEa?: string | null\n  bodyEaSlot: string | null')
    return replace(source,'        bodyEaSlot: ctx.bodyEaSlot','        bodyEa: ctx.bodyEa ?? null,\n        bodyEaSlot: ctx.bodyEaSlot')
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/extensions.ts')) {
    source=replace(source,'function pushLineFactorDecos(',lift+'\nfunction pushLineFactorDecos(')
    source=replace(source,'        style: cached.style,','        style: cached.style + zxFallbackStyle(node, eaOf),')
    for(const arg of ['b','b.top','b.bottom','b.insideH']){
      source=replace(source,'borderSnapDeltaPx('+arg+').toFixed(3)}px',
        'zxBorderDelta(borderTruePx('+arg+'),borderDrawnPx('+arg+'))}')
    }
  }
  if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
    // The previous font's minimum heights survive on the DOM as row fills.
    // Drop only transient decorations before remeasuring settled text.
    const ready='      if (!reprobeHf && !metricsSettled) return'
    source=replace(source,ready,ready+`
      if (!editor.isDestroyed && editor.view.dom.querySelector('tr[data-split-extra]')) {
        setRowFills(editor.view, [])
        rowFillSig = ''
        lastOut = null
      }`)
    const hook="    document.fonts.addEventListener('loadingdone', onLoadingDone)"
    source=replace(source,hook,hook+`
    const zxOnScale = () => {
      if (zxRefreshBorders()) onFontsChanged(true)
    }
    window.addEventListener('resize', zxOnScale)`)
    const off="      document.fonts.removeEventListener('loadingdone', onLoadingDone)"
    return measure+replace(source,off,off+"\n      window.removeEventListener('resize', zxOnScale)")
  }
  return source
}
