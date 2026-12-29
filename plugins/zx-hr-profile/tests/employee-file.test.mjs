import assert from 'node:assert/strict'
import test from 'node:test'
import { highestEducation, ageAtMonth, serviceYears, engagementSnapshot, shortJourney } from '../src/employee-file.ts'

test('最高学历只取已完成的最高阶段，后续学历或仍在就读不能覆盖',()=>{
  const master=['2011-09','2014-06','大学','计算机','硕士研究生','硕士','全日制','毕业']
  const bachelor=['2015-09','2019-06','学院','法学','本科','学士','全日制','毕业']
  const doctorate=['2025-09',null,'大学','统计','博士研究生','博士','全日制','在读']
  assert.deepEqual(highestEducation([master,bachelor,doctorate]),{name:'大学',note:'硕士研究生 · 硕士 · 计算机'})
  assert.equal(highestEducation([doctorate]),undefined)
})

test('年龄按资料月，工作和入职年限按整周年计算，不使用本机日期',()=>{
  assert.equal(ageAtMonth('1987-03','2026-12-28'),39)
  assert.equal(ageAtMonth('1987-12','2026-11-30'),38)
  assert.equal(ageAtMonth('2007-13','2026-11-30'),undefined)
  assert.equal(ageAtMonth('2027-01','2026-11-30'),undefined)
  assert.equal(serviceYears('2018-12-31','2026-12-28'),'7 年')
  assert.equal(serviceYears('2026-01-01','2026-12-28'),'不足一年')
  assert.equal(serviceYears('2027-01-01','2026-12-28'),undefined)
})

test('敬业度只取最近具名回访，提示单项变化，不将资源支持或未回访折成绩效分数',()=>{
  const rows=[{name:'资源支持',before:4,after:2},{name:'工作认同',before:4,after:3},{name:'主动担责',before:null,after:5}]
  assert.deepEqual(engagementSnapshot(rows),[{name:'工作认同',score:3,delta:-1},{name:'主动担责',score:5,delta:null}])
  assert.deepEqual(engagementSnapshot([{name:'工作认同',before:5,after:null}]),[])
  assert.deepEqual(engagementSnapshot([]),[])
})

test('多段任职只在总览压缩，保留最初任职和最近两段，完整档案顺序不变',()=>{
  const list=Array.from({length:6},(_,i)=>({name:String(i)}))
  assert.deepEqual(shortJourney(list).map(t=>t.name),['0','4','5'])
  assert.equal(list.length,6)
  assert.deepEqual(shortJourney(list.slice(0,3)),list.slice(0,3))
})
