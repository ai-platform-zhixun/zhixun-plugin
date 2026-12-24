import { specTitle, compute, type Spec } from './explore.ts'
import { catalog, groups, standard, tabs, styles, restore, type Key, type Plan, type Kind } from './studio.ts'
import { insight, fmt, peers, mode, currentGrid, type Data } from './analysis.ts'
export const kindOf = (x: Data): Kind => (x.person ? 'person' : 'org')
export const who = (x: Data) =>
  String(x.person?.基本信息.姓名 ?? x.depts?.[x.path[1]]?.label ?? x.units?.[x.path[0]]?.label ?? '集团整体')
export function summary(x: Data, p: Plan) {
  const ids = p.order
  const lines = ids.map((id) => insight(x, id, p)[0])
  if (p.topic && ids.includes('compare') && ['heat', 'box'].includes(mode(p, 'compare')))
    return insight(x, 'compare', p)
  if (p.topic && ids.includes('compare')) {
    const pair = peers(x)
      .filter((g) => g.hours != null)
      .sort((a, b) => b.hours! - a.hours!)
    const hi = pair[0],
      lo = pair.at(-1)
    return [
      insight(x, 'compare', p)[0],
      (hi && lo && hi !== lo
        ? [hi, lo]
            .map(
              (g) =>
                g.label +
                '在岗 ' +
                fmt(g.present, ' 人') +
                '，年内出差 ' +
                fmt(g.trips, ' 次') +
                '，人均休假 ' +
                fmt(g.leave, ' 天'),
            )
            .join('。') + '。'
        : '') + '只有一个完整周。当日状态和年内差旅不能解释周工时成因。需补充同期排班和任务记录。',
    ]
  }
  if (p.topic) return [lines[0], lines.slice(1, 4).join('。') + '。各项记录不能推断因果。']
  if (x.person || ids.join() !== standard(kindOf(x), p.tab).order.join() || ids.some((id) => p.part[id]))
    return [lines[0], lines.slice(1, 3).join('。') || catalog[ids[0]].basis]
  const base = who(x) + '在册 ' + x.count + ' 人，当前在岗 ' + fmt(x.status['在岗'], ' 人')
  if (p.tab === 0 || p.tab === 5)
    return [base, '资格登记 ' + x.qualified + ' 人，完整周人均 ' + fmt(x.hours, ' 小时') + '。']
  if (p.tab === 1)
    return [base, insight(x, 'education', p)[0] + '。年龄按 ' + x.org![0].年龄有效人数 + ' 条有效记录计算。']
  return [lines[0], lines[1] ?? catalog[ids[0]].basis]
}
export function metrics(x: Data, p: Plan): [string, string | number | null, string][] {
  const t = p.tab
  if (x.person) {
    const { 基本信息: b, 关键历练: h, 能力素质: c, 成就信息: a, 工作投入: w } = x.person
    const pairs =
      t === 2
        ? [
            [h, '内部主任职不同岗位名称数'],
            [h, '晋升事件数'],
            [h, '轮岗事件数'],
            [h, '外派履历条数'],
          ]
        : t === 3
          ? [
              [c, '资格登记条数'],
              [c.测评登记, '360受评人数'],
            ]
          : t === 4
            ? [
                [a, '关联签报份数'],
                [a, '关联研究文稿份数'],
              ]
            : t === 5
              ? [
                  [w, '完整周合计小时'],
                  [w, '平均下班时间'],
                  [w, '年内已完成出差次数'],
                  [w, '休假天数'],
                ]
              : [
                  [b, '周岁'],
                  [b, '司龄整月'],
                  [b, '现岗整月'],
                  [b, '现职级整月'],
                ]
    return (pairs as [Record<string, number | string>, string][])
      .filter(([obj, k]) => obj[k] != null)
      .map(([obj, k]) => [k, obj[k], ''])
  }
  if (t === 1)
    return [
      ['在册人数', x.count, '人'],
      ['平均年龄', x.age, '岁'],
      ['硕士及以上', x.masters, '人'],
      ['硕士及以上占比', ((x.masters * 100) / x.count).toFixed(2) + '%', '按在册统计'],
    ]
  if (t === 2) return ['在岗', '出差', '休假', '未打卡'].map((k) => [k, x.status[k] ?? null, '人'])
  if (t === 3)
    return [
      ['有资格登记', x.qualified, '人'],
      ['历史 360 测评', x.reviews, '人'],
      ['任务登记', x.tasks, '条'],
      ['关联研究文稿', x.reports, '份'],
    ]
  if (t === 4) {
    const n = x.days.reduce((s, d) => s + d.ins, 0)
    const start = n ? Math.round(x.days.reduce((s, d) => s + (d.start ?? 0) * d.ins, 0) / n) : null
    return [
      ['人均周工时', fmt(x.hours, ' 小时'), x.weeks + ' 个有效人周'],
      [
        '日班平均上班',
        start == null ? null : Math.floor(start / 60) + ':' + String(start % 60).padStart(2, '0'),
        n + ' 次打卡',
      ],
      ['平均下班时间', x.end, x.punches + ' 次打卡'],
      ['年内已完成出差', fmt(x.trips, ' 次'), '人均休假 ' + fmt(x.leave, ' 天')],
    ]
  }
  return [
    ['在册人数', x.count, '人'],
    ['在岗人数', x.status.在岗, '人'],
    ['资格登记', x.qualified, '人'],
    ['人均周工时', x.hours, '小时'],
  ]
}
export function topic(x: Data, p: Plan, id: Key): Plan {
  const org = !x.person
  const related: Key[] = org
    ? catalog[id].tab === 4
      ? ['compare', 'hours', 'status', 'travel', 'moves', 'coverage']
      : catalog[id].tab === 1
        ? ['tenure', 'moves', 'rotation']
        : ['status', 'coverage', 'reviews', 'compare', 'travel']
    : ['history', 'cert', 'results', 'duty']
  const order = [...new Set([id, ...related])]
  return { ...p, tab: org && order.includes('compare') ? 4 : p.tab, order, topic: true }
}
export type Saved = { plan: Plan; star: boolean; date: number; method: boolean }
export function read(key: string, k: Kind): Saved[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) ?? '[]')
    return items.slice(0, 24).flatMap((s: Saved) => {
      const plan = restore(s.plan, k)
      return plan && Number.isFinite(s.date)
        ? [{ plan, star: s.star === true, date: s.date, method: s.method === true }]
        : []
    })
  } catch {
    return []
  }
}
export function describe(p: Plan) {
  if (p.queries?.length) return specTitle(p.queries[0]) + ' · ' + p.queries.length + ' 张分析图'
  return (
    (p.topic ? '专题 · ' : '') +
    p.order
      .slice(0, 3)
      .map((k) => catalog[k].title + ' ' + styles[mode(p, k)])
      .join(' / ')
  )
}
export function report(x: Data, p: Plan, interview: boolean) {
  const parts = [who(x) + (interview ? ' · 员工面谈提纲' : ' · 画像分析报告'), x.date, ...summary(x, p)]
  for (const id of p.order) {
    const def = catalog[id],
      g = currentGrid(x, id, p)
    parts.push(
      '',
      def.title + ' · ' + g.name,
      ...insight(x, id, p),
      interview ? '面谈问题 · ' + def.ask : '核查建议 · ' + def.check,
    )
  }
  return parts
}
export function download(title: string, content: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = title
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}
export function queryReport(x: Data, specs: Spec[], roster?: import('./portrait').Member[]) {
  return specs.flatMap((spec) => {
    try {
      const r = compute(x, spec, roster)
      const fmtValue = (v: number) =>
        r.time && spec.calc === 'value'
          ? String(Math.floor(Math.round(v) / 60)).padStart(2, '0') + ':' + String(Math.round(v) % 60).padStart(2, '0')
          : v + r.unit
      return [
        '',
        r.title + ' · ' + r.note,
        ...r.rows.map(
          (row) =>
            row.label +
            '　' +
            fmtValue(row.value) +
            (row.base == null ? '' : '　原值 ' + row.raw + '　' + (row.previous ?? '基准') + ' ' + row.base),
        ),
      ]
    } catch {
      return [specTitle(spec) + ' · 当前范围没有足够的可比记录']
    }
  })
}
export function exportChart(x: Data, id: Key, p: Plan, container: HTMLElement) {
  const node = container.querySelector<HTMLElement>('[data-card="' + id + '"]')
  if (!node) return
  exportNode(node, catalog[id].title + '-' + x.date)
}
export function exportNode(node: HTMLElement, filename: string) {
  const clone = node.cloneNode(true) as HTMLElement
  const elements = [node, ...node.querySelectorAll('*')]
  ;[clone, ...clone.querySelectorAll('*')].forEach((el, i) => {
    const cs = getComputedStyle(elements[i])
    const css = Array.from(cs)
      .filter((k) => !k.includes('image') && !k.includes('animation') && !k.includes('transition'))
      .map((k) => k + ':' + cs.getPropertyValue(k))
      .join(';')
    el.setAttribute('style', css)
  })
  clone
    .querySelectorAll(
      '.wk-controls,header>button:last-child:not(:first-child),.qx-actions,.qx-head button,.qx-head select,details:not([open])',
    )
    .forEach((n) => n.remove())
  const width = node.offsetWidth
  let height = node.offsetHeight
  for (const area of node.querySelectorAll<HTMLElement>('.qx-scroll')) {
    const diff = area.scrollHeight - area.clientHeight
    if (diff > 0) height += diff
  }
  clone.style.height = height + 'px'
  for (const area of clone.querySelectorAll<HTMLElement>('.qx-scroll')) {
    area.style.height = 'auto'
    area.style.maxHeight = 'none'
    area.style.overflow = 'visible'
  }
  const body = new XMLSerializer().serializeToString(clone)
  download(
    filename + '.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      height +
      '"><foreignObject width="100%" height="100%">' +
      body +
      '</foreignObject></svg>',
    'image/svg+xml',
  )
}
