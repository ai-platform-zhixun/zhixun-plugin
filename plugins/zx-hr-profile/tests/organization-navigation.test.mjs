import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'esbuild'

const code = await build({
  stdin: { contents: "export * from './src/OrgTopics'; export * from './src/OrgDashboard'; export * from './src/FocusBoard'", resolveDir:process.cwd() },
  loader:{'.png':'dataurl'}, platform:'node', format:'cjs', bundle:true, write:false, jsx:'automatic', external:['react','react/jsx-runtime'],
})
const mod = { exports:{} }
new Function('module','require',code.outputFiles[0].text)(mod,createRequire(import.meta.url))
const { ShareRing, OrgDashboard, FocusBoard } = mod.exports
const ring = (value,total)=>renderToStaticMarkup(createElement(ShareRing,{value,total,label:'按期率'}))

test('only valid shares get a ring and rounded text never implies false completion',()=>{
  assert.match(ring(168,175),/按期率 96%/)
  assert.match(ring(0,7),/按期率 0%/)
  assert.match(ring(7,7),/按期率 100%/)
  assert.match(ring(999,1000),/按期率 99.9%/)
  for(const [n,total] of [[0,0],[7,6],[-1,2],[0,Infinity]])assert.equal(ring(n,total),'')
})

test('dashboard orders people, operations and work before a scoped judgment with no invented risk',()=>{
  const child={label:'下属单位',path:[0],count:8,change:0,year:2,hires:null,exits:null,transfers:0,due:0,met:0,upcoming:2,rate:106,delta:1,yoy:null}
  const facts={slots:8,frozen:0,short:0,over:0,ages:[2,4,2],men:3,women:5,fresh:0,jobs:4,verified:6,high:0,sustained:0,frequent:0,travel:0,previous:0,party:null,conflicts:0,near:0,late:null,next:null,critical:0}
  child.facts=facts
  const insights={facts,
    children:[child], team:{last:8,year:6,hires:null,exits:null,transfers:0},
    work:{due:0,met:0,upcoming:2},
    run:{level:'集团',trend:[['2026-10',105],['2026-11',106]],change:1,yearChange:null},
  }
  const p={title:'样例集团',count:8,insights,sections:[{title:'组织结构',tables:[]},{title:'人员配置',tables:[]}]}
  for(const report of [false,true]){
    const page=renderToStaticMarkup(createElement(FocusBoard,{name:'样例集团画像',p,tab:0,report}))
    assert.equal(page.match(/data-team-status="正常"/g)?.length,2)
    assert.match(page,/data-team-row="组织结构"[\s\S]+data-team-row="人员配置"/)
    assert.equal(page.match(/class="[^"]*oi-summary"/g)?.length??0,3,'组织画像实际入口应先显示三张卡')
    assert.doesNotMatch(page,/od-summary/)
    assert.equal(page.includes('dm-questions'),!report)
    assert.match(page,/人员队伍[\s\S]+运行情况[\s\S]+重点工作[\s\S]+组织结构[\s\S]+人员配置/)
    assert.match(page,/组织结构[\s\S]+人员配置[\s\S]+组织能力[\s\S]+负荷与出勤[\s\S]+直属单位对比/)
    const workSection=page.slice(page.lastIndexOf('直属单位对比'))
    // The standalone and main hosts also support the earlier, always-expanded work panel.
    if(workSection.includes('class="wp-proof"')){
      assert.match(workSection,/重点工作[\s\S]+智询洞察[\s\S]+本月没有到期工作[\s\S]+<details class="wp-proof">[\s\S]+查看证据/)
      assert.doesNotMatch(workSection,/wp-proof-body/)
    }else assert.match(workSection,/交付研判/)
    assert.doesNotMatch(page,/精简版|完整版|初步洞察|深度洞察|洞察主题|oi-rail|oi-nav/)
  }
  const initiatives=[{label:'算力扩容',kind:'基础'},{label:'智能会议',kind:'应用'}]
  const department=(report=false)=>renderToStaticMarkup(createElement(OrgDashboard,{
    title:"智能产品部",unit:"飞创公司",report,count:8,insights:{...insights,children:undefined,run:{...insights.run,level:'部门',day:{date:'2026-12-28',present:null,leave:0,travel:null}},work:{...insights.work,period:'2026年',initiatives}},
  }))
  const dept=department()
  assert.match(dept,/人员队伍分析[\s\S]*成员名册/)
  assert.doesNotMatch(dept,/洞察主题|待核实|当日待核/)
  const work=dept.split('class="oi-grid"')[1].split('重点工作')[1].split('oi-review')[0]
  assert.doesNotMatch(work,/后备|人才保障/)
  assert.match(work,/长期方向[\s\S]*近期工作[\s\S]*基础建设[\s\S]*业务应用/)
  assert.match(dept,/当日休假[\s\S]*<strong>0<small>人/)
  assert.doesNotMatch(department(true),/成员名册/)
  const labels=['组织结构','人员配置','组织能力','工作投入']
  for(const tab of [1,2,3,4]){
    const page=renderToStaticMarkup(createElement(FocusBoard,{name:'样例集团画像',p,tab,report:false},'旧版维度内容'))
    assert.doesNotMatch(page,/oi-summary|综合洞察/)
    assert.ok(page.includes(labels[tab-1]))
    assert.match(page,/内容待更新/)
    assert.doesNotMatch(page,/旧版维度内容|pf-pane|pf-chart|v2-evidence|oi-sources/)
  }
  const html=renderToStaticMarkup(createElement(OrgDashboard,{title:'样例集团',count:8,insights}))
  assert.equal(html.match(/class="[^"]*oi-summary"/g)?.length,3)
  assert.doesNotMatch(html,/洞察主题|oi-rail|oi-nav/)
  assert.match(html,/直属单位对比/)
  assert.doesNotMatch(html,/od-summary/)
  assert.match(html,/dm-questions/)
  assert.match(html,/人员队伍[\s\S]+运行情况[\s\S]+重点工作[\s\S]+组织结构[\s\S]+人员配置[\s\S]+组织能力/)
  assert.match(html,/编制使用率 100%/)
  assert.match(html,/与上月比/)
  assert.match(html,/与去年同期比/)
  assert.doesNotMatch(html,/data-alert="true"|环比|同比|党员占比 0%/)
  assert.match(html,/本月没有到期工作/)
  assert.match(html,/持平/)
  assert.match(html,/106\.0/)
  assert.doesNotMatch(html,/按期率 0%|oi-flowbars|oi-progress|精简版|完整版|四维洞察|初步洞察|深度洞察|洞察深度|NaN|Infinity/)
})
