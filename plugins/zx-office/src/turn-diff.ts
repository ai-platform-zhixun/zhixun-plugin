// Return UTF-16 offsets for ProseMirror. Keep amounts, words and emoji intact.
const zxWords = new Intl.Segmenter('zh-CN', { granularity: 'word' })
type ZxEdit = { from: number; to: number; text: string }

export function zxTextEdits(before: string, after: string): ZxEdit[] {
  if (before === after) return []
  const a = Array.from(zxWords.segment(before))
  const b = Array.from(zxWords.segment(after))
  let start = 0, endA = a.length, endB = b.length
  while (start < endA && start < endB && a[start].segment === b[start].segment) start++
  while (endA > start && endB > start && a[endA-1].segment === b[endB-1].segment) {
    endA--
    endB--
  }
  const changes: ZxEdit[] = []
  let i = start, j = start
  const emit = (x: number, y: number) => {
    if (x === i && y === j) return
    changes.push({
      from: a[i]?.index ?? before.length, to: a[x]?.index ?? before.length,
      text: after.slice(b[j]?.index ?? after.length, b[y]?.index ?? after.length),
    })
  }
  // Bound the LCS table on long rewrites. The common prefix/suffix stay untouched.
  const width = endB - start + 1
  const size = width * (endA - start + 1)
  if (size <= 500_000 && i < endA && j < endB) {
    const lengths = new Uint16Array(size)
    const offset = (x: number, y: number) => (x - start) * width + y - start
    for (let x = endA - 1; x >= start; x--) {
      for (let y = endB - 1; y >= start; y--) {
        const p = offset(x, y)
        lengths[p] = a[x].segment === b[y].segment
          ? lengths[p + width + 1] + 1 : Math.max(lengths[p + width], lengths[p + 1])
      }
    }
    let x = i, y = j
    while (x < endA && y < endB) {
      if (a[x].segment === b[y].segment) {
        emit(x, y)
        i = ++x
        j = ++y
      } else if (lengths[offset(x+1,y)] >= lengths[offset(x,y+1)]) x++
      else y++
    }
  }
  emit(endA, endB)
  return changes
}
