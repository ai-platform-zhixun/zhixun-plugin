import assert from 'node:assert/strict'
import test from 'node:test'
import { review360, reviewAnswer, scopeRelease, summarizeReview, withReview } from '../src/review360.ts'
import { signalFor, signalsFor } from '../src/insight-signals.ts'

const groups = [
  { label: '上级', count: 3, scores: [94,91,88,92,85,96], original: '演练前他发现了撤单测试遗漏，补得很及时。下次请提前确认替班。' },
  { label: '同级', count: 4, scores: [91,88,76,89,87,94], praise: '能说清业务验证的重点', suggestion: '主动接手跨组工作' },
  { label: '下级', count: 4, scores: [92,89,80,90,86,95], summary: '演练前能指出容易漏测的交易场景。' },
]
const employee = { release: scopeRelease, tags: [], person: { 基本信息: {
  工号: 'sample', 姓名: '高帆', 单位: '集团本部', 部门: '信息科技二部', 司龄整月: 71
}, 能力素质: { 分角色反馈: groups.map(g=>({角色:g.label,人数:g.count,肯定:g.praise,建议:g.suggestion})) } } }

test('同一轮可以同时体现专业、担当、风险和具体行为，评分分歧单列', () => {
  const v=summarizeReview(groups,'本轮')
  const labels=v.signals.map(s=>s.label)
  for(const label of ['风险意识强','有担当精神','判断准确','善查遗漏','善抓重点','沟通协作有分歧']) assert.ok(labels.includes(label),label)
  assert.equal(new Set(labels).size,labels.length)
  assert.equal(v.signals.find(s=>s.label==='沟通协作有分歧').meaning,'关注')
  assert.match(v.signals.find(s=>s.label==='有担当精神').fact,/主动担当.*90.2.*上级.*92.*同级.*89.*下级.*90/)
  assert.match(v.signals.find(s=>s.label==='善查遗漏').fact,/上级.*撤单测试遗漏/)
  assert.match(v.signals.find(s=>s.label==='善抓重点').fact,/同级.*业务验证的重点/)
  assert.doesNotMatch(v.signals.map(s=>s.fact).join(' '),/下次请|主动接手跨组工作/)
})

test('建议、否定表述、少于三人、单一来源和分歧不能转成一致认可', () => {
  const a={label:'上级',count:10,scores:[85,86,85,96,85,85],original:'希望他能主动补位。'}
  const b={label:'同级',count:3,scores:[85,85,85,84,85,85],praise:'未能主动补位',original:'个人原文不允许披露'}
  const c={label:'下级',count:2,scores:[98,95,99,98,95,96],summary:'未公开的小组反馈，主动补位。'}
  const v=summarizeReview([a,b,c],'本轮')
  assert.ok(v.scores[3]>=90)
  assert.ok(v.signals.some(s=>s.label==='主动担当有分歧'))
  assert.doesNotMatch(JSON.stringify(v),/个人原文不允许披露|未公开的小组反馈/)
  assert.ok(!v.signals.some(s=>s.meaning==='达标'))
  assert.ok(!summarizeReview([a,c],'本轮').signals.some(s=>s.meaning==='达标'))
  const flat=summarizeReview([a,b].map(g=>({...g,scores:[85,85,85,85,85,85]})),'本轮')
  assert.ok(!flat.signals.some(s=>s.meaning==='达标'))
  assert.ok(!flat.signals.some(s=>s.label.includes('分')))
})

test('画像只选核心标签，完整标签、证据和自然追问使用同一轮结果', () => {
  const r=withReview({name:'高帆',date:'2026-11-30',employee:{performance:{rows:[]},educationTags:[],qualifications:[]},
    tags:['硕士','首次牵头','加班增加','交付及时'], questions:[],lead:[],
    dimensions:['基本信息','关键历练','能力素质','成就信息','工作投入'].map(name=>({name,tags:[]})),
  },employee)
  const v=r.review
  assert.equal(v.count,11)
  assert.ok(r.dimensions[2].tags.includes('有担当精神'))
  assert.ok(r.dimensions[2].tags.includes('善查遗漏'))
  const shown=signalsFor(r)
  assert.ok(shown.some(s=>s.key.startsWith('360/')&&s.meaning==='达标'))
  assert.ok(shown.filter(s=>s.key.startsWith('360/')&&s.meaning==='达标').length<=2)
  assert.ok(shown.some(s=>s.label==='硕士'))
  for(const s of v.signals)assert.equal(signalFor(r,undefined,s.label).fact,s.fact)
  assert.match(reviewAnswer(v,'为什么说他有担当精神？').join(' '),/主动担当.*90.2/)
  assert.match(reviewAnswer(v,'为什么说他善查遗漏？').join(' '),/撤单测试遗漏/)
  assert.match(reviewAnswer(v,'他的360评价有哪些特点？').join(' '),/有担当精神/)
  assert.match(reviewAnswer(v,'他的创新能力怎么样？').join(' '),/改进创新/)
  assert.equal(reviewAnswer(v,'今年负责了哪些重点工作？'),undefined)
  assert.equal(review360({...employee,tags:['filtered']}),undefined)
})

test('行为标签以反馈为据，相同评分下评语变化只改变对应的行为判断', () => {
  const pair=[{label:'上级', count:3, scores:[88,89,89,92,90,89]},
    {label:'同级',count:5,scores:[88,88,89,91,91,89],praise:'同事临时缺位时会主动补位'}]
  const v=summarizeReview(pair,'本轮')
  const changed=summarizeReview([pair[0],{...pair[1],praise:'善于简化流程'}],'本轮')
  assert.deepEqual(v.scores,changed.scores)
  assert.ok(v.signals.some(s=>s.label==='主动补位'))
  assert.ok(!changed.signals.some(s=>s.label==='主动补位'))
  assert.ok(changed.signals.some(s=>s.label==='善于简化流程'))
})
