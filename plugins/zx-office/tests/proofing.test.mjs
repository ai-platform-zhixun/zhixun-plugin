import test from 'node:test'
import assert from 'node:assert/strict'
import {withProofing} from '../scripts/proofing.mjs'

// Exercise the pinned parser boundaries with a synthetic item reader.
test('Chinese proofreading distinguishes malformed replies from a clean check',()=>{
  const grammar=`// Report grammar problems only: agreement
// Do not report spelling mistakes, style or matters of taste.
function parse(content) {
  const open = content.indexOf('[')
  const close = content.lastIndexOf(']')
  if (open === -1 || close < open) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(content.slice(open, close + 1))
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const out = []
  for (const { quote, suggestions } of parsed) {
    if (!quote) continue
    out.push({
      quote,
      suggestions,
    })
  }
  return out
}`
  const result=withProofing('/apps/docs/src/renderer/ai/zx-grammar.ts',grammar,(source,a,b)=>source.replace(a,b))
  assert.match(result,/错别字/)
  assert.doesNotMatch(result,/Do not report spelling mistakes/)
  const parse=Function(result+';return parse')()
  assert.deepEqual(parse('[]'),[])
  assert.throws(()=>parse(''))
  assert.throws(()=>parse('[{}]'))
  assert.throws(()=>parse('[{"quote":]'))
  assert.equal(parse('[{"quote":"部们","suggestions":["部门"]}]')[0].suggestions[0],'部门')
})
