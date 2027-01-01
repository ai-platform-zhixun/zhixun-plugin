// Runs only during the editor's own save, after its document identity check.
// Reapply in-memory tokens to matching text marks, with matching native metadata.
import type { Node as ZxNode } from '@tiptap/pm/model'
import { Transform as ZxTransform } from '@tiptap/pm/transform'

function zxRebaseTurns(before: ZxNode, after: ZxNode) {
  const edits = new ZxTransform(after)
  if (before.content.size !== after.content.size) return after
  before.descendants((node, pos) => {
    if (!node.isText) return
    for (const old of node.marks) {
      if (!old.attrs.zxTurn || !['ins', 'del'].includes(old.type.name)) continue
      const end = pos + node.nodeSize
      if (after.textBetween(pos, end) !== node.text) continue
      after.nodesBetween(pos, end, (next, offset) => {
        if (!next.isText) return
        const mark = old.type.isInSet(next.marks)
        if (!mark || mark.attrs.author !== old.attrs.author || mark.attrs.date !== old.attrs.date) return
        // A fresh AI edit has no OOXML id until the writer assigns one.
        // Keep the in-memory mark identity for history only when all other
        // metadata matches. Existing ids and the serialized file remain intact.
        const restored=mark.type.create({ ...mark.attrs, zxTurn: old.attrs.zxTurn })
        const same=old.attrs.id==null&&mark.attrs.id!=null&&
          old.eq(mark.type.create({...restored.attrs,id:old.attrs.id}))
        edits.addMark(Math.max(pos, offset), Math.min(end, offset + next.nodeSize),
          same?old:restored)
      })
    }
  })
  return edits.doc
}

import { collectRevisions as zxReadRevisions } from './editor/revisions'

function zxRememberTurns(file: string, doc: ZxNode) {
  const spans = zxReadRevisions(doc)
    .filter(r => r.zxTurn && (r.kind === 'ins' || r.kind === 'del'))
    .map(r => [r.from, r.to, r.kind, r.zxTurn])
  void window.desktop.zxHistory({ op:'review-turns', file, spans }).catch(() => {})
}

// The main process checks both path and exact on-disk hash. Validate all
// boundaries against the parsed revisions before enabling grouped decisions.
async function zxLoadTurns(editor: NonNullable<FileActionContext['editor']>, raw: PmNode, file: string, hash: string) {
  try {
    const spans = await window.desktop.zxHistory({ op:'review-turns', file, hash })
    if (!Array.isArray(spans) || !spans.length || !hash) return raw
    const doc = editor.schema.nodeFromJSON(raw)
    const tr = new ZxTransform(doc)
    for (const [from, to, kind, turn] of spans) {
      if (from < 0 || to > doc.content.size || to <= from || !['ins','del'].includes(kind)) return raw
      let covered = 0
      doc.nodesBetween(from, to, (node, pos) => {
        if (!node.isText) return
        const mark = editor.schema.marks[kind].isInSet(node.marks)
        if (!mark || mark.attrs.author !== '智询' || mark.attrs.move) return
        const a = Math.max(pos, from)
        const b = Math.min(pos + node.nodeSize, to)
        covered += b - a
        tr.addMark(a, b, mark.type.create({ ...mark.attrs, zxTurn: turn }))
      })
      if (covered !== to - from) return raw
    }
    return tr.doc.toJSON() as PmNode
  } catch { return raw }
}
