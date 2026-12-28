import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'esbuild'

const code = await build({
  stdin: { contents: "export * from './src/OrgComparison'; export * from './src/OrgTopics'", resolveDir:process.cwd() },
  platform:'node', format:'cjs', bundle:true, write:false, jsx:'automatic', external:['react','react/jsx-runtime'],
})
const mod = { exports:{} }
new Function('module','require',code.outputFiles[0].text)(mod,createRequire(import.meta.url))
const { ShareRing, OrgComparison } = mod.exports
const ring = (value,total)=>renderToStaticMarkup(createElement(ShareRing,{value,total,label:'按期率'}))

test('only valid shares get a ring and rounded text never implies false completion',()=>{
  assert.match(ring(168,175),/按期率 96%/)
  assert.match(ring(0,7),/按期率 0%/)
  assert.match(ring(7,7),/按期率 100%/)
  assert.match(ring(999,1000),/按期率 99.9%/)
  for(const [n,total] of [[0,0],[7,6],[-1,2],[0,Infinity]])assert.equal(ring(n,total),'')
})

test('organization opens on direct reports, preserves zero change and omits unknown month flows',()=>{
  const child={label:'下属单位',path:[0],count:8,change:0,year:2,hires:null,exits:null,transfers:0,due:0,met:0,upcoming:2,rate:106,delta:1,yoy:null}
  const insights={
    children:[child], team:{last:8,year:6,hires:null,exits:null,transfers:0},
    work:{due:0,met:0,upcoming:2},
    run:{level:'集团',trend:[['2026-10',105],['2026-11',106]],change:1,yearChange:null},
  }
  const html=renderToStaticMarkup(createElement(OrgComparison,{title:'样例集团',count:8,insights}))
  assert.equal(html.match(/class="[^"]*oi-summary"/g)?.length,3)
  assert.equal(html.match(/aria-pressed="true"/g)?.length,1)
  assert.match(html,/洞察主题/)
  assert.match(html,/直属单位对比/)
  assert.match(html,/暂无入离职月报/)
  assert.match(html,/本月没有到期工作/)
  assert.match(html,/持平/)
  assert.match(html,/106\.0/)
  assert.doesNotMatch(html,/oi-donut|oi-flowbars|oi-progress|精简版|完整版|四维洞察|初步洞察|深度洞察|洞察深度|NaN|Infinity/)
})
