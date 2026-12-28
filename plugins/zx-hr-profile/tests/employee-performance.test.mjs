import test from 'node:test'
import assert from 'node:assert/strict'
import { performanceReview } from '../src/employee-performance.ts'

const date='2026-12-28'
const row=(year,result,scheme='年度考核V1')=>({年度:String(year),结果:result,发布日:(year+1)+'-03-15',口径:scheme})
const review={year:2025,date:'2026-03-31',potential:'高',note:'可拓展专业范围'}
const rate=(rows,extra={},home='2026-01-01')=>performanceReview(rows,date,home,{year:2025,review,...extra})
const best=[row(2025,'优秀'),row(2024,'优秀'),row(2023,'优秀')]

test('持续高绩效要求三年同标准优秀，两年优秀单列，跨岗不归于现岗',()=>{
  assert.equal(rate(best).tag,'持续高绩效')
  assert.equal(rate(best).streak,3)
  assert.equal(rate([...best.slice(0,2),row(2023,'合格')]).tag,'连续两年优秀')
  assert.equal(rate(best).grid.performance,'高')
  assert.equal(rate(best).grid.potential,'高')
  assert.match(rate(best).summary,/原岗/)
  assert.equal(rate(best,{},'2025-04-01').annual[0].period,'跨岗年度')
  assert.equal(rate(best,{},'2023-01-01').annual[0].period,'现岗')
  assert.equal(rate([row(2025,'良好'),row(2024,'良好'),row(2023,'优秀')]).tag,'连续三年良好及以上')
})

test('未参评、同年冲突、断年、换标准和未来结果均不拼出连续成绩',()=>{
  for(const rows of [[best[0],best[2]],[best[0],row(2024,'未参评'),best[2]],
    [best[0],row(2024,'优秀','旧标准'),best[2]],[best[0],best[0],best[0]],
    [best[0],row(2024,'合格'),best[1],best[2]],[...best.slice(1),row(2025,'未参评')],
    [{...best[0],发布日:'2027-01-01'},...best.slice(1)]]){
    const p=rate(rows)
    assert.ok(p.streak<=1,p.tag)
    assert.doesNotMatch(p.tag,/连续|持续高绩效/)
  }
  assert.equal(rate([best[0],row(2025,'合格')]).grid,undefined)
  assert.equal(rate([row(2025,'待改进')]).grid.performance,'低')
  assert.equal(rate([row(2025,'合格')]).grid.performance,'中')
  assert.equal(rate([row(2025,'良好')]).grid.performance,'中')
  assert.equal(rate([row(2025,'未参评')]).grid,undefined)
  assert.equal(rate([]).grid,undefined)
})

test('没有同年度、已发布的独立盘点不能默认落在中间格',()=>{
  for(const v of [null,{...review,year:2024},{...review,potential:''},{...review,date:'2027-01-01'},
    {...review,date:'2026-02-28'},{...review,date:'2026-03-10'}])assert.equal(rate(best,{review:v}).grid,undefined)
  assert.equal(rate([row(2025,'优秀','其他体系')]).grid,undefined)
  assert.equal(rate([row(2025,'合格'),row(2024,'待改进')]).tag,'绩效回升')
  assert.equal(rate([row(2025,'合格'),row(2024,'优秀')]).tag,'绩效回落')
})
