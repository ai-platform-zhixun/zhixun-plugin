// Stable lookup key for this fixed demo cohort. Build-time checks reject collisions.
export function staffKey(code: string) {
  let h = 2166136261
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

export const combinations = 8 * 8 * 8 * 4 * 4
export function staffStyles(rows: [string, number, number][], photos: Record<string, string>) {
  const keys = new Set<number>()
  const assigned = new Set<number>()
  const result: Record<number, number> = {}
  const missing = new Set(Object.keys(photos))
  for (const [code, cut, shade] of rows.slice().sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1)) {
    if (typeof code !== 'string' || !/^[\p{L}\p{N}_-]{1,64}$/u.test(code) ||
        ![0,1].includes(cut) || ![0,1].includes(shade)) throw Error('Invalid staff style input')
    const key = staffKey(code)
    if (keys.has(key)) throw Error('Duplicate staff key')
    keys.add(key)
    if (missing.delete(code)) continue
    const group = (cut + 2 * shade) * combinations
    let index = key % combinations
    for (let n = 0; assigned.has(group + index); n++) {
      if (n >= combinations) throw Error('No available illustration')
      index = (index + 997) % combinations
    }
    result[key] = group + index
    assigned.add(group + index)
  }
  if (missing.size) throw Error('Staff photo outside the selected roster')
  return result
}
