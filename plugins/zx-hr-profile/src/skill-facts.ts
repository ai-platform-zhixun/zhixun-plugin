import type { Data } from './analysis'
import { story } from './employeeStory.ts'
import { readingKeys } from './methods.ts'
import {
  career,
  annualGrades,
  projectFacts,
  hoursComparison,
  learning,
  monthFacts,
  panelTerms,
  taskFacts,
} from './reading.ts'
import type { Key } from './studio.ts'

// Only send controlled terms and numeric aggregates from the same revision as the visible cards.
function grades(x: Data) {
  const annual = story(x).annual.filter(([year]) => year < Number(x.date.slice(0, 4)))
  const [latest, previous] = annualGrades(annual).reverse()
  const single = (r: typeof latest) =>
    r?.登记等级.length === 1 && r.登记等级[0] !== '未登记' && r.登记等级[0] !== '其他'
  if (!single(latest) || !single(previous) || latest.年度 !== previous.年度 + 1) return
  const rows = annual.filter(([year]) => year < previous.年度).reverse()
  let streak = 1
  for (const [year, values] of rows) {
    if (year !== previous.年度 - streak || values.length !== 1 || values[0] !== previous.登记等级[0]) break
    streak++
  }
  const recent = [previous, latest].map((r) => {
    const matching = x.facts?.annual?.filter((a) => a.年度 === r.年度) ?? []
    const score = matching.length === 1 && matching[0].等级 === r.登记等级[0] ? matching[0].分数 : null
    return {
      年度: r.年度,
      等级: r.登记等级[0],
      分数: typeof score === 'number' && Number.isFinite(score) ? score : undefined,
    }
  })
  return {
    最近两次考核: recent,
    此前连续年数: streak,
    此前连续等级: recent[0].等级,
    此前起始年: previous.年度 - streak + 1,
  }
}
export function skillKeys(x: Data, method: string | undefined, selected: Key[], hr: boolean): Key[] {
  const has = (id: Key) => selected.includes(id)
  if (
    method === 'hr-contribution' &&
    has('grades') &&
    (!hr || !has('results') || !taskFacts(x).已完成任务数) &&
    grades(x)
  )
    return ['grades']
  // A multi-year overlap cannot be assigned to one specific year's cohort.
  if (method === 'hr-staffing' && has('rotation') && skillFacts(x, 'rotation', hr)) return ['rotation']
  if (method === 'hr-competency' && has('cert') && skillFacts(x, 'cert', hr)) return ['cert']
  if (method === 'hr-position' && has('service') && typeof x.person?.基本信息?.现岗整月 === 'number') return ['service']
  if (method === 'hr-org-capability' && has('coverage') && skillFacts(x, 'coverage', hr)) return ['coverage']
  return readingKeys(x, method, selected)
}
function percent(n: number, base: number) {
  return Math.round((1000 * n) / base) / 10
}
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export function skillFacts(x: Data, id: Key, hr: boolean) {
  const f = x.facts
  if (id === 'grades') return grades(x)
  if (id === 'service' && x.person) {
    const b = x.person.基本信息
    if (count(b?.司龄整月) && count(b?.现岗整月) && b.现岗整月 <= b.司龄整月)
      return {
        司龄整年: Math.floor(b.司龄整月 / 12),
        司龄月: b.司龄整月,
        现岗月: b.现岗整月,
        现岗位业务: career(x).连续阶段.find((r) => r.截至快照仍任职)?.业务类别,
      }
  }
  if (id === 'cert') {
    const skills = (f?.skills ?? [])
      .flatMap((r) => {
        const keywords = panelTerms('技能', r.技能)?.replaceAll('复核', '审核')
        const level =
          typeof r.等级 === 'string' && ['了解', '熟悉', '掌握', '精通', '熟练'].includes(r.等级) ? r.等级 : undefined
        return keywords && level ? [{ 技能关键词: keywords, 登记等级: level }] : []
      })
      .slice(0, 6)
    const facts = learning(x)
    if (skills.length || facts.最近三项项目实践_不代表全部经历?.length)
      return {
        登记技能: skills,
        培训: facts.最近培训.slice(0, 3).map((r) => r.主题词),
        近期项目: facts.最近三项项目实践_不代表全部经历?.map((r) => ({ 主题: r.主题词, 实际分工: r.角色 })),
      }
  }
  if (id === 'results') {
    const tasks = taskFacts(x).任务记录_未与项目关联.filter((t) => t.完成月 && t.角色)
    if (tasks.length) return { 本人已完成任务: tasks.map(({ 角色, 主题词, 完成月 }) => ({ 角色, 主题词, 完成月 })) }
  }
  if (id === 'results' && !taskFacts(x).已完成任务数) {
    const work = projectFacts(x).最近项目按起始月?.slice(-2)
    if (work?.length)
      return { 有记录的项目分工_不代表成果归属: work.map((r) => ({ 主题: r.主题词, 实际分工: r.角色 })) }
  }
  if (id === 'rotation') {
    const year = Number(x.date.slice(0, 4)) + 1
    const entry = f?.future?.find((r) => r.年度 === year && r.事项 === '计划轮岗')
    const n = entry?.人数,
      total = x.org?.[1]?.快照次日至次年末计划轮岗人数
    if (count(n) && count(total) && n <= total && total <= x.count && x.count > 0)
      return {
        次年: year,
        次年计划轮岗人数: n,
        占在册百分比: percent(n, x.count),
        今年剩余时间计划轮岗人数: total - n,
        至次年末未来计划轮岗人数: total,
      }
  }
  if (id === 'coverage') {
    const follow = f?.follow?.[0],
      learners = follow?.九月培训,
      starts = follow?.新项目
    if (hr && count(learners) && learners > 0 && learners <= x.count && count(starts) && starts <= learners)
      return {
        培训月份: 9,
        培训人数: learners,
        培训后最多观察天数: 90,
        截至快照已参加新项目人数: starts,
        占参训百分比: percent(starts, learners),
        部分人员参训尚未满观察期: count(follow?.已满观察期) && follow.已满观察期 <= learners ? follow.已满观察期 < learners : undefined,
      }
    const both = f?.learning?.[0]?.两者
    if (count(both) && x.count > 0 && both <= x.count)
      return { 今年既参训又参加项目人数: both, 占在册百分比: percent(both, x.count) }
  }
  if (id === 'weekly' && hr && hoursComparison(x)) {
    const months = monthFacts(x)
      .slice(-2)
      .map((r) => {
        const m = f?.months?.find((a) => a.月份 === r.月份 && a.人数 === r.记录人数)
        if (!count(m?.人数) || !m.人数 || !count(m.达标组) || m.达标组 > m.人数) return
        return { 月份: r.月份, 人数: m.达标组, 占比百分数: percent(m.达标组, m.人数) }
      })
    if (months.length === 2 && months.every(Boolean))
      return { 日均至少8小时24分的员工: months, 人均每天变化约分钟: hoursComparison(x)?.日均变化约分钟 }
  }
  if (id === 'duty') {
    const [a, b] = monthFacts(x).slice(-2)
    const serial = (m: typeof a) => Number(String(m.月份).slice(0, 4)) * 12 + Number(String(m.月份).slice(5))
    if (!a || !b || serial(b) - serial(a) !== 1) return
    const [p, q] = [a, b].map((m) => f?.months?.find((r) => r.月份 === m.月份 && r.人数 === 1))
    if (
      !p ||
      !q ||
      typeof p.工作日 !== 'number' ||
      typeof q.工作日 !== 'number' ||
      p.工作日 <= 0 ||
      q.工作日 <= 0 ||
      typeof p.工时 !== 'number' ||
      typeof q.工时 !== 'number'
    )
      return
    const round = (n: number) => Math.round(n * 10) / 10
    return {
      前月: p.月份,
      后月: q.月份,
      总工时变化约小时: round(q.工时 - p.工时),
      工作日变化天: q.工作日 - p.工作日,
      工作日影响约小时: round(((q.工作日 - p.工作日) * p.工时) / p.工作日),
      每天变化约分钟: Math.round(60 * (q.工时 / q.工作日 - p.工时 / p.工作日)),
      项目变化小时: typeof q.项目 === 'number' && typeof p.项目 === 'number' ? round(q.项目 - p.项目) : undefined,
    }
  }
}
export function assertBrief(v: { title: string; analysis: string; advice: string }, sources: Key[]) {
  const body = [v.title, v.analysis, v.advice].join(' ').replace(/\s+/g, '')
  if (
    /登记能力|登记技能集中|登记的能力|能力集中在分析、|两类经历覆盖广|有用武之地|较实在的|岗位间延续|当前商品段/.test(
      v.title,
    ) ||
    /核对|核实|复核|查证|待确认|请确认|进一步确认|请检查|查验|检查依据|调阅|抽查|调取|回访|查阅档案/.test(body) ||
    /^(?:建议|请(?!假)|优先安排|下次|下一次|先让|先请)|(?:可以|可考虑|可先|可试着|不妨|建议|宜)(?:考虑)?(?:先|试着)?(?:请|让|交由|交给|安排|负责|由|承担|把|挑|选)|可交给|可由|可让|交给这位员工|先挑出|下次让/.test(
      v.title,
    ) ||
    /^(?:建议|可以考虑|不妨)/.test(v.analysis) ||
    (!sources.includes('grades') && /考核.{0,12}(?:优秀|良好|称职|升至|提高|上升|下降)/.test(body)) ||
    /(?:轮岗|退休).{0,12}(?:个岗位空缺|个空缺|岗位接不上)|(?:工时|打卡).{0,10}(?:效率降低|效率下降|积极性差)/.test(body)
  )
    throw Error('format')
}
