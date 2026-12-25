import { monthComparison } from './decision.ts'
import type { Data } from './analysis.ts'
import type { Key } from './studio.ts'
import { rows, join } from './employeeStory.ts'

// Every term comes from this controlled vocabulary. Never copy an unmatched name or title.
const domains =
  '研发 财务 会计 法律事务 法务 合规 审计 风险管理 市场监查 市场监管 监察 规划 运营 客服 结算 交割 信息技术 数据 科技 技术 交易 商品 金融 发展 人力资源 行政 采购 办公 培训 安全 网络 运维 研究 投资 党建 宣传 后勤 工程 客户服务 产品 质量 物流'.split(
    ' ',
  )
const topics =
  '价格 报价 区域 价差 监测 样本 质量 基差 季节性 现货 上下游 产能 整理 序列 调研 统计 方法 改进 供需 产业链 波动 持仓 流动性 合约 数据 分析 比较 研究 评估 复核 合同 规则 业务 流程 风险 核验 制度 财务 核算 系统 开发 上线 测试 设计 接口 回归 应急 安全 版本 运行 故障 咨询 活动 沟通 管理 协调 培训 设备 巡检 服务 采购 计划 报告 写作 撰写 需求 运维 交付 编辑 策划 会议 保障'.split(
    ' ',
  )
const roles =
  '监测分析 人事支持 需求分析 车辆保障 核算复核 项目协调人 餐饮保障 环境保障 设施巡检 运维实施 进度统筹 资料协作 采购协调 客户联络 综合支持 内容策划 经营分析 内控核查 接待协调 测试工程师 专业复核 现场保障 研究分析 开发工程师'.split(
    ' ',
  )
const allowed = (value: unknown, terms: string[]) =>
  typeof value === 'string' && terms.includes(value) ? value : undefined
const terms = (text: unknown, words: string[]) =>
  typeof text === 'string' ? [...new Set(text.match(new RegExp(words.join('|'), 'g')) ?? [])].slice(0, 6) : []
// Share the same vocabulary with cards. Free text and proper names stay on the device.
export function panelTerms(field:string,value:unknown){
  if(field==='角色'||field==='分工')return allowed(value,roles)
  if(/^(项目|事项|任务|任务名称|技能|主题|课程|报告|成果)$/.test(field))return terms(value,topics).join('、')||undefined
  return undefined
}
const day = (value: unknown) => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return NaN
  const date = Date.parse(value)
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date / 86400000 : NaN
}
const month = (d: number) => new Date(d * 86400000).toISOString().slice(0, 7)
const when = (v: unknown) => (Number.isFinite(day(v)) ? month(day(v)) : undefined)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const span = (days: number) => ({
  天数: days,
  约年: days >= 365 ? Math.round((days / 365.2425) * 10) / 10 : undefined,
})

function intervals(x: Data) {
  const h = x.person?.关键历练
  const raw = rows(h?.任职详情 ?? h?.任职段).filter((r) => r.任职类型 === '主要任职')
  const byDept = new Map<string, { name: string; start: number; end: number }[]>()
  let omitted = 0
  for (const r of raw) {
    const start = day(r.开始),
      end = Math.min(day(x.date), day(r.计至))
    if (typeof r.部门 !== 'string' || !r.部门.trim() || !(start <= end)) {
      omitted++
      continue
    }
    const key = JSON.stringify([r.单位, r.部门])
    if (!byDept.has(key)) byDept.set(key, [])
    byDept.get(key)!.push({ name: r.部门, start, end })
  }
  const groups = [...byDept.values()]
    .map((list) => {
      const merged: typeof list = []
      for (const item of list.sort((a, b) => a.start - b.start)) {
        const prev = merged.at(-1)
        if (prev && prev.end + 1 >= item.start) prev.end = Math.max(prev.end, item.end)
        else merged.push(item)
      }
      return merged
    })
    .sort((a, b) => a[0].start - b[0].start)
  return { groups, omitted }
}

export function career(x: Data) {
  const { groups, omitted } = intervals(x)
  const summary = groups.map((list) => ({
    业务类别: terms(list[0].name, domains),
    任职段数: list.length,
    ...span(list.reduce((n, r) => n + r.end - r.start + 1, 0)),
  }))
  const phases = groups.flatMap((list, i) => list.map((r) => ({ ...r, i }))).sort((a, b) => a.start - b.start)
  return {
    部门数: groups.length || undefined,
    未纳入段数: omitted || undefined,
    分部门累计: summary,
    连续阶段: phases.map((r) => ({
      业务类别: summary[r.i].业务类别,
      开始: month(r.start),
      截至: month(r.end),
      截至快照仍任职: r.end === day(x.date),
      ...span(r.end - r.start + 1),
    })),
    跨部门同期任职: phases.some((r, i) => i > 0 && phases[i - 1].end >= r.start),
  }
}

const validRows = (x: Data, list: unknown, key: string) => rows(list).filter((r) => day(r[key]) <= day(x.date))
function projects(x: Data) {
  return validRows(x, x.person?.成就信息?.项目经历, '截至')
    .filter((r) => day(r.起始) <= day(r.截至))
    .sort((a, b) => day(a.起始) - day(b.起始))
}
function training(x: Data) {
  return validRows(x, x.person?.能力素质?.培训经历, '日期').sort((a, b) => day(b.日期) - day(a.日期))
}
const reportTopics=(value:unknown)=>terms(value, topics).map(t=>t==='复核'?'审核':t)
const reportRole=(role:string|undefined)=>role==='专业复核'?'专业审核':role
export function projectFacts(x: Data) {
  const list = projects(x)
  if (!list.length) return {}
  const recent = list.slice(-12)
  const byRole = [...new Set(recent.map((r) => allowed(r.角色, roles)))].filter(Boolean)
  return {
    项目记录总数: list.length,
    所列项目按角色: byRole.map((角色) => ({ 角色:reportRole(角色), 项目数: recent.filter((r) => r.角色 === 角色).length })),
    最近项目按起始月: list.slice(-12).map((r) => ({
      起始: when(r.起始),
      最近参与: when(r.截至),
      主题词: reportTopics(r.项目),
      角色: String(r.角色)
        .split('、')
        .filter((v) => roles.includes(v))
        .map(reportRole),
      最近阶段: allowed(r.阶段, ['启动准备', '阶段推进', '阶段交接', '项目收尾', '进行中']),
      投入小时: num(r.小时),
    })),
  }
}
const fields =
  '技术 工程 计算机 管理 法律 法学 经济 财务 金融 会计 审计 统计 信息 数学 工学 基金 证券 期货 风险 英语 外语 安全 教育 研究'.split(
    ' ',
  )
export function fieldsOfStudy(x: Data) {
  return rows(x.person?.基本信息?.教育经历)
    .map((r) => ({
      学历: allowed(r.学历, ['大学', '本科', '硕士', '博士', '专科', '研究生', '高中']),
      学科方向: terms(join(r.专业, r.学位), fields),
    }))
    .filter((r) => r.学历 || r.学科方向.length)
}
export function credentialFields(x: Data) {
  return [...new Set(rows(x.person?.能力素质?.资格).flatMap((r) => terms(r.资格名称, fields)))]
}
export function learning(x: Data) {
  return {
    最近培训: training(x)
      .slice(0, 6)
      .map((r) => ({ 月份: when(r.日期), 主题词: reportTopics(r.技能), 学时: num(r.学时) })),
    最近三项项目实践_不代表全部经历: projectFacts(x).最近项目按起始月?.slice(-3),
  }
}
export function assignments(x: Data) {
  return validRows(x, x.person?.成就信息?.任务登记, '分配日').sort((a, b) => day(b.分配日) - day(a.分配日))
}
export function taskFacts(x: Data) {
  const list = assignments(x)
  const complete = (r: (typeof list)[number]) =>
    r.状态 === '已完成' && day(r.完成日) >= day(r.分配日) && day(r.完成日) <= day(x.date)
  return {
    任务登记数: list.length,
    已完成任务数: list.filter(complete).length,
    任务记录_未与项目关联: list.slice(0, 5).map((r) => ({
      主题词: reportTopics(r.任务名称),
      角色: allowed(r.角色, ['协调人', '经办人', '参与人', '协办人']),
      分配月: when(r.分配日),
      完成月: complete(r) ? when(r.完成日) : undefined,
      核实状态: complete(r) ? '已完成' : '未确认完成',
    })),
  }
}
export function annualGrades(list: (readonly [number, readonly string[]])[]) {
  return list.slice(-4).map(([年度, values]) => ({
    年度,
    登记等级: values.map(
      (v) => allowed(v, ['优秀', '良好', '称职', '基本称职', '不称职', '合格', '不合格', '未登记']) ?? '其他',
    ),
  }))
}
export function monthFacts(x: Data) {
  return rows(x.months)
    .filter(
      (r) => typeof r.月份 === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.月份) && r.月份 < x.date.slice(0, 7),
    )
    .slice(-3)
    .map((r) => ({
      月份: r.月份,
      记录人数: num(r.记录人数),
      人均有效小时: num(r.人均有效小时),
      人均工作日: num(r.人均工作日),
      每工作日有效小时: num(r.每工作日有效小时),
      人均项目小时: num(r.人均项目小时),
      人均学习小时: num(r.人均学习小时),
    }))
}
// Match monthly totals to the same cohort. Older snapshots only have rounded means.
export function hoursComparison(x: Data) {
  return monthComparison(
    monthFacts(x).map((m) => {
      const r = x.facts?.months?.find((row) => row.月份 === m.月份)
      if (!r || !m.记录人数 || r.人数 !== m.记录人数 || typeof r.工时 !== 'number' || typeof r.工作日 !== 'number')
        return m
      return { ...m, 人均工作日: r.工作日 / m.记录人数, 人均有效小时: r.工时 / m.记录人数 }
    }),
  )
}
export function coverage(x: Data) {
  const a = num(x.qualified),
    b = num(x.reviews),
    both = num(x.org?.[2]?.资格与360交集)
  const base = {
    资格人数: a,
    历史测评人数: b,
    同时有360测评人数: both,
    本年有任务登记人数: num(x.org?.[2]?.本年有任务登记人数),
    资格与历史测评且本年有任务人数: num(x.org?.[2]?.资格与历史测评且本年有任务人数),
  }
  if (
    a === undefined ||
    b === undefined ||
    both === undefined ||
    both < 0 ||
    both > Math.min(a, b) ||
    !Number.isFinite(x.count) ||
    a + b - both > x.count
  )
    return base
  return { ...base, 仅资格登记人数: a - both, 仅测评登记人数: b - both, 两类均未登记人数: x.count - a - b + both }
}

// Local-only details use the same scoped snapshot. They are never passed to the model.
export function proofLines(x: Data, id: Key): string[] {
  const lines: string[] = []
  if (['weekly', 'duty', 'travel', 'trip'].includes(id) && x.facts?.year?.length) {
    const y = x.facts.year[0]
    lines.push('扩展日程 · 年内出差 ' + y.出差 + ' 次，休假合计 ' + y.休假 + ' 天')
  }
  if (id === 'cert') for (const r of x.facts?.skills ?? []) lines.push(join('专业技能', r.技能, r.等级, r.最近登记))
  if (id === 'assessment')
    for (const r of x.facts?.evaluation ?? []) lines.push(join(r.来源, r.截至, r.分项, r.均分, r.等级))
  if (['identity', 'service'].includes(id) && x.facts?.position?.length)
    lines.push('现部门任职 ' + x.facts.position[0].现部门月数 + ' 个月')
  if (x.person && ['service', 'identity', 'experience', 'history', 'changes'].includes(id)) {
    for (const list of intervals(x).groups) {
      const total = span(list.reduce((n, r) => n + r.end - r.start + 1, 0))
      lines.push(
        join(
          list[0].name,
          list.map((r) => month(r.start) + ' 至 ' + month(r.end)).join('、'),
          total.天数 + ' 天',
          total.约年 ? '约 ' + total.约年 + ' 年' : '',
        ),
      )
    }
  }

  if (id === 'results')
    for (const r of assignments(x).slice(0, 5))
      lines.push(
        join('单独登记的任务', r.任务名称, r.角色, r.分配日, day(r.完成日) <= day(x.date) ? r.完成日 : null),
      )
  if (id === 'tenure' && x.org?.[0]?.现岗不足三年人数 != null)
    lines.push('现岗不足三年 ' + x.org[0].现岗不足三年人数 + ' 人')
  if (id === 'grades' && x.person)
    for (const r of rows(x.person.成就信息?.历年考核登记)) {
      if (typeof r.年度 === 'number' && r.年度 <= Number(x.date.slice(0, 4))) {
        const records=x.facts?.annual?.filter(row=>row.年度===r.年度 && row.等级===r.登记等级)
        const score=records?.length===1?records[0].分数:null
        lines.push(join(r.年度,r.登记等级,typeof score==='number'?score+' 分':null))
      }
    }
  if (['cert', 'assessment'].includes(id))
    for (const r of training(x).slice(0, 6))
      lines.push(join('培训', r.日期, r.技能, r.学时 == null ? '' : r.学时 + ' 学时'))
  if (['experience', 'history', 'results', 'cert', 'assessment'].includes(id))
    for (const r of projects(x).slice(['cert', 'assessment'].includes(id) ? -3 : -12))
      lines.push(join('项目', r.项目, r.角色, r.起始, r.截至, r.阶段, r.小时 == null ? '' : r.小时 + ' 小时'))
  if (['weekly', 'duty'].includes(id))
    for (const m of monthFacts(x))
      lines.push(
        join(
          m.月份,
          ...Object.entries(m)
            .slice(1)
            .filter(([, v]) => v != null)
            .map(([k, v]) => k + ' ' + v),
        ),
      )
  if (id === 'coverage') {
    const annual=x.facts?.learning?.[0], follow=x.facts?.follow?.[0]
    if (annual?.两者!=null) lines.push(join('年内既参训又参与项目',annual.两者,'在册',x.count))
    if (follow) lines.push(join('9月参训',follow.九月培训,'培训后90天内已参加新项目',follow.新项目,'已满90天',follow.已满观察期))
  }
  if (id === 'rotation')
    for(const row of x.facts?.future??[])if(row.事项==='计划轮岗')lines.push(join(row.年度,'计划轮岗',row.人数))
  if (id === 'weekly') {
    for(const month of monthFacts(x).slice(-2)){
      const row=x.facts?.months?.find(r=>r.月份===month.月份 && r.人数===month.记录人数)
      if(row?.达标组!=null)lines.push(join(row.月份,'日均至少8小时24分',row.达标组,'有记录人数',row.人数))
    }
    const comparison = hoursComparison(x)
    if (comparison)
      lines.push(
        '按人数、工作日、日均依次估算 · ' +
          Object.entries(comparison)
            .filter(([, v]) => v != null)
            .map(([key, v]) => key + ' ' + v)
            .join('，'),
      )
  }
  if (['reviews', 'coverage'].includes(id))
    for (const [k, v] of Object.entries(coverage(x))) if (v != null) lines.push(k + ' ' + v)
  if (id === 'tenure' && x.org?.[0]?.司龄满五年且现岗不足三年 != null)
    lines.push('司龄满五年且现岗不足三年 ' + x.org[0].司龄满五年且现岗不足三年 + ' 人')
  if (['rotation', 'retirement'].includes(id) && x.org?.[1]?.轮岗与预计退休交集 != null)
    lines.push('至次年末计划轮岗与未来三年预计退休交集 ' + x.org[1].轮岗与预计退休交集 + ' 人')
  return lines
}
