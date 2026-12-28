import { isNoAction } from './reading-sections.ts'
import type { Kind } from './studio.ts'

// Verify the whole guide in readGuide before selecting examples for the current page.
export function chooseExamples(guide: string, audience?: string) {
  if (!audience) return guide
  const hidden = audience.startsWith('hr-') ? '**用人**' : '**发展**'
  return guide.split('\n').filter(line => !line.startsWith(hidden)).join('\n')
}

export function audienceTask(kind: Kind, hr: boolean, overview: boolean) {
  const role = kind === 'person'
    ? hr
      ? '人力视角。用这位员工做过的事说明下一步值得培养什么。若确有合适机会，只给一个具体练习，讲清下次能自己完成哪一步算进步。不编造短板，不做面试。'
      : '领导视角。说明这位员工的经历对哪件工作有用。先概括人的专业积累或实际表现。若有合适的任务，仅在关注段建议具体分工。不要写成培训计划。'
    : hr
      ? '人力视角。判断编制与岗位要求是否匹配，给出调配或培养的优先范围和条件。单月压力不能证明长期缺人。'
      : '领导视角。先说明是否需要调整编制、授权或培养投入，再用事实说明影响范围和改判条件。不要布置项目执行、设备运维或具体班次。'
  const context = !overview ? '' : kind === 'person'
    ? '综合看职业经历，抓住过去和现在两种工作之间的联系。用具体工作告诉主管这段经历可以用在哪儿，不要缩到某个统计步骤。'
    : '组织概览只汇报最影响安排的一件事，按紧迫性选择。计划轮岗和预计退休可能涉及同一人，时间未必相撞。不能推断岗位接不上或有人加班。'
  return [role, context, '标题讲人或变化，把人话放在前面。禁止用“值得关注、需关注、先核实、应重视”作总结。用主动句，避免“由其经办、由其协调、以研究分析角色参与”等档案语言。只在有依据时采用案例中的建议方式，案例不能证明当前需要行动。称呼用“这位员工”或省略主语。不写本人、该员工、相关、赋能、抓手、场景、闭环、衔接、口径取舍、推进、交付、复盘反馈。'].join('\n')
}

export function checkAction(kind: Kind, audience: string | undefined, advice: string) {
  if (!audience || isNoAction(advice)) return
  if (/(?:建议|可以考虑|不妨).{1,60}(?:建议由|建议让|建议先|建议把)/.test(advice)) throw Error('format')
  const action = advice.replace(/^(?:建议|可以考虑|可考虑|不妨)(?:先|再)?/, '')
  if (/^(?:去|请人力|请主管)?(?:核实|核查|核对|查阅|查询|找出|查|抽看|抽取|抽查|查看|询问|了解|调取|追问|问问|对照.*(?:核实|查看))|[？?]$/.test(action))
    throw Error('format')
  if (/接入部门.{0,6}试做|试接.{0,6}产品线|支援人天|记录.{0,8}人天|备用线路复测|设备切换计划|安排回退|排定替班|再排替班/.test(action)) throw Error('format')
  if (kind === 'org') return
  const development = /带队|带领|传授|辅导|跟岗|实操|试讲|讲解|先写|再由|让同事|改成|说清|讲清|重做|示例|试一|跟着|带着|教|自己|不用提醒|独自|试着|学会|练|学习|辅导|培养|带教|复盘|反馈|点评|独立.{0,12}(?:能否|反馈|看|是否|讲|做|写|判断|完成|分析)|逐步|尝试|自评|结对|请教|改写|训练|从.+到|进步|提升|示范|同事|讨论|自行|对比两|再让|减少提示|下次.{0,8}能|换.{0,6}(?:案例|条件|场景|题)|对比.{1,10}差异|比较.{1,10}差异|单独|脱离|不再依赖/
  const assignment = /统筹|协调|审阅|起草|执笔|牵头|交给|主讲|分给|接手|交由|请这位员工|请他|安排|分工|让|交给|由|承担|负责|交付|把关|先做|试做|分配|保留|优先|分担|推迟|暂缓|暂不|维持|调配|协助|参与|承接|调[整班]|错开|留出|减少|主笔|起草/
  if (!(audience.startsWith('hr-') ? development : assignment).test(action)) throw Error('format')
}

type Month = { 月份: string | number | null; 记录人数?: number | null; 人均工作日?: number | null; 人均有效小时?: number | null }
function period(m?: Month) {
  if (!m || typeof m.月份 !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m.月份)) return
  const { 记录人数: n, 人均工作日: d, 人均有效小时: h } = m
  if (n == null || d == null || h == null || !Number.isSafeInteger(n) || n <= 0 ||
    !Number.isFinite(d) || d <= 0 || d > 31 || !Number.isFinite(h) || h < 0 || h > d * 24) return
  const [year, month] = m.月份.split('-').map(Number)
  return { n, d, h, month, index: year * 12 + month, rate: h / d }
}

// Ordered substitution N × days × daily hours. Inputs are rounded cohort averages, not payroll totals.
export function monthComparison(months: Month[]) {
  const a = period(months.at(-2)), b = period(months.at(-1))
  if (!a || !b || b.index !== a.index + 1) return
  const total = b.n * b.h - a.n * a.h
  const count = (b.n - a.n) * a.h
  const days = b.n * (b.d - a.d) * a.rate
  const daily = total - count - days
  const share = days / total
  const percent = (ratio: number) => Math.round(ratio * 1000) / 10
  const clock = (rate: number) => {
    const minutes = Math.round(rate * 60)
    return Math.floor(minutes / 60) + '小时' + minutes % 60 + '分'
  }
  return {
    上月: a.month, 本月: b.month,
    总小时变化约: Math.round(total),
    总变化约万小时: Math.abs(total) >= 10000 ? Math.round(total / 100) / 100 : undefined,
    总变化约百分比: a.h > 0 ? percent(total / (a.n * a.h)) : undefined,
    人数影响约小时: Math.round(count), 工作日影响约小时: Math.round(days), 日均影响约小时: Math.round(daily),
    工作日占变化约百分比: Math.abs(total) >= 1 && share >= 0 && share <= 1 ? percent(share) : undefined,
    人均工作日变化约天: Math.round((b.d - a.d) * 100) / 100,
    上月每天约: clock(a.rate), 本月每天约: clock(b.rate), 日均变化约分钟: Math.round((b.rate - a.rate) * 60),
  }
}

// Cited numbers also need the right unit. Keep the most recent explicit basis within a clause.
export function assertHoursBasis(text: string, totalDelta: number) {
  // Calendar days affect the monthly sum, not the daily mean.
  if (/日均.{0,8}(?:上升|增加|升高|略升).{0,6}(?:由|因为|来自|源于)工作日(?:增加|变多)|工作日(?:增加|变多).{0,4}(?:导致|使得|带来)日均/.test(text.replace(/\s+/g, '')))
    throw Error('format')
  for (const clause of text.replace(/\s+/g,'').split(/[，,；。！？]/)) {
    for (const match of clause.matchAll(/(\d+(?:\.\d+)?)(万)?(?:个?小时|工时|(?<=万))/g)) {
      const label = clause.slice(0,match.index).match(/人均|平均每人|每人|日均|每天|每工作日|总量|总(?:有效)?(?:工时|小时)|工时总数/g)?.at(-1)
      if (!label || /总/.test(label)) continue
      const amount=Number(match[1])*(match[2]?10000:1)
      if(amount>31*24 || (amount>24 && /日均|每天|每工作日/.test(label)) ||
         (match[2] && amount>0 && Math.abs(amount-Math.abs(totalDelta))<51)) throw Error('format')
    }
  }
}
