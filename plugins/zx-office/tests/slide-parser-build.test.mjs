import test from 'node:test'
import assert from 'node:assert/strict'
import {slideParser} from '../scripts/slide-parser.mjs'

test('browser source reader contains no builder paths and imports without desktop APIs',async()=>{
  const bundle=slideParser()
  assert.ok(!/AI_Project|KnowWork-research|["'][A-Z]:[\\/]/i.test(bundle),'unexpected build path')
  const api=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'))
  assert.equal(typeof api.docxToText,'function')
  assert.equal(typeof api.pptxToText,'function')
  assert.equal(typeof api.assertZipInflatesWithinLimits,'function')
})
