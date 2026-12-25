import test from 'node:test'
import assert from 'node:assert/strict'
import { assertAdvisory, suggest } from '../src/advisory.ts'
import { readGuide } from '../src/bridge.mjs'
import { guideIds, usesExamples } from '../src/methods.ts'

test('全部画像技能及示范使用建议式表达', async () => {
  let n = 0
  for (const id of guideIds) {
    const guide = await readGuide(id)
    assert.match(guide, /给主管留出选择空间/)
    assert.doesNotMatch(guide, /确认/)
    const examples = guide.split('\n').filter((l) => /^\*\*(用人|发展)\*\* /.test(l))
    assert.equal(examples.length, usesExamples(id) ? 6 : 0)
    for (const line of examples) {
      const value = line.slice('**用人** '.length)
      assert.equal(suggest(value), value)
      n++
    }
  }
  assert.equal(n, 54)
})
test('避免给命令或能力定性加建议前缀，区分记录与判断', () => {
  for (const claim of [
    '已确定主管能力不足',
    '肯定能胜任新岗位',
    '建议应该立即转岗',
    '该员工一定能胜任',
    '必须开展专项培训',
    '可以考虑强制轮岗',
    '应立即补员',
    '可以确定他的表现优秀',
    '该员工擅长复核',
    '建议直接提拔该员工',
    '他已经掌握该方法',
    '可认定该员工具备独立判断能力',
  ]) {
    assert.throws(() => suggest(claim), /format/, claim)
  }
  for (const fact of [
    '应急演练任务标记为已完成。',
    '参加过供应链培训。',
    '建议参考两期工作记录，了解投入变化是否与项目阶段有关。',
    '项目用时下降可能与阶段收尾有关。',
  ])
    assert.doesNotThrow(() => assertAdvisory(fact))
})

test('建议不预设员工已作出修改，避免多次叠加语气词', async () => {
  const { naturalTone } = await import('../src/advisory.ts')
  assert.throws(() => assertAdvisory('建议看看本人改了哪一版。'), /format/)
  assert.doesNotThrow(() => assertAdvisory('建议结合版本记录了解本人是否参与修改。'))
  assert.equal(naturalTone('可以考虑这或许反映了安排变化。'), '这或许反映了安排变化。')
  assert.equal(naturalTone('建议可以考虑核对工作清单。'), '可以考虑核对工作清单。')
})
