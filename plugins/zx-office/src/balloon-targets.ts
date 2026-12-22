// Each side must have exactly one adjacent counterpart. Revisions from another
// file, another turn, a move, or an overlapping edit cannot supply that link.
type ZxSpan = {
  from: number; to: number; kind: string; author: string; zxTurn?: string
  date?: string; story?: unknown; overlapped?: boolean; moveId?: string
}

export function zxReplacements<T extends ZxSpan>(ranges: readonly T[], safe: (r: T) => boolean) {
  const before = new Map<number,T[]>()
  const after = new Map<number,T[]>()
  const links = new Map<T,T>()
  for (const r of ranges) {
    if (!r.zxTurn || r.story || r.moveId || r.overlapped || r.from >= r.to ||
        (r.kind !== 'ins' && r.kind !== 'del')) continue
    before.set(r.to, [...before.get(r.to) ?? [], r])
    after.set(r.from, [...after.get(r.from) ?? [], r])
  }
  const neighbors = (r: T) => [...before.get(r.from) ?? [], ...after.get(r.to) ?? []]
    .filter(s => s.kind !== r.kind && s.zxTurn === r.zxTurn && s.author === r.author && s.date === r.date)
  for (const group of after.values()) for (const r of group) {
    if (r.kind !== 'del') continue
    const matches = neighbors(r)
    const other = matches[0]
    if (matches.length === 1 && neighbors(other).length === 1 && safe(r) && safe(other))
      links.set(r,other)
  }
  return links
}
