import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile,readdir} from 'node:fs/promises'
import {version} from '../scripts/version.mjs'

test('Slides review retains its actions without a credit prompt or inactive setup',async()=>{
  const dir=new URL('../runtime/native-brand-'+version+'/slides/out/renderer/assets/',import.meta.url)
  let actions=false
  for(const f of await readdir(dir)){
    if(!f.endsWith('.js'))continue
    const js=await readFile(new URL(f,dir),'utf8')
    const stale=js.match(/slides-ai-rewrite-ack|ribbonAiCreditNote|ribbonAiRewriteConfirm|ribbonSetUpShow|消耗额度/)
    assert.ok(!stale,f+' contains '+stale?.[0])
    if(js.includes('ribbonSpellCheckPrompt')&&js.includes('ribbonTranslatePrompt'))actions=true
  }
  assert.ok(actions)
})
