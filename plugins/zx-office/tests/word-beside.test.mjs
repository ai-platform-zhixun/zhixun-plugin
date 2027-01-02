import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {withComposer} from '../scripts/composer.mjs'

test('only embedded chat Word starts collapsed and leaves independent preferences untouched',()=>{
  const path='/engine/apps/docs/src/renderer/App.tsx'
  const app=readFileSync(new URL('..'+path,import.meta.url),'utf8')
  const source=withComposer(path,app,(s,from,to)=>{
    assert.equal(s.split(from).length,2)
    return s.replace(from,()=>to)
  })
  const initial=source.match(/const zxBeside = (.+)\r?\n\s*const \[showAi, setShowAi\] = useState\(\(\) => (.+)\)/)
  const persist=source.match(/^ +(if \(!zxBeside\) rememberAiPanelOpen\(.+\))$/m)
  assert.ok(initial && persist)
  const run=Function('window','location','aiPanelInitiallyOpen','rememberAiPanelOpen',
    'const zxBeside = '+initial[1]+';const showAi = '+initial[2]+';'+persist[1]+';return showAi')
  for(const [embedded,flag,saved] of [[true,'1',true],[true,'1',false],[false,'1',true],[true,'',true],[true,'',false]]){
    const calls=[],self={}
    self.parent=embedded?{}:self
    const side=embedded&&flag==='1'
    assert.equal(run(self,{href:'https://editor.test/docs/?zxBeside='+flag},()=>saved,(...v)=>calls.push(v)),!side&&saved)
    assert.deepEqual(calls,side?[]:[['aidocs.showAi',saved]])
  }
})
