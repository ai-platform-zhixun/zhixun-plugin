import test from 'node:test'
import assert from 'node:assert/strict'
import {review360,scopeRelease} from '../src/review360.ts'
import {managementBrief} from '../src/management-brief.ts'
import {tabs} from '../src/studio.ts'

test('第三维是能力素质，评价内容按来源并列，个人原文只展示上级',()=>{
  assert.equal(tabs.person[3],'能力素质')
  const data={release:scopeRelease,person:{基本信息:{工号:'sample',姓名:'袁明',司龄整月:74,登记岗位:'部门总监'},能力素质:{}}}
  const review=review360(data)
  assert.deepEqual(review.groups.map(g=>g.label),['上级','同级','下级'])
  assert.ok(review.groups[0].original)
  assert.ok(review.groups.slice(1).every(g=>g.summary&&!g.original))
  assert.equal(review.count,review.groups.reduce((n,v)=>n+v.count,0))
})
test('组织结构回答补员和换岗的区别，不能拿单位职责作为风险',()=>{
  const v=managementBrief('group',0,{dimensions:[{summary:'',next:''}],lead:[]})
  assert.doesNotMatch(v.title+v.advice,/飞创|技术支援/)
  assert.match(v.analysis,/66 人/)
  assert.match(v.analysis,/35 人/)
})
