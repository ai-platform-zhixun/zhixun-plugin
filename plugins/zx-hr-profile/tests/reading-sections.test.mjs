import test from 'node:test'
import assert from 'node:assert/strict'
import { readingSections, normalizeReading } from '../src/reading-sections.ts'

const sample = {
  title: '总结：现有班次可暂时保留。',
  analysis: '【知悉】工作日增加。\n日均接近，可能无需加班。',
  advice: '关注　建议维持原排班。\n若待办积压再支援。',
}
test('两种视角的解读统一为三个自然段，也能读取旧版换行和标签',()=>{
  assert.deepEqual(readingSections(sample),[
    ['总结','现有班次可暂时保留。'],
    ['知悉','工作日增加。日均接近，可能无需加班。'],
    ['关注','建议维持原排班。若待办积压再支援。'],
  ])
  assert.equal(normalizeReading({...sample,title:'关注点在交接时间。'}).title,'关注点在交接时间。')
})
test('缺段、重复段或跨段混写要重试，知识段不能只有登记数字',()=>{
  for (const patch of [{analysis:' '},{title:'总结：'},{advice:'建议维持原班。\n知悉：其余待查。'},{analysis:'在岗8人。'},{title:'建议暂缓。',advice:'建议暂缓。'}])
    assert.throws(()=>normalizeReading({...sample,...patch},true),/format/)
})

test('实际解读组件只渲染三段，不追加旧标题、积累、问题或额外建议',async()=>{
  const {build}=await import('esbuild')
  const {createRequire}=await import('node:module')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const {outputFiles}=await build({entryPoints:['src/ReadingBody.tsx'],format:'cjs',platform:'node',
    bundle:true,external:['react'],jsx:'automatic',write:false})
  const mod={exports:{}}
  new Function('module','require',outputFiles[0].text)(mod,createRequire(import.meta.url))
  const result={...sample,strength:{text:'旧积累'},development:{text:'旧问题'}}
  const html=renderToStaticMarkup(createElement(mod.exports.ReadingBody,{result}))
  assert.deepEqual(Array.from(html.matchAll(/<p data-section="([^"]+)">/g),m=>m[1]),['总结','知悉','关注'])
  assert.equal((html.match(/<p\b/g)||[]).length,3)
  assert.doesNotMatch(html,/旧积累|旧问题|<h2|<br|\n/)
})
