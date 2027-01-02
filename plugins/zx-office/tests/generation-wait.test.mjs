import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {protectWriting} from '../scripts/writing.mjs'
import {withHistory} from '../scripts/history.mjs'
import {withWordSessions} from '../scripts/word-sessions.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('Word assistant carries the branded wait through connection and an empty streaming response',()=>{
  const replace=(source,from,to)=>{
    assert.equal(source.split(from).length,2,from)
    return source.replace(from,()=>to)
  }
  const path='engine/apps/docs/src/renderer/ai/AiPanel.tsx'
  const panel=withWordSessions(protectWriting('/'+path,withHistory('/'+path,read(path),replace),replace),replace)
  assert.match(panel,/zxLoadingList[^\n]+<GenerationWait/)
  assert.match(panel,/!entry.text && entry.streaming \? \(\s*<span className="ai-typing-row">\s*<GenerationWait/)
  assert.match(panel,/zxIssue&&<small role="alert"/)
})
test('wait is local, interruptible, and does not add a timer to the work',()=>{
  const component=read('src/generation-wait.tsx')
  assert.match(component,/智能生成中……/)
  assert.doesNotMatch(component,/setTimeout|fetch\(|zx-hr-profile/)
  const css=read('src/generation-wait.css')
  assert.match(css,/160ms backwards/)
  assert.match(css,/prefers-reduced-motion: reduce/)
  assert.match(read('src/word-suggestion.tsx'),/<GenerationWait/)
  assert.match(read('src/word-suggestion.tsx'),/job.result\?'忽略':'停止'/)
})
