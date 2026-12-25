import assert from 'node:assert/strict'
import test from 'node:test'
import { additions } from '../src/profile-additions.ts'
import { panelFacts } from '../src/panel-source.ts'

test('original sections own preview-only cards, excluded from model facts', () => {
  for (const [name, keyword] of Object.entries({
    人员背景: '海外背景',
    分管范围与部门组织网络: '党支部',
    部门能力与考核: '重点工作',
    岗位变化与下一次交接: '人才发展计划',
    工作表现与投入: '核心优势',
    任职时间与汇报关系: '家庭',
    岗位技能与实践: '工作表现评价',
    个人参与和集体成果: '研究报告',
  })) {
    const cards = additions(name, true, false)
    assert.ok(
      cards.some((c) => c.title.includes(keyword)),
      name,
    )
    for (const c of cards) {
      assert.match(c.title, /示例/)
      assert.equal(panelFacts(c), undefined)
    }
  }
})
test('job evidence and HR follow-up share the professional skill card', () => {
  const lead = additions('岗位技能与实践', false, false)[0]
  const hr = additions('岗位技能与实践', false, true)[0]
  assert.equal(hr.rows.length, 4)
  assert.notDeepEqual(hr.cols, lead.cols)
  assert.deepEqual(additions('人员背景', false, false), [])
})
