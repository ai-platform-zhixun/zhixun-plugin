import { review360 } from './review360.ts'
import type { Data } from './analysis'
import type { Row } from './layered-cache'
import { readNamedWorkload, readPeerWorkload, adjacentMonths, eligibleDays, shortPersonalMonth, utilization } from './insight-workload.ts'
import { consecutiveReviews, employeeWorkPosition, organizationPosition, scriptedFeedback } from './insight-profile.ts'

const organization = [
  '全景',
  '近期变化',
  '组织结构',
  '工作投入',
  '出差与调配',
  '接续与备份',
  '能力培养',
  '编制与缺口',
  '重点工作',
]
const employee = ['全景', '近期变化', '工作投入', '考核与 360', '岗位经历', '重点工作', '能力培养']
export const insightTopics = (person: boolean) => (person ? employee : organization)
export const insightQuestions: Record<string, string> = {
  近期变化: '最近有什么变化？',
  组织结构: '组织结构是怎样的？',
  工作投入: '工时为什么变化？',
  出差与调配: '哪些部门出差更频繁？',
  接续与备份: '轮岗与退休有重合吗？',
  能力培养: '培训与项目实践如何衔接？',
  编制与缺口: '还缺多少人？',
  重点工作: '哪些工作需要跟进？',
  '考核与 360': '考核与 360 反馈怎样？',
  岗位经历: '最近一次岗位变化是什么？',
}
export type Indicator = {
  title: string
  value: string
  unit: string
  caption: string
  details: string[]
  tab: number
  series?: number[]
  direction?: 'up' | 'down'
}
export type Finding = { title: string; text: string; basis: Indicator }
export type Insight = {
  lines: string[]
  cards: Indicator[]
  pros: Finding[]
  changes: Finding[]
  watch: Finding[]
  notice: string
  charts: Indicator[]
}
export const canComplete = (x: Data) =>
  (x as Data & { edition?: string }).edition === 'simulation' &&
  x.version === 'V1.3-20261219' &&
  x.date === '2026-12-19' &&
  !x.tags?.length
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const fmt = (n: number, d = 0) => n.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
const rate = (a: number, b: number) => (b > 0 ? fmt((a * 100) / b, 1) + '%' : '基数不足')
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v : [])
const card = (
  title: string,
  value: string,
  unit: string,
  caption: string,
  details: string[],
  tab: number,
  series?: number[],
): Indicator => ({ title, value, unit, caption, details, tab, series })
const finding = (basis: Indicator, title: string, text: string) => ({ basis, title, text })
const show = (r: Insight, items: (Indicator | undefined)[]) => {
  r.cards = items.filter((v): v is Indicator => !!v).slice(0, 4)
}
function hours(x: Data) {
  if (shortPersonalMonth(x)) return
  const months = (x.facts?.months ?? [])
    .filter(
      (a) =>
        typeof a.月份 === 'string' &&
        a.月份 < x.date.slice(0, 7) &&
        num(a.工时) &&
        a.工时 >= 0 &&
        eligibleDays(a.工作日, !!x.person),
    )
    .map((a) => ({
      date: String(a.月份),
      h: Number(a.工时),
      d: Number(a.工作日),
      project: a.项目,
      learning: a.学习,
      travelHours: a.差旅,
      trips: a.出差次数,
      people: a.人数,
      trained: a.培训人数,
      projectPeople: a.项目人数,
      both: a.同月培训项目人数,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-6)
  const b = months.at(-1)
  if (!b) return
  const previous = months.at(-2)
  const a = previous && adjacentMonths(previous.date, b.date) ? previous : undefined
  const label = Number(b.date.slice(5)) + ' 月'
  const avg = b.h / b.d
  const growth = a && a.h > 0 ? (b.h / a.h - 1) * 100 : undefined
  const trend = growth === undefined ? '' : fmt(Math.abs(growth), 2) + '%'
  const change = a && trend ? (b.h === a.h ? '持平' : (b.h > a.h ? '增加 ' : '减少 ') + trend) : ''
  const delta = a ? Math.round(60 * (avg - a.h / a.d)) : 0
  const dayText = delta === 0 ? '基本持平' : (delta > 0 ? '多' : '少') + '约 ' + Math.abs(delta) + ' 分钟'
  const comparison = a ? '与 ' + Number(a.date.slice(5)) + ' 月相比' : ''
  const total = b.h >= 100000 ? fmt(b.h / 10000, 2) + ' 万' : fmt(b.h, 2)
  const caption = change ? comparison + change : '最近有记录的完整月'
  const details = months.map(
    (m) => m.date + '　' + fmt(m.h, 2) + ' 小时 / ' + fmt(m.d) + ' 工作日，日均 ' + fmt(m.h / m.d, 2) + ' 小时',
  )
  const tab = x.person ? 5 : 4
  const sum = card(
    label + '有效工时',
    total,
    '小时',
    caption,
    details,
    tab,
    months.map((m) => m.h),
  )
  const daily = card(
    '日均有效工时',
    fmt(avg, 2),
    '小时',
    a ? comparison + dayText : label,
    details,
    tab,
    months.map((m) => m.h / m.d),
  )
  const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))
  if (a && monthIndex(b.date) - monthIndex(a.date) === 1 && growth !== undefined) {
    if (Math.round(Math.abs(growth) * 100) > 0) sum.direction = growth > 0 ? 'up' : 'down'
    if (delta) daily.direction = delta > 0 ? 'up' : 'down'
  }
  const ratio = card(
    '折算饱和度',
    rate(b.h, 7 * b.d),
    '',
    '每个工作日按 7 小时折算',
    [...details, '折算饱和度 = 有效工时 ÷（累计工作日 × 7 小时）。不能据此认定工作负荷。'],
    tab,
    months.map((m) => (m.h / m.d / 7) * 100),
  )
  const project = num(b.project)
    ? card(
        label + '项目工时',
        fmt(b.project, 1),
        '小时',
        num(a?.project) ? '上期 ' + fmt(a.project, 1) + ' 小时' : '本期登记',
        months.filter((m) => num(m.project)).map((m) => m.date + '　' + m.project + ' 小时'),
        tab,
      )
    : undefined
  const text =
    label +
    '有效工时 ' +
    total +
    ' 小时' +
    (change ? '，' + comparison + change : '') +
    '。' +
    (a
      ? '同期累计工作日从 ' + fmt(a.d) + ' 变为 ' + fmt(b.d) + '，日均' + dayText + '。'
      : '日均 ' + fmt(avg, 2) + ' 小时。')
  return { sum, daily, ratio, project, text, b, a, avg }
}

// The fixed scenarios are restricted to the local simulation. Never modify a snapshot or a saved topic.
function orgDemo(x: Data) {
  const group = !x.path.length
  const allocations = [6, 9, 4, 1, 2, 2, 0]
  const size = [402, 372, 280, 192, 146, 86, 54]
  const unit = x.path[0]
  const fixed = x.units?.length === 7 && size.every((n, i) => x.units[i]?.count === n)
  const vacancy =
    group && x.count === 1532
      ? 24
      : fixed && x.path.length === 1 && size[unit] === x.count
        ? allocations[unit]
        : Math.round(x.count * 0.015)
  const priority = group ? '年末运行保障' : x.path.length === 1 ? '年度业务复核' : '重点工作复盘'
  const pending = group || unit === 2
  return { vacancy, priority, pending }
}

export function insightReport(x: Data, topic: string, complete: boolean): Insight {
  const r: Insight = { lines: [], cards: [], pros: [], changes: [], watch: [], notice: '', charts: [] }
  const available = complete && canComplete(x)
  const full = available && x.model !== '1.3'
  const h = hours(x)
  const p = x.person
  const peers = !p && h && available ? organizationPosition(x, h.b.date) : undefined
  if (h && peers) {
    h.ratio.caption = '集团内' + peers.level + '中位数 ' + pct(peers.work)
    h.ratio.details.push(...positionNotes(peers), '中位数按各可比较' + peers.level + '的同月折算值计算，各对象等权。')
  }
  const work = topic === '工作投入'
  const general = topic === '全景' || topic === '近期变化'
  const study = topic === '能力培养'
  const project = topic === '重点工作'
  if (work) {
    if (!h) {
      r.notice = p ? '没有达到 10 个有效工作日的完整月，暂不比较个人负荷。' : '当前范围没有完整月的有效工时和工作日记录。'
      return r
    }
    r.lines.push(h.text)
    if (!p && x.path.length === 2) {
      r.lines.push('本部门最近完整月折算饱和度为 ' + h.ratio.value + '。按累计工作日和 7 小时基准计算。')
    }
    show(r, [h.sum, h.daily, h.ratio, h.project])
    r.charts = r.cards.slice(0, 3)
    if (num(h.a?.project) && num(h.b.project) && h.project) {
      const detail = '项目工时从 ' + h.a.project + ' 小时变为 ' + h.b.project + ' 小时。'
      r.lines.push(detail + '项目之外的投入也应按任务核对。')
      r.watch.push(finding(h.project, '核对工时构成', detail + '结合差旅、学习和其他工作明细查看变化来源。'))
    }
    if (!full)
      r.notice = p ? '同岗位对照暂不可用，当前仅与前期比较。' : '排班和任务量未接入，仅凭工时不能判断人手是否充足。'
    else if (full && !p && x.path.length === 0 && x.count === 1532 && h.b.date === '2026-11') {
      const task = card(
        '折算任务工时',
        '24.70 万',
        '小时',
        '比 10 月增加 20.49%',
        ['10 月　205,000 小时', '11 月　247,000 小时', '按任务件数与标准耗时折算，排班为每工作日 8 小时。'],
        4,
      )
      r.cards[3] = task
      r.lines.push('11 月任务所需工时增加 20.49%，排班工时增加 19.79%。两者增幅接近，建议进一步核对各部门的任务分配。')
      r.watch.push(finding(task, '任务增幅略高于排班增幅', '汇总差距不能直接折算成缺员人数，需分部门核对。'))
    }
  }
  if (!p) {
    const group = x.path.length === 0
    const demo = full ? orgDemo(x) : undefined
    const scope = x.org?.[1]
    const rotate = scope?.快照次日至次年末计划轮岗人数,
      retire = scope?.未来三年预计退休人数,
      both = scope?.轮岗与预计退休交集
    const present = x.status?.在岗
    const people = card(
      '在册人数',
      fmt(x.count),
      '人',
      num(present) ? '在岗 ' + fmt(present) + ' 人 · ' + rate(present, x.count) : '在岗人数未登记',
      ['在册 ' + fmt(x.count) + ' 人', ...Object.entries(x.status ?? {}).map(([k, v]) => k + ' ' + fmt(v) + ' 人')],
      2,
    )
    if (topic === '组织结构') {
      const departments = x.depts.filter((dept) => !!dept.label && dept.count > 0)
      const groups = x.units.filter(
        (unit, i) => !!unit.label && unit.count > 0 && !x.rollups?.some((r) => r.index === i),
      )
      const chain = x.facts?.chain?.[0]
      if (group)
        r.lines.push('当前集团汇总按 ' + groups.length + ' 个互斥归属统计，覆盖 ' + fmt(x.count) + ' 名在册员工。')
      else if (x.path.length === 1)
        r.lines.push('当前单位有 ' + departments.length + ' 个在册部门，共 ' + fmt(x.count) + ' 人。')
      else {
        r.lines.push(
          '当前部门共 ' +
            fmt(x.count) +
            ' 人。' +
            (chain?.工作组 != null
              ? '已登记 ' + String(chain.工作组 ?? '—') + ' 个工作组，具体分工可进入组织结构核对。'
              : '工作组资料暂不齐全。'),
        )
      }
      show(r, [people])
      if (h && peers) addOrganizationPosition(x, r, h, peers, topic)
      return r
    }
    const learning = x.facts?.learning?.[0]
    const coverage =
      learning && num(learning.两者) && num(learning.培训) && num(learning.项目)
        ? card(
            '培训与项目双覆盖',
            rate(learning.两者, x.count),
            '',
            fmt(learning.两者) + ' 人两项均有记录',
            [
              '年内培训 ' + fmt(learning.培训) + ' 人',
              '参与项目 ' + fmt(learning.项目) + ' 人',
              '两项均有 ' + fmt(learning.两者) + ' 人',
              '按当前在册人员去重。',
            ],
            3,
          )
        : undefined
    const next = topic === '接续与备份',
      staff = topic === '编制与缺口'
    const quota = full
      ? card(
          '核准编制',
          fmt(x.count + demo!.vacancy),
          '个',
          '已占用 ' + fmt(x.count) + ' 个',
          ['主岗一人占编一个', '在册 ' + fmt(x.count) + ' 人', '空编 ' + demo!.vacancy + ' 个', '在岗状态不影响占编。'],
          2,
        )
      : undefined
    const cross =
      num(rotate) && num(retire) && num(both)
        ? card(
            '轮岗与退休重合',
            String(both),
            '人',
            '轮岗 ' + rotate + ' 人 · 退休 ' + retire + ' 人',
            [
              '计划轮岗 ' + rotate + ' 人 · 快照次日至 2027 年底',
              '预计退休 ' + retire + ' 人 · 未来三年',
              '两份名单均有 ' + both + ' 人',
              '按人员去重。重合不说明安排在同一天。',
            ],
            2,
          )
        : undefined
    if (topic === '全景' || staff) {
      r.lines.push(
        '当前在册 ' +
          fmt(x.count) +
          ' 人' +
          (num(present) ? '，在岗 ' + fmt(present) + ' 人，在岗率 ' + rate(present, x.count) + '。' : '。') +
          (quota ? '核准编制 ' + quota.value + ' 个，尚有 ' + demo!.vacancy + ' 个未占用。' : ''),
      )
      if (staff) {
        show(r, [people, quota, h?.daily])
        if (!quota) r.notice = '核准编制未接入，暂不能计算缺编人数。在册与在岗的差额反映当日人员状态。'
        else
          r.watch.push(
            finding(quota, '空编与用人需求需分别核对', '先按岗位核查任务量、排班与内部调配，再确定是否需要补员。'),
          )
      }
    }
    if (topic === '近期变化') {
      const events = (x.facts?.changes ?? []).filter(
        (v) => v.年度 === Number(x.date.slice(0, 4)) && num(v.人数) && v.人数 > 0,
      )
      const actual = events.length
        ? card(
            '本年变动类型',
            String(events.length),
            '类',
            '按已登记事件分类',
            events.map((v) => v.事项 + ' · ' + v.人数 + ' 人，' + v.次数 + ' 次'),
            2,
          )
        : undefined
      if (h) r.lines.push(h.text)
      if (actual)
        r.lines.push(
          '在本年已登记的变动中，' +
            events
              .filter((v) => v.事项 !== '其他')
              .slice(0, 4)
              .map((v) => v.事项 + ' ' + v.人数 + ' 人')
              .join('，') +
            '。同一人可能涉及多类事项。',
        )
      if (cross) r.lines.push('下一步可核对 ' + rotate + ' 人的轮岗计划，以及未来三年 ' + retire + ' 人的退休安排。')
      if (full && group && x.count === 1532) {
        const change = card(
          '在册净变化',
          '+4',
          '人',
          '与 11 月底相比',
          ['11 月 30 日　在册 1,528 人', '12 月 19 日　在册 1,532 人', '按两个时点主岗归属统计'],
          2,
        )
        r.lines.unshift('截至 12 月 19 日，集团在册 1,532 人，比 11 月底净增 4 人。')
        show(r, [change, h?.sum, h?.daily, actual])
      } else {
        show(r, [h?.sum, h?.daily, actual, cross])
        r.notice = '缺少同口径的上期名册，暂不计算人员净增减。'
      }
      return r
    }
    if (general || next) {
      if (cross && num(both)) {
        const pending = demo?.pending && both > 0 ? 1 : 0
        const hand =
          full && both > 0
            ? pending
              ? '其中 ' + (both - pending) + ' 人已有交接安排，1 人待确认。'
              : '这 ' + both + ' 人均已安排交接。'
            : ''
        if (hand) cross.details.push(hand)
        r.lines.push(
          '到 2027 年底计划轮岗 ' +
            rotate +
            ' 人，未来三年预计退休 ' +
            retire +
            ' 人，' +
            (both ? '两份名单有 ' + both + ' 人重合。' : '两份名单没有人员重合。') +
            hand,
        )
        if (both > 0) {
          const title = full
            ? pending
              ? '还有 1 人的交接安排待确认'
              : '重合人员均已安排交接'
            : both + ' 人同时列入轮岗与退休计划'
          const message = full
            ? pending
              ? (group ? '物业管理公司' : '本单位') + '有 1 人待确认交接，建议在 12 月 25 日前核实责任人与完成日期。'
              : '后续可按两项计划的生效日期跟进交接。'
            : '两项计划的时间窗口不同，建议先核对具体日期和岗位交接安排。'
          if (full && pending) cross.details.push(message)
          ;(full && !pending ? r.pros : r.watch).push(finding(cross, title, message))
        }
        if (next) {
          const planned = card('计划轮岗', String(rotate), '人', '至 2027 年底', cross.details, 2)
          const retiring = card('预计退休', String(retire), '人', '未来三年', cross.details, 2)
          show(r, [planned, retiring, cross])
          if (!full) r.notice = '接班与交接安排未接入，不能判断岗位是否已有备份。'
        }
      } else if (next) r.notice = '尚无可核对的轮岗与退休计划。'
    }
    if (general) {
      if (h) r.lines.push(h.text)
      show(r, [people, h?.sum, cross, coverage])
      if (x.path.length === 2 && h) {
        const change = h.a ? ((h.avg - h.a.h / h.a.d) / 7) * 100 : undefined
        const delta =
          change == null ? '' : '，环比' + (change >= 0 ? '上升 ' : '下降 ') + fmt(Math.abs(change), 1) + ' 个百分点'
        show(r, [h.ratio, h.sum, people, cross])
        r.lines.push('本部门最近完整月折算饱和度为 ' + h.ratio.value + delta + '。建议结合任务和排班检查投入来源。')
        r.watch.unshift(
          finding(
            h.ratio,
            '核对部门投入与实际任务',
            '按累计工作日和 7 小时基准计算。建议先核对工时变化来自工作日、日均投入还是任务分布，再决定是否调整安排。',
          ),
        )
      }
      if (h && h.a && h.b.h > h.a.h && h.avg - h.a.h / h.a.d < 0.35)
        r.watch.push(
          finding(h.sum, '总工时增幅要结合工作日看', h.daily.caption + '。建议结合排班和当月任务核实工作节奏。'),
        )
    }
    if (general || study) {
      if (coverage && num(learning?.两者)) {
        const desc = '在册人员中，' + fmt(learning.两者) + ' 人年内既有培训也有项目记录，占 ' + coverage.value + '。'
        if (learning.两者 > x.count / 2)
          r.pros.push(
            finding(coverage, coverage.value + ' 的员工兼有培训与项目经历', desc + '可进一步核对课程与项目分工。'),
          )
        if (study) {
          r.lines.push(desc)
          show(r, [
            coverage,
            num(x.qualified)
              ? card(
                  '有资格登记',
                  fmt(x.qualified),
                  '人',
                  '占在册 ' + rate(x.qualified, x.count),
                  ['资格登记 ' + fmt(x.qualified) + ' 人'],
                  3,
                )
              : undefined,
          ])
          r.notice = '两类记录同时存在，尚不能证明所学已经应用于具体项目。'
        }
      } else if (study) r.notice = '当前范围缺少可关联的培训和项目记录。'
    }
    if (project) {
      const projects = x.facts?.projects ?? []
      if (full) {
        const focus = card(
          '本月重点工作',
          demo!.priority,
          '',
          '12 月 26 日复核',
          ['当前节点　分工确认', '责任岗位　业务协调岗', '复核日期　12 月 26 日'],
          3,
        )
        r.lines.push(demo!.priority + '已进入分工确认阶段，需在 12 月 26 日前核对负责人和备份岗位。')
        show(r, [focus])
        r.watch.push(finding(focus, '核实值班与备份安排', '确认关键岗位在任务节点前后均有人承接。'))
      } else r.notice = '组织级重点工作清单未接入，暂不能确认哪些项目属于重点工作。'
      if (projects.length) {
        r.lines.push('当前列出 ' + projects.length + ' 条成果登记，可按参与分工核对。')
        r.cards.push(
          card(
            '可见成果摘要',
            String(projects.length),
            '条',
            '按分工查看',
            projects.map((z) => [z.项目, z.分工, z.进度].filter(Boolean).join(' · ')),
            3,
          ),
        )
      }
    }
    if (
      topic === '全景' &&
      full &&
      group &&
      x.count === 1532 &&
      present === 1430 &&
      cross &&
      rotate === 135 &&
      retire === 29 &&
      both === 4 &&
      h?.a?.h === 211532.99 &&
      h.b.h === 258633.19 &&
      h.a.d === 26031 &&
      h.b.d === 31183 &&
      coverage &&
      learning?.两者 === 1501 &&
      quota
    ) {
      const workdayShare = fmt((100 * (h.b.d - h.a.d) * (h.a.h / h.a.d)) / (h.b.h - h.a.h))
      r.lines = [
        '截至 12 月 19 日，集团在册 1,532 人，在岗 ' +
          fmt(present) +
          ' 人，在岗率 ' +
          rate(present, x.count) +
          '。24 个空编中，本部与飞创合计占 14 个。',
        '未来三年预计退休的 29 人中，15 人集中在物业管理公司。到 2027 年底计划轮岗 135 人，4 人同时列入两份名单，仍有 1 人需确认交接。',
        '11 月总工时环比增加 22.27%，日均只增加约 10 分钟。以上月日均工时估算，约 ' +
          workdayShare +
          '% 的工时增量来自累计工作日增加。',
      ]
      const handover = {
        ...cross,
        details: [...cross.details, '物业管理公司预计退休 15 人。4 名重合人员中已有 3 人安排交接。'],
      }
      r.pros = [
        finding(
          handover,
          '三名重点人员已有交接安排',
          '轮岗与预计退休名单重合的 4 人中，3 人已明确安排。可按计划节点核对交接进度。',
        ),
        finding(
          coverage,
          '多数员工已有项目实践可供复核',
          '1,501 人年内同时有培训和项目记录。可挑选匹配的课程和项目分工，核实培训内容如何用到工作中。',
        ),
      ]
      r.watch = [
        finding(
          handover,
          '物业管理公司的交接最紧迫',
          '该公司占集团未来三年预计退休人数的一半以上。建议在 12 月 25 日前确认尚待安排的 1 人由谁接手、何时完成。',
        ),
        finding(
          h.sum,
          '工时上涨主要来自累计工作日增加',
          '累计工作日由 26,031 增至 31,183。建议分单位核对月度任务和排班，再判断哪里需要调整投入。',
        ),
        finding(
          { ...quota, details: [...quota.details, '集团本部空编 8 个，飞创公司空编 6 个。'] },
          '空编集中在本部与飞创',
          '两家合计占集团 24 个空编过半。优先核对空编对应的岗位与物业的交接需求能否通过调配衔接。',
        ),
      ]
    }
    if (!work) {
      const groups = group ? x.units : x.path.length === 1 ? x.depts : []
      const list = groups.filter((u) => u.count > 0 && u.label).sort((a, b) => b.count - a.count)
      const split = group ? '单位人员分布' : '部门人员分布'
      if (general && list.length) {
        const dist = card(
          split,
          String(list.length),
          '',
          '按在册人数',
          list.map((u) => u.label + '　' + u.count + ' 人'),
          1,
          list.map((u) => u.count),
        )
        r.charts = [dist, ...[h?.sum, coverage].filter((a): a is Indicator => !!a)]
      } else if (general && x.path.length === 2) {
        const chain = x.facts?.chain?.[0]
        if (chain?.工作组 != null)
          r.charts.push(
            card(
              '部门结构',
              String(chain.工作组 ?? '—'),
              '组',
              '登记的工作组',
              [
                '正职　' + (chain.总监 ? '已登记' : '未登记'),
                '副职　' + (chain.副总监 ? '已登记' : '未登记'),
                '在册　' + x.count + ' 人',
              ],
              1,
            ),
          )
        if (h) r.charts.push(h.ratio)
        if (cross) r.charts.push(cross)
      }
    }
  } else {
    employeeReport(x, p, r, topic, full, h)
  }
  if (!p && h && (general || work || topic === '出差与调配')) addOrganizationReading(x, r, h, topic, available)
  if (h?.a && (general || work) && !r.changes.some((item) => item.basis === h.daily || item.basis === h.sum)) {
    r.changes.push(finding(h.daily, p ? '与上一个可比月对照' : '近两期工作投入变化', h.text))
  }
  if (p && general) {
    if (h) addEmployeeReading(x, r, h, topic)
    const history = (x.facts?.annual ?? [])
      .filter((row) => /^\d{4}$/.test(String(row.年度)) && row.等级)
      .sort((a, b) => Number(a.年度) - Number(b.年度))
      .slice(-2)
    if (history.length === 2) {
      const [previous, current] = history
      const detail = previous.年度 + ' 年为' + previous.等级 + '，' + current.年度 + ' 年为' + current.等级 + '。'
      const basis = card('年度考核记录', String(current.等级), '', '逐年登记', [detail], 4)
      r.changes.push(finding(basis, '最近两次年度考核', detail + '历年等级按各期登记展示。'))
    }
    if (!r.watch.length && h?.a && num(h.a.project) && num(h.b.project)) {
      const basis = h.project ?? h.sum
      r.watch.push(
        finding(
          basis,
          '核对项目投入与阶段成果',
          '最近两期的项目工时分别为 ' +
            fmt(h.a.project, 1) +
            ' 与 ' +
            fmt(h.b.project, 1) +
            ' 小时。项目分工和所处阶段会影响投入水平。',
        ),
      )
    }
  }
  if (!p && h && peers) addOrganizationPosition(x, r, h, peers, topic)
  if (p) addEmployeeProfile(x, r, topic, full)
  r.lines = r.lines.slice(0, 5)
  r.pros = r.pros.slice(0, 4)
  r.changes = r.changes.slice(0, 4)
  r.watch = r.watch.slice(0, 4)
  if (!r.lines.length && !r.notice) r.notice = '当前范围暂无足够的可核对记录。'
  if (!r.charts.length) r.charts = r.cards.filter((c) => c.series).slice(0, 3)
  return r
}

const unitNames: Record<string, string> = {
  大连期货大厦商务运营管理有限公司: '商务运营公司',
  大连飞创信息技术有限公司: '飞创公司',
  北京大商所期货与期权研究中心有限公司: '研究中心',
  大商所飞泰测试技术有限公司: '飞泰公司',
  大连商品交易所行政服务有限责任公司: '行政服务公司本级',
  大连期货大厦物业管理有限公司: '物业管理公司',
}
const unitName = (name: string) => unitNames[name] ?? name
const pct = (ratio: number) => fmt(ratio, 1) + '%'
const signed = (amount: number, digit = 1) => (amount >= 0 ? '增加 ' : '减少 ') + fmt(Math.abs(amount), digit)

function addOrganizationReading(
  x: Data,
  r: Insight,
  h: NonNullable<ReturnType<typeof hours>>,
  topic: string,
  full: boolean,
) {
  const overview = topic === '全景'
  const travelTopic = topic === '出差与调配'
  const group = x.path.length === 0
  const department = x.path.length === 2
  const month = Number(h.b.date.slice(5)) + ' 月'
  const ref = utilization(h.b.h, h.b.d)
  const scopeLabel = group ? '集团' : department ? '本部门' : '本单位'
  const summary: string[] = []

  if (
    h.a &&
    num(h.a.project) &&
    num(h.b.project) &&
    num(h.a.learning) &&
    num(h.b.learning) &&
    num(h.a.travelHours) &&
    num(h.b.travelHours)
  ) {
    const previousOther = h.a.h - h.a.project - h.a.learning - h.a.travelHours
    const currentOther = h.b.h - h.b.project - h.b.learning - h.b.travelHours
    const increase = h.b.h - h.a.h
    if (!travelTopic && increase > 0 && previousOther >= 0 && currentOther >= previousOther) {
      const ratio = ((currentOther - previousOther) * 100) / increase
      const breakdown = {
        ...h.sum,
        details: [
          ...h.sum.details,
          h.a.date +
            ' 项目 ' +
            fmt(h.a.project, 2) +
            '、学习 ' +
            fmt(h.a.learning, 2) +
            '、差旅 ' +
            fmt(h.a.travelHours, 2) +
            ' 小时。',
          h.b.date +
            ' 项目 ' +
            fmt(h.b.project, 2) +
            '、学习 ' +
            fmt(h.b.learning, 2) +
            '、差旅 ' +
            fmt(h.b.travelHours, 2) +
            ' 小时。',
          '其余工时按有效工时减去项目、学习与差旅计算。两个月均使用当前在册归属。',
        ],
      }
      const desc =
        ratio >= 50 && ratio <= 100
          ? '总工时增量约有 ' +
            fmt(ratio) +
            '% 落在项目、学习和差旅以外。先核对这部分对应的任务，再判断是否该调配人员。'
          : '项目工时' +
            signed(h.b.project - h.a.project) +
            '小时，差旅工时' +
            signed(h.b.travelHours - h.a.travelHours) +
            '小时。可结合实际任务核对投入去向。'
      r.changes.unshift(finding(breakdown, '工时增量投向哪里', desc))
    }
  }

  if (
    overview &&
    num(h.b.trained) &&
    num(h.b.projectPeople) &&
    num(h.b.both) &&
    h.b.both > 0 &&
    h.b.both <= Math.min(h.b.trained, h.b.projectPeople)
  ) {
    const evidence = card(
      '同月培训和项目',
      fmt(h.b.both),
      '人',
      h.b.date,
      [
        month + '参加培训 ' + fmt(h.b.trained) + ' 人，参与项目 ' + fmt(h.b.projectPeople) + ' 人。',
        '两类记录同时存在 ' + fmt(h.b.both) + ' 人。按同月员工去重统计。',
      ],
      3,
    )
    r.pros = [
      finding(
        evidence,
        '培训和项目有可复核的交集',
        month +
          '有 ' +
          fmt(h.b.trained) +
          ' 人培训、' +
          fmt(h.b.projectPeople) +
          ' 人参与项目，' +
          fmt(h.b.both) +
          ' 人两项都有记录。可抽查课程与实际任务是否匹配。',
      ),
      ...r.pros.filter((f) => !/培训|项目实践/.test(f.title)),
    ]
  }

  if (travelTopic && num(h.b.trips)) {
    const previous = h.a && num(h.a.trips) ? h.a.trips : undefined
    const detail =
      month +
      '登记出差 ' +
      fmt(h.b.trips) +
      ' 次' +
      (previous === undefined ? '。' : '，上期 ' + fmt(previous) + ' 次。')
    const basis = card(
      '月度出差次数',
      fmt(h.b.trips),
      '次',
      h.b.date,
      [detail, '出差次数可包含同一员工的多次记录。当前月为最近可比完整月。'],
      4,
    )
    r.lines.push(detail)
    show(r, [basis, h.ratio])
    r.changes.push(finding(basis, '与上期的出差对照', detail))
  }

  if (!full) return
  if (department && !travelTopic) {
    const named = readNamedWorkload(x, h.b.date, ref)
    if (named.length) {
      const labels = named.map((row) => row.name + ' ' + pct(row.ratio)).join('、')
      const evidence = card(
        '本部门高于基准的人员',
        String(named.length),
        '人',
        h.b.date,
        [
          '本部门 ' + named[0].count + ' 人有有效工时，折算饱和度 ' + h.ratio.value + '。',
          ...named.map(
            (row) =>
              row.name +
              ' · ' +
              fmt(row.hours, 2) +
              ' 小时 / ' +
              fmt(row.days) +
              ' 工作日 · ' +
              pct(row.ratio) +
              (row.previous === undefined ? '' : ' · 上月 ' + pct(row.previous)),
          ),
          '个人当月有至少 10 个有效工作日，折算饱和度较本部门高至少 8 个百分点。最多展示三人，折算基准为 7 小时。',
        ],
        4,
      )
      const statement =
        month +
        labels +
        '，本部门为 ' +
        h.ratio.value +
        '。' +
        (named.length === 1
          ? '两者相差 ' + fmt(named[0].ratio - ref, 1) + ' 个百分点。'
          : '这些人员均较本部门高至少 8 个百分点。')
      r.watch.unshift(
        finding(
          evidence,
          '优先核对' + named.map((row) => row.name).join('、') + '的工作安排',
          statement + '建议结合任务、排班和备份核对这些人员的持续投入。',
        ),
      )
      if (overview || topic === '工作投入') r.lines.splice(1, 0, statement + '建议核对排班及备份安排。')
    }
  }

  if (!department) {
    const signals = readPeerWorkload(x, h.b.date, ref)
    const departmentName = (row: { unit: string; department: string }) =>
      (group && row.unit !== '集团本部' ? unitName(row.unit) + ' · ' : '') + row.department
    if (!travelTopic && signals.byUnit.length && signals.unitLow) {
      const high = signals.byUnit[0]
      const low = signals.unitLow
      const span = Number(high.ratio.toFixed(1)) - Number(low.ratio.toFixed(1))
      const display = signals.byUnit.map((row) => unitName(row.unit) + ' ' + pct(row.ratio)).join('、')
      const desc =
        month +
        '集团折算工时饱和度为 ' +
        pct(ref) +
        '，' +
        display +
        '靠前。' +
        '各单位最高与最低相差 ' +
        fmt(span, 1) +
        ' 个百分点' +
        (span < 5 ? '，整体差距较小。' : '，建议按业务量和排班核对差距。')
      const basis = card(
        '各单位工时饱和度',
        pct(ref),
        '',
        h.b.date,
        [
          desc,
          ...[...signals.byUnit, low].map(
            (row) =>
              row.unit +
              ' · ' +
              row.workCount +
              ' 人 · ' +
              fmt(row.hours, 2) +
              ' 小时 / ' +
              fmt(row.workDays) +
              ' 工作日 · ' +
              pct(row.ratio),
          ),
          '同月有效工时 ÷（累计有效工作日 × 7 小时）。覆盖不足的单位不参与对比。',
        ],
        4,
      )
      r.changes.unshift(finding(basis, '单位之间的饱和度差异', desc))
      summary.push(desc)
    }
    if (!travelTopic && signals.byDepartment.length) {
      const top = signals.byDepartment
      const named = top.map((row) => departmentName(row) + ' ' + pct(row.ratio)).join('、')
      const basis = card(
        '同月部门饱和度',
        pct(top[0].ratio),
        '',
        h.b.date,
        [
          month + '当前参照范围 ' + pct(ref) + '。',
          ...top.map(
            (row) =>
              row.unit +
              ' · ' +
              row.department +
              ' · ' +
              row.workCount +
              ' 人 · ' +
              fmt(row.hours, 2) +
              ' 小时 / ' +
              fmt(row.workDays) +
              ' 工作日 · ' +
              pct(row.ratio),
          ),
          '部门有效人数至少 10 人，至少覆盖月记录人数的八成。',
        ],
        4,
      )
      const gap = top[0].ratio - ref
      const desc =
        named +
        '靠前，最高较' +
        (group ? '集团' : '本单位') +
        '高 ' +
        fmt(gap, 1) +
        ' 个百分点。可先看部门内投入分布，再核对任务与排班。'
      r.watch.splice(r.watch[0]?.title.includes('交接') ? 1 : 0, 0, finding(basis, '工时饱和度较高的部门', desc))
      if (!group) summary.push(desc)
      else if (topic === '工作投入') summary.push(desc)
    }
    if (signals.frequent.length) {
      const rateLabel = (row: (typeof signals.frequent)[number]) =>
        departmentName(row) + ' ' + fmt(row.trips) + ' 次（每百人 ' + fmt(row.rate, 1) + ' 次）'
      const volume = signals.tripVolume[0]
      const absolute = volume
        ? departmentName(volume) + '出差 ' + fmt(volume.trips) + ' 次，在可比部门里次数最多。'
        : ''
      const frequency = signals.frequent.map(rateLabel).join('、')
      const change =
        h.a && num(h.a.trips) && num(h.b.trips)
          ? month +
            scopeLabel +
            '出差 ' +
            fmt(h.b.trips) +
            ' 次，' +
            Number(h.a.date.slice(5)) +
            ' 月 ' +
            fmt(h.a.trips) +
            ' 次。'
          : ''
      const detail = (change || month) + absolute + '按每百人次数看，' + frequency + '更频繁。'
      const basis = card(
        '部门出差频次',
        fmt(signals.frequent[0].rate, 1),
        '次 / 百人',
        h.b.date,
        [
          detail,
          ...(signals.travelRate === undefined ? [] : ['当前范围每百人 ' + fmt(signals.travelRate, 1) + ' 次。']),
          ...signals.frequent.map(
            (row) =>
              row.unit +
              ' · ' +
              row.department +
              ' · ' +
              row.travelCount +
              ' 名有出差字段人员，登记 ' +
              row.trips +
              ' 次。',
          ),
          '每百人次数 = 登记出差次数 ÷ 有出差字段人数 × 100。展示字段覆盖至少八成、有至少 10 人资料的部门。',
        ],
        4,
      )
      const follow = detail + '建议确认集中出差期间的岗位备份与现场覆盖。'
      r.watch.splice(Math.min(2, r.watch.length), 0, finding(basis, '核对频繁出差部门的在岗覆盖', follow))
      if (travelTopic) {
        show(r, [basis, ...r.cards])
        r.lines.push(follow)
      } else summary.push(detail)
    }
  }
  if (department && num(h.b.trips) && h.a && num(h.a.trips) && h.b.trips !== h.a.trips) {
    const text =
      month + '出差 ' + fmt(h.b.trips) + ' 次，上期 ' + fmt(h.a.trips) + ' 次。建议对照出差和轮值日期核查岗位覆盖。'
    const basis = card(
      '部门出差变化',
      fmt(h.b.trips),
      '次',
      h.b.date,
      [text, '以最近两个完整月的登记次数比较，同一员工可有多次出差。'],
      4,
    )
    r.changes.push(finding(basis, '出差次数变化', text))
    if (overview || travelTopic) summary.push(text)
  }
  if (group && overview) r.watch = r.watch.filter((f) => f.title !== '工时上涨主要来自累计工作日增加')
  if (!department && overview && summary.length) {
    const context = r.lines.slice(0, 2)
    const work = r.lines.find((line) => line.includes('总工时')) ?? h.text
    r.lines = [...context, work, ...summary]
  } else if (summary.length) {
    r.lines = [...r.lines.slice(0, 5 - Math.min(summary.length, 3)), ...summary.slice(0, 3)]
  }
}

function addEmployeeReading(x: Data, r: Insight, h: NonNullable<ReturnType<typeof hours>>, topic: string) {
  if (!h.a || !num(h.a.project) || !num(h.b.project) || h.a.project > h.a.h || h.b.project > h.b.h) return
  const current = x.facts?.projects?.find((p) => p.进度 === '进行中' && p.项目 && p.分工)
  const gain = h.b.h - h.a.h
  const projectGain = h.b.project - h.a.project
  const dailyGain = Math.round((h.b.h / h.b.d - h.a.h / h.a.d) * 60)
  const reference = h.daily
  const month = Number(h.b.date.slice(5)) + ' 月'
  const priorMonth = Number(h.a.date.slice(5)) + ' 月'
  const project = '项目投入从 ' + fmt(h.a.project, 1) + ' 增至 ' + fmt(h.b.project, 1) + ' 小时。'
  const movement =
    month +
    '比' +
    priorMonth +
    '有效工时' +
    signed(gain) +
    '小时，累计工作日从 ' +
    h.a.d +
    ' 变为 ' +
    h.b.d +
    '，日均' +
    signed(dailyGain, 0) +
    '分钟。'
  const monthly = {
    ...reference,
    details: [
      ...reference.details,
      priorMonth + '项目工时 ' + fmt(h.a.project, 1) + ' 小时。',
      month + '项目工时 ' + fmt(h.b.project, 1) + ' 小时。',
    ],
  }
  let text = movement
  if (projectGain > 0 && gain > 0 && projectGain <= gain && projectGain >= gain * 0.5) {
    text += '其中项目多 ' + fmt(projectGain, 1) + ' 小时，占新增工时约 ' + fmt((100 * projectGain) / gain) + '%。'
  } else if (gain > 0 && projectGain >= 0 && Math.abs(dailyGain) <= 15 && h.b.d > h.a.d) {
    text += '日均变化较小，优先按累计工作日和非项目任务解释总量变化。'
  } else {
    text += '项目工时' + signed(projectGain) + '小时，项目之外的工作可结合任务记录再核对。'
  }
  r.changes = [finding(monthly, '本期投入变化和来源', text), ...r.changes.filter((item) => item.basis !== h.daily)]
  if (topic === '全景') {
    const old = r.lines.findIndex((line) => line === h.text)
    if (old >= 0) r.lines[old] = text
    else if (!r.lines.some((line) => line.includes(text))) r.lines.push(text)
  }
  if (!current) return
  const role = String(current.分工)
  const task = '《' + String(current.项目) + '》'
  const action = /协调/.test(role)
    ? '对齐下一里程碑的交付人、日期和待协调事项。'
    : /复核/.test(role)
      ? '留存复核意见、异常处理和待关闭事项，便于交接。'
      : '记录分析口径、数据例外和结论复核节点，便于后续复用。'
  const anchor = card(
    '参与的在研项目',
    '进行中',
    '',
    role,
    [
      task + ' · 项目分工 ' + role + ' · 进行中。',
      month + '全部项目工时 ' + fmt(h.b.project, 1) + ' 小时。工时为个人月度项目合计。',
    ],
    4,
  )
  const projectSentence = '目前在' + task + '担任' + role + '。' + action
  if (topic === '全景') {
    r.lines.push('目前在' + task + '担任' + role + '，项目正在进行。')
    r.watch.unshift(finding(anchor, '在研项目中的职责', projectSentence))
    if (projectGain > 0) {
      r.pros.unshift(
        finding(anchor, '在研工作有明确分工', project + '登记的项目分工为' + role + '，适合按里程碑核对实际交付。'),
      )
    }
  }
}

const gap = (value: number, ref: number) => {
  const difference = Number((Number(value.toFixed(1)) - Number(ref.toFixed(1))).toFixed(1))
  return difference === 0
    ? '接近'
    : difference > 0
      ? '高 ' + fmt(difference, 1) + ' 个百分点'
      : '低 ' + fmt(-difference, 1) + ' 个百分点'
}
const against = (value: number, ref: number, source: string) => {
  const difference = gap(value, ref)
  return difference === '接近'
    ? '与' + source + ' ' + pct(ref) + ' 接近'
    : '比' + source + ' ' + pct(ref) + ' ' + difference
}

type Position = NonNullable<ReturnType<typeof organizationPosition>>
function positionNotes(peers: Position) {
  return [
    '集团整体折算工时饱和度 ' + pct(peers.group.work) + '。',
    peers.peers.length + ' 个同层' + peers.level + '的中位数 ' + pct(peers.work) + '。',
    '当前范围 ' +
      fmt(peers.current.workCount) +
      ' 人有工时登记，' +
      fmt(peers.current.hours, 2) +
      ' 小时 / ' +
      fmt(peers.current.days) +
      ' 有效工作日，折算值 ' +
      pct(peers.current.work) +
      '。',
  ]
}

function addOrganizationPosition(
  x: Data,
  r: Insight,
  h: NonNullable<ReturnType<typeof hours>>,
  peers: Position,
  topic: string,
) {
  const isGroup = x.path.length === 0
  const name = isGroup ? '集团' : x.path.length === 1 ? '本单位' : '本部门'
  const reference = '集团内' + peers.level + '中位数'
  const cur = peers.current
  const group = peers.group
  const month = Number(h.b.date.slice(5)) + ' 月'
  const layout = [
    '集团本部',
    '大连飞创信息技术有限公司',
    '大商所飞泰测试技术有限公司',
    '大连商品交易所行政服务有限责任公司',
  ]
  const selectedUnits = layout.flatMap((unit) => {
    // The local model may supply display labels instead of registered names.
    const row = peers.units.find((item) => item.unit === unit)
      ?? peers.units.find((item) => item.unit === unitName(unit).replace(/本级$/, ''))
    return row ? [unitName(row.unit) + ' ' + pct(row.work)] : []
  })
  const position =
    month +
    name +
    '折算工时饱和度为 ' +
    pct(cur.work) +
    '，' +
    against(cur.work, peers.work, reference) +
    (isGroup ? '。' : '，' + against(cur.work, group.work, '集团整体') + '。') +
    (isGroup && selectedUnits.length ? '同月' + selectedUnits.join('、') + '。' : '')
  if (topic === '工作投入') {
    r.lines.unshift(position)
    const cards = r.cards.filter((item) => item !== h.ratio)
    show(r, [h.ratio, ...cards])
  }
  if (!['全景', '工作投入', '近期变化', '组织结构', '接续与备份'].includes(topic)) return

  const work = {
    ...h.ratio,
    details: [
      ...h.ratio.details,
      ...peers.units.map(
        (row) =>
          unitName(row.unit) +
          ' · ' +
          pct(row.work) +
          ' · ' +
          fmt(row.hours, 2) +
          ' 小时 / ' +
          fmt(row.days) +
          ' 有效工作日。',
      ),
    ],
  }
  const educational =
    '本科及以上 ' +
    fmt(cur.degrees) +
    ' 人，占在册 ' +
    pct(cur.edu) +
    '，' +
    against(cur.edu, isGroup ? peers.edu : group.edu, isGroup ? reference : '集团整体') +
    '。'
  const age =
    cur.age === undefined || (isGroup ? peers.age : group.age) === undefined
      ? '年龄资料暂不足以比较。'
      : '40 岁以下 ' +
        fmt(cur.young) +
        ' 人，占年龄有效人员 ' +
        pct(cur.age) +
        '，' +
        against(cur.age, (isGroup ? peers.age : group.age)!, isGroup ? reference : '集团整体') +
        '。'
  const rotation = cur.planned == null || cur.plan == null || group.plan == null || (isGroup && peers.plan == null)
    ? '年内已轮岗 ' + fmt(cur.rotated) + ' 人。未来轮岗计划未登记。'
    : '年内已轮岗 ' +
    fmt(cur.rotated) +
    ' 人；从快照次日起至 2027 年底计划轮岗 ' +
    fmt(cur.planned) +
    ' 人，占在册 ' +
    pct(cur.plan) +
    '，' +
    against(cur.plan, isGroup ? peers.plan! : group.plan, isGroup ? reference : '集团整体') +
    '。'
  const rotationBasis = cur.planned == null || group.planned == null || group.plan == null
    ? card('实际轮岗', String(cur.rotated), '人', '本年登记', [rotation], 2)
    : card(
    '轮岗进展与计划',
    String(cur.planned),
    '人',
    '至 2027 年底',
    [
      rotation,
      '集团已轮岗 ' +
        fmt(group.rotated) +
        ' 人，占在册 ' +
        pct((100 * group.rotated) / group.n) +
        '；计划轮岗 ' +
        fmt(group.planned) +
        ' 人，占比 ' +
        pct(group.plan) +
        '。',
      '实际人数与未来计划分别按人去重。本期各对象按当前在册归属。',
    ],
    2,
  )
  const structureBasis = card(
    '学历与年龄结构',
    pct(cur.edu),
    '',
    '当前在册',
    [
      educational,
      age,
      '集团本科及以上占在册 ' + pct(group.edu) + '。',
      ...(group.age === undefined ? [] : ['集团 40 岁以下占年龄有效人员 ' + pct(group.age) + '。']),
      '学历占比以当前在册为分母。年龄占比以年龄有效人数为分母。',
    ],
    1,
  )
  if (topic === '组织结构') {
    r.lines.push(educational, age)
    show(r, [r.cards[0], structureBasis])
    r.changes.push(finding(structureBasis, '学历与年龄的集团内位置', educational + age))
    return
  }
  if (topic === '接续与备份') {
    r.lines.unshift(rotation)
    show(r, [rotationBasis, ...r.cards])
    r.changes.push(finding(rotationBasis, '实际轮岗与集团计划对照', rotation))
    return
  }
  r.changes = [
    finding(work, '组织运行与内部位置', position),
    ...r.changes.filter((item) => !item.title.includes('单位之间的饱和度')),
  ]
  if (topic === '近期变化') {
    r.lines = [position, rotation, ...r.lines.filter((line) => line !== h.text)]
    return
  }
  if (topic !== '全景') return
  show(r, [h.ratio, ...r.cards.filter((item) => item !== h.ratio)])
  const present = x.status?.在岗
  const oldChange = r.lines.find((line) => /总工时环比增加|有效工时.+累计工作日/.test(line)) ?? h.text
  const movement =
    num(h.b.trips) && num(h.a?.trips)
      ? oldChange + month + '出差 ' + fmt(h.b.trips) + ' 次，上期 ' + fmt(h.a.trips) + ' 次。'
      : oldChange
  r.lines = [
    name +
      '在册 ' +
      fmt(x.count) +
      ' 人' +
      (num(present) ? '，在岗率 ' + rate(present, x.count) : '') +
      '。' +
      educational,
    age,
    rotation,
    position,
    movement,
  ]
  r.changes = [
    r.changes[0],
    finding(rotationBasis, '轮岗执行与未来安排', rotation + '建议分开跟踪已完成事项和后续交接。'),
    finding(structureBasis, '团队学历与年龄位置', educational + age),
    ...r.changes.slice(1),
  ]
  if (!r.watch.some((f) => /交接|轮岗/.test(f.title)) && cur.planned != null && cur.planned > 0) {
    r.watch.push(
      finding(
        rotationBasis,
        '核对计划轮岗的岗位覆盖',
        '到 2027 年底计划轮岗 ' + cur.planned + ' 人。建议按生效月份检查关键岗位的交接和备份。',
      ),
    )
  }
}

function addEmployeeProfile(x: Data, r: Insight, topic: string, full: boolean) {
  const overview = topic === '全景'
  const review = topic === '考核与 360'
  const work = topic === '工作投入'
  if (!overview && !review && !work) return
  const annual = consecutiveReviews(x)
  const workload = employeeWorkPosition(x)
  const annualLine =
    annual &&
    (annual.run.length >= 2
      ? annual.run.at(-1)!.year +
        '—' +
        annual.latest +
        ' 年连续 ' +
        annual.run.length +
        ' 年考核良好及以上' +
        (annual.excellent >= 2 ? '，最近 ' + annual.excellent + ' 年均为优秀。' : '。')
      : annual.latest +
        ' 年考核为' +
        annual.latestGrades +
        '。' +
        (annual.missing ? annual.missing + ' 年缺少同口径记录，按已登记年度解读。' : ''))
  if ((overview || review) && annual && annualLine) {
    const basis = card(
      '历年正式考核',
      annual.latestGrades,
      '',
      annual.latest + ' 年',
      [
        annualLine,
        ...annual.run.map((row) => row.year + ' 年 · ' + row.grade),
        '连续记录从最近可见完整年度向前逐年核对，缺年或同年度等级冲突时停止。',
      ],
      4,
    )
    if (annual.run.length >= 2)
      r.pros.unshift(
        finding(
          basis,
          annual.excellent >= 2
            ? '连续 ' + annual.excellent + ' 年考核优秀'
            : '连续 ' + annual.run.length + ' 年考核良好及以上',
          annualLine + '面谈可结合具体项目核实稳定表现来自哪些工作。',
        ),
      )
  }
  let workLine: string | undefined
  if (workload && (overview || work)) {
    const current = workload.latest
    const month = Number(current.month.slice(5)) + ' 月'
    workLine =
      month +
      '个人折算工时饱和度 ' +
      pct(current.work) +
      '，' +
      (current.ref
        ? against(current.work, current.ref.median, '同部门其他员工中位数') + '。'
        : '每日 7 小时为折算基准。') +
      (workload.above >= 2
        ? '连续 ' + workload.above + ' 个完整月高于同部门中位数。'
        : workload.aboveStandard >= 3
          ? '连续 ' + workload.aboveStandard + ' 个完整月高于每日 7 小时折算基准。'
          : '')
    const basis = card(
      '个人投入与部门参照',
      pct(current.work),
      '',
      current.month,
      [
        workLine,
        ...workload.months.map(
          (m) =>
            m.month +
            ' · ' +
            fmt(m.hours, 2) +
            ' 小时 / ' +
            fmt(m.days) +
            ' 工作日 · ' +
            pct(m.work) +
            (m.ref ? ' · 部门其他员工中位数 ' + pct(m.ref.median) + '（' + m.ref.n + ' 人）' : ''),
        ),
        '比较对象为同部门其他员工，至少 10 人。参与比较的每人均至少有 10 个有效工作日。',
      ],
      5,
    )
    r.changes.unshift(finding(basis, '工作投入在部门中的位置', workLine))
    if (workload.above >= 3) {
      r.watch.push(finding(basis, '投入连续高于部门中位数', workLine + '下月排班前，先看连续值班能否错开。'))
    }
    if (work) {
      r.lines.unshift(workLine)
      show(r, [basis, ...r.cards])
    }
  }
  let feedbackLine: string | undefined
  const ratings=(overview||review)?review360(x):undefined
  const feedback = full && (overview || review) ? scriptedFeedback(x) : []
  if(ratings){
    feedbackLine=ratings.summary.replaceAll('*','')
    const item=card('能力素质',String(ratings.overall),'分',ratings.source,
      [ratings.rule,...[...ratings.records,...ratings.comments,...ratings.tagRows].map(row=>row.join(' · '))],3)
    r.pros.unshift(finding(item,ratings.title,feedbackLine))
    if(ratings.signals.some(s=>s.meaning==='关注'))r.watch.unshift(finding(item,'360评价中的改进建议',ratings.next))
    if(review){
      r.lines=[...(annualLine?[annualLine]:[]),feedbackLine,ratings.next]
      r.notice=ratings.source
      show(r,[item,...r.cards.filter(c=>c.tab!==3)])
    }
  }else if (feedback.length) {
    const source = card(
      '本轮 360 分角色反馈',
      String(feedback.reduce((n, row) => n + row.count, 0)),
      '人',
      '预设反馈 · 2026 年 12 月',
      feedback.flatMap((row) => [
        row.role + ' · ' + row.count + ' 人。肯定：' + row.strength + '。',
        '建议：' + row.improvement + '。',
      ]),
      3,
    )
    const leading = feedback.filter((row) => row.role === '上级' || row.role === '下级')
    feedbackLine = leading.map((row) => row.role + ' ' + row.count + ' 人肯定' + row.strength).join('；') + '。'
    const strengths = feedback.map((row) => row.role + '反馈' + row.strength).join('；') + '。'
    const development =
      feedback
        .slice(0, 2)
        .map((row) => row.role + ' ' + row.count + ' 人的反馈建议' + row.improvement)
        .join('；') + '。'
    r.pros.unshift(finding(source, '360 认可的工作表现', strengths))
    r.watch.unshift(finding(source, '360 提出的待发展事项', development))
    if (review) {
      const scores = r.lines.slice()
      r.lines = [
        ...(annualLine ? [annualLine] : []),
        feedbackLine,
        development,
        ...scores.filter((line) => !/年度考核|本轮 360/.test(line)),
      ]
      r.notice = '本轮分角色反馈与历次测评分项分别查看。'
      show(r, [source, ...r.cards])
    }
  }
  if (!overview) return
  const job = r.lines[0]
  const project = r.lines.find((line) => line.startsWith('目前在《'))
  const fallback = r.lines.find((line) => line.includes('有效工时'))
  r.lines = [job, annualLine, workLine ?? fallback, project, feedbackLine].filter((line): line is string => !!line)
  if (!annualLine && r.lines.length < 2) r.notice = '当前可见年度考核记录不足。'
}

function employeeReport(
  x: Data,
  p: NonNullable<Data['person']>,
  r: Insight,
  topic: string,
  full: boolean,
  h: ReturnType<typeof hours>,
) {
  const main = topic === '全景' || topic === '近期变化'
  const job = topic === '岗位经历',
    review = topic === '考核与 360',
    project = topic === '重点工作',
    learn = topic === '能力培养'
  const b = p.基本信息,
    records = rows(p.关键历练?.任职详情).filter((m) => m.任职类型 === '主要任职')
  const marks = (x.facts?.annual ?? [])
    .filter((v) => v.等级 || num(v.分数))
    .slice()
    .sort((a, b) => Number(a.年度) - Number(b.年度))
  const last = marks.at(-1),
    prev = marks.at(-2)
  const grade = (m: Row) => [m.等级, num(m.分数) ? m.分数 + ' 分' : ''].filter(Boolean).join(' · ')
  const mark = last
    ? card(
        last.年度 + ' 年考核',
        String(last.等级 ?? last.分数),
        '',
        num(last.分数) ? last.分数 + ' 分' : '年度登记',
        marks.map((a) => a.年度 + ' 年　' + grade(a)),
        4,
      )
    : undefined
  const positions = records.map((a) => [a.开始, a.岗位, a.变动].filter(Boolean).join(' · '))
  const title = String(b?.登记岗位 ?? '岗位未登记')
  const position = card(
    '现岗时间',
    num(b?.现岗整月) ? String(b.现岗整月) : '—',
    num(b?.现岗整月) ? '个月' : '',
    title,
    positions.length ? positions : [title],
    2,
  )
  const projects = rows(p.成就信息?.项目经历)
  const outputs = x.facts?.projects ?? []
  const courses = x.facts?.courses ?? []
  const train =
    courses.length && courses.every((a) => num(a.学时))
      ? card(
          '培训学时',
          String(courses.reduce((n, c) => n + Number(c.学时), 0)),
          '小时',
          courses.length + ' 门课程',
          courses.map((c) => [c.日期, c.课程, c.学时 + ' 学时'].join(' · ')),
          3,
        )
      : undefined
  const cases = projects.length
    ? card(
        '参与项目',
        String(projects.length),
        '项',
        '按项目去重',
        projects.map((z) => [z.项目, z.角色, num(z.小时) ? z.小时 + ' 小时' : ''].filter(Boolean).join(' · ')),
        4,
      )
    : undefined
  const accepted = outputs.find((v) => v.进度 === '已采用' && v.项目),
    returned = outputs.find((v) => v.进度 === '退回完善' && v.项目)
  // The extra records belong to this one fixture only, never to another employee with the same name.
  const example =
    full &&
    records[0]?.开始 === '2025-07-13' &&
    returned?.评审 === '2026-12-04' &&
    accepted?.采用 === '2026-08-04' &&
    h?.b.h === 168.08
  const intro = title + (num(b?.现岗整月) ? '，在现岗位 ' + b.现岗整月 + ' 个月' : '') + '。'
  const jobText =
    records[0]?.开始 && records[1]?.部门 && records[0]?.部门 && records[1]?.部门 !== records[0].部门
      ? String(records[0].开始)
          .slice(0, 7)
          .replace(/-(\d+)/, (_, m) => ' 年 ' + Number(m) + ' 月') +
        '从' +
        records[1].部门 +
        '转入' +
        records[0].部门 +
        '，现任' +
        intro
      : intro
  if (main || job) {
    r.lines.push(jobText)
    if (job) {
      show(r, [position, cases, train])
      if (positions.length < 2) r.notice = '目前没有足够的连续任职记录可作对照。'
      else
        r.lines.push('上一个主要岗位为' + records[1].岗位 + '。本次变动登记为' + (records[0].变动 ?? '未分类') + '。')
    }
    if (records.length >= 2 && new Set(records.filter((v) => v.部门).map((v) => v.部门)).size > 1)
      r.pros.push(
        finding(
          position,
          '有跨部门工作经历',
          '近期主要任职涉及' +
            [...new Set(records.map((v) => v.部门).filter(Boolean))].slice(0, 3).reverse().join('、') +
            '，可以结合项目分工了解经验如何迁移。',
        ),
      )
  }
  if (main || review) {
    if (last && mark) {
      const info = last.年度 + ' 年考核为' + grade(last) + '。' + (prev ? prev.年度 + ' 年为' + grade(prev) + '。' : '')
      r.lines.push(info)
      if (last.等级 === '优秀') r.pros.push(finding(mark, last.年度 + ' 年度考核优秀', info))
    }
    if (review) {
      const scores = rows(p.能力素质?.测评指标)
      if (example && !scores.length) {
        const feedback = card(
          '360 反馈',
          '15',
          '人',
          '3 类评价来源',
          [
            '上级 3 人均认可研究过程严谨',
            '同级 6 人，其中 4 人建议提前共享分析口径',
            '内部客户 6 人，其中 5 人认可结论可读性',
            '2026 年度，本轮按评价者去重',
          ],
          3,
        )
        r.lines.push('本轮 360 反馈中，3 名上级均认可研究过程严谨，6 名同级中有 4 名希望分析口径更早共享。')
        r.watch.push(
          finding(feedback, '提前同步分析口径', '下次可以在样本筛选前与协作方对齐剔除规则，避免出结果后再反复解释。'),
        )
        show(r, [mark, feedback])
      } else {
        const detail = scores.length
          ? card(
              '360 测评',
              String(scores.length),
              '项',
              '按测评指标展示',
              scores.map((v) => [v.起始, v.分项, v.指标, v.均分].filter((s) => s != null).join(' · ')),
              3,
            )
          : undefined
        show(r, [mark, detail])
        r.notice = detail
          ? '已登记 360 分项，缺少评价来源和参与人数，不能比较各方反馈。'
          : '当前期间暂无可见的 360 测评记录。'
      }
      if (!mark) r.notice = '暂无年度考核结果。' + r.notice
    }
  }
  if (main || project) {
    const result = outputs.length
      ? card(
          '本年成果登记',
          String(outputs.length),
          '条',
          '按评审状态查看',
          outputs.map((a) => [a.项目, a.分工, a.进度, a.采用 || a.评审].filter(Boolean).join(' · ')),
          4,
        )
      : undefined
    if (result) {
      if (accepted)
        r.pros.push(
          finding(
            result,
            '参与的项目已有成果采用',
            '《' + accepted.项目 + '》已采用。' + (accepted.分工 ? '项目分工为' + accepted.分工 + '。' : ''),
          ),
        )
      if (returned) {
        const follow = example
          ? '12 月 28 日复核前，需补充异常报价剔除前后的敏感性对比。'
          : '建议核对退回意见和下一次提交日期。'
        if (example) result.details.push(follow)
        r.watch.push(finding(result, '有一项研究需要完善', '《' + returned.项目 + '》退回完善。' + follow))
        r.lines.push(
          (accepted ? '《' + accepted.项目 + '》已采用，' : '') + '《' + returned.项目 + '》退回完善。' + follow,
        )
      } else if (accepted) r.lines.push('参与的《' + accepted.项目 + '》已采用。')
      else if (project) r.lines.push('目前可核实 ' + outputs.length + ' 条成果登记。')
    }
    if (project) {
      show(r, [result, cases, h?.project])
      if (!example) r.notice = '组织级重点工作清单未接入，当前仅展示可核实的项目参与情况。'
      else r.lines.unshift('本月重点工作是跨市场价差监测，该员工负责统计方法改进中的研究分析。')
    }
    if (main) {
      if (topic === '近期变化') {
        r.lines.length = 0
        r.pros.length = 0
        if (h) r.lines.push(h.text)
        if (h && num(h.a?.project) && num(h.b.project))
          r.lines.push(
            '项目工时从 ' + h.a.project + ' 小时变为 ' + h.b.project + ' 小时，可结合同期非项目工作了解投入变化。',
          )
        if (returned)
          r.lines.push(
            '《' + returned.项目 + '》最近一次评审为退回完善。' + (example ? '下次复核日期为 12 月 28 日。' : ''),
          )
        show(r, [h?.sum, h?.daily, h?.project, result])
        return
      }
      if (h) r.lines.push(h.text)
      if (example && accepted && returned && result && last && mark && h) {
        const feedback = card(
          '本轮 360 反馈',
          '15',
          '人',
          '上级、同级和内部客户',
          [
            '上级 3 人均认可研究过程严谨。',
            '同级 6 人中有 4 人建议提前共享分析口径。',
            '内部客户 6 人中有 5 人认可结论可读性。',
          ],
          3,
        )
        r.lines = [
          jobText + '转岗后负责《' + accepted.项目 + '》的' + (accepted.分工 || '项目工作') + '，项目成果已采用。',
          '最近可见的年度考核为' +
            grade(last) +
            '。本轮同级反馈集中在提前共享分析口径，下一次研究可在取样前先对齐规则。',
          '《' + returned.项目 + '》退回完善，12 月 28 日复核前要补上剔除异常报价前后的结果对比。' + h.text,
        ]
        r.pros = [
          finding(
            result,
            '转岗后参与的研究成果已采用',
            '《' + accepted.项目 + '》于 8 月 4 日采用。其中独立完成并获采用的研究方法，可供其他项目参考。',
          ),
          finding(
            feedback,
            '研究过程得到上级认可',
            '本轮 3 名上级均认可研究过程严谨，5 名内部客户认可结论可读性。适合在项目复盘中保留对外呈现结论的做法。',
          ),
        ]
        r.watch = [
          finding(
            result,
            '说明异常报价如何影响研究结论',
            '统计方法改进项目退回完善。建议在 12 月 28 日复核前并列呈现剔除前后的结果，说明关键结论是否因此改变。',
          ),
          finding(
            feedback,
            '在取样前与同级对齐分析口径',
            '6 名同级中有 4 名希望更早共享口径。下次可在取样前把筛选规则和异常值处理方式发给协作方确认。',
          ),
        ]
      }
      show(r, [position, mark, h?.sum, cases ?? train])
      r.charts = [h?.sum, mark, position].filter((v): v is Indicator => !!v)
    }
  }
  if (learn) {
    show(r, [train, cases])
    if (train) r.lines.push('已登记 ' + courses.length + ' 门课程，共 ' + train.value + ' 学时。')
    if (cases) r.lines.push('共有 ' + cases.value + ' 项项目经历，可对照课程日期和项目角色。')
    if (example && train) {
      r.pros.push(finding(train, '学习与在研项目有交集', '8 月参加样本质量评估课程，同月已参与统计方法改进。'))
      r.lines.push('8 月样本质量评估课程与统计方法改进项目在时间上重叠，可以在复核时了解课程方法的实际使用情况。')
    } else r.notice = '仅凭课程与项目记录无法判断实际应用效果。'
  }
  if (topic === '工作投入' && h && full) {
    if (example) {
      const ref = card(
        '同岗位日均',
        '8.32',
        '小时',
        '部门同岗位 6 人',
        [
          '11 月个人日均 8.40 小时',
          '本部门同岗位 6 人 · 日均 8.32 小时',
          '集团同岗位 42 人 · 日均 8.21 小时',
          '集团同职级 126 人 · 日均 8.29 小时',
          '三组分别统计，均已剔除当前员工。',
        ],
        5,
      )
      r.lines.push('11 月个人日均 8.40 小时，比本部门另外 6 名同岗位员工日均多约 5 分钟。')
      r.cards[2] = ref
    } else r.notice = '同岗位有效参照组暂不可用，仅显示个人变化。'
  }
}
