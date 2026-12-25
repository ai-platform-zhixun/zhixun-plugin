// A lookup key for the fixed local cohort only. It does not grant access.
export function staffKey(code: string) {
  let h = 2166136261
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619)
  return h >>> 0
}

export function staffStyles(rows: [string, number][], photos: Record<string, string>) {
  const result: Record<number, 0 | 1> = {}
  const missing = new Set(Object.keys(photos))
  for (const [code, group] of rows) {
    if (typeof code !== 'string' || !/^[\p{L}\p{N}_-]{1,64}$/u.test(code) ||
        (group !== 0 && group !== 1)) throw Error('Invalid staff style input')
    const key = staffKey(code)
    if (result[key] !== undefined) throw Error('Duplicate staff key')
    result[key] = group
    missing.delete(code)
  }
  if (missing.size) throw Error('Staff photo outside the selected roster')
  return result
}
