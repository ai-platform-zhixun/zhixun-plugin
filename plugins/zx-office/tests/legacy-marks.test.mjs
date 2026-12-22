import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {test} from 'node:test'
import {version} from '../scripts/version.mjs'

const readers={
  docs:['data-redaction','redact-span'],
  sheets:['readWorkbookRedactions','redactRecoveredFromNames'],
  slides:['data-redact'],
}
for(const [app,required] of Object.entries(readers)){
  test(app+' keeps legacy marks without the create, clear or label UI',async()=>{
    const assets=new URL('../runtime/native-brand-'+version+'/'+app+'/out/renderer/assets/',import.meta.url)
    const seen=new Set()
    for(const name of await readdir(assets)){
      if(!/\.(js|css)$/.test(name))continue
      const code=await readFile(new URL(name,assets),'utf8')
      const removed=code.match(/redactMenuLabel|redactShowLabel|redactDialog(?:Desc|Scope|Placeholder)|redactNeedsSavedRow|redactEnable|hideSelectionFromAi|redact-(?:dialog-)?preview|unsetRedaction/)
      assert.ok(!removed,name+' contains '+removed?.[0])
      for(const token of required)if(code.includes(token))seen.add(token)
    }
    assert.deepEqual(seen,new Set(required))
  })
}
