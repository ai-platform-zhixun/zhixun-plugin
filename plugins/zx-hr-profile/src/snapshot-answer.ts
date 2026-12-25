import type { Data } from './analysis'

// Only answer unambiguous lookups for the open scope. Comparisons and edits use the canvas.
export function snapshotAnswer(x: Data, value: string): string[] | undefined {
  const q = value.replace(/^[请问]+/, '').replace(/[？?。]$/, '')
  const y = x.facts?.year?.[0],
    s = x.facts?.summary?.[0]
  const subject = x.person ? '当前员工' : x.path.length === 2 ? '当前部门' : x.path.length ? '当前单位' : '集团'
  const prefix = subject + ' · ' + x.date
  const question = q.startsWith(subject) ? q.slice(subject.length) : q
  if (!x.person && s) {
    if (/^(?:在册)?党员(?:含预备)?(?:有)?(?:多少|几)(?:人|名)?$/.test(question))
      return [prefix, '党员含预备 ' + s.党员含预备 + ' 人，在册 ' + x.count + ' 人。']
    if (/^(?:性别分布|男女(?:分别|各)?有?(?:几|多少)人)$/.test(question))
      return [prefix, '男性 ' + s.男 + ' 人，女性 ' + s.女 + ' 人。']
    if (/^(?:专业技能|技能)(?:登记|记录)?有?(?:多少|几)(?:人|条)$/.test(question))
      return [prefix, '专业技能登记 ' + s.技能人数 + ' 人，共 ' + s.技能条数 + ' 条。']
  }
  if (!y) return
  const month = question.match(/^(?:2026年)?(1[012]|0?[1-9])月(?:的)?(?:有效)?工时(?:是|有)?多少(?:小时)?$/)
  if (month) {
    const label = '2026-' + month[1].padStart(2, '0')
    const r = x.facts?.months?.find((row) => row.月份 === label)
    if (r?.工时 != null)
      return [
        prefix + ' · 扩展日程',
        label +
          ' ' +
          (x.person ? '' : '合计') +
          '有效工时 ' +
          r.工时 +
          ' 小时，' +
          (x.person ? '工作日 ' : '工作人日 ') +
          r.工作日 +
          '。',
      ]
  }
  if (
    /^(?:年内|今年|本年|2026年|全年)?(?:累计|已完成)?(?:出差|差旅|休假|年假|请假)(?:次数|天数)?(?:是|有|了)?(?:多少|几)(?:次|天)?$/.test(
      question,
    )
  )
    return [
      prefix + ' · 扩展日程',
      '年内出差 ' +
        y.出差 +
        ' 次，休假 ' +
        y.休假 +
        ' 天，其中年假 ' +
        y.年假 +
        ' 天。' +
        (x.person ? '' : '人均休假 ' + x.leave + ' 天。'),
    ]
}
