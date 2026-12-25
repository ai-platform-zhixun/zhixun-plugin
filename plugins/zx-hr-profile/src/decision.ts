import type { Kind } from './studio.ts'

// Verify the whole guide in readGuide before selecting examples for the current page.
export function chooseExamples(guide: string, audience?: string) {
  if (!audience) return guide
  const hidden = audience.startsWith('hr-') ? '**用人**' : '**发展**'
  return guide.split('\n').filter(line => !line.startsWith(hidden)).join('\n')
}

export function audienceTask(kind: Kind, hr: boolean, overview: boolean) {
  const aim = kind === 'person'
    ? hr
      ? '人力视角。只回答下一步怎么培养。不要只让本人独立负责一项工作。给出与这个维度直接相关的学习办法。综合谈跨阶段的发展路径，能力谈专业判断练习，成就谈如何用交付结果带动别人。标题写从哪种经验向哪种具体能力拓展。解释已有积累为何可作起点，新职责比原来的工作多了哪一步判断，不能说本人缺乏能力。建议给一个有反馈的工作练习，点出下次能独立做出什么、前后哪点不同算进步。'
      : '领导视角。只回答当前怎样用人。标题点出可考虑让本人承担的具体工作。解释过去两项经历的组合对业务哪一步可能有帮助。建议写谁做哪段、产出给谁用，哪项决定由负责人把关或达到何种条件再扩大范围。不要变成考题或培训计划。'
    : hr
      ? '人力视角。围绕人员发展与持续供给。给出值得优先支持的群体、发展机会和下次可以看到的变化。工时问题说明何时需要错峰安排学习、轮岗或支援，避免虚构培训与工时的关系。'
      : '领导视角。开头直说哪件事值得处理或可以先不动。建议给出维持或调整分工、排班、资源的条件。无需动作就写建议暂不调整和重新考虑的信号。'
  const scope = kind === 'person' && overview
    ? '员工综合要让读者认识这个人。首先讲清在哪些业务领域各做了多久、最近转向哪里，选两项前后有联系的工作解释他与只做过当前岗位的人在经历上有哪些差别。领导侧重可在哪两类业务之间发挥作用，人力侧重从原角色到新角色的发展方向。不要只写一项技术操作或工时，不把跨部门任职当作已掌握全部专业。不臆造岗位、项目或权限。'
    : kind === 'org' && overview
    ? '组织概览优先讲近期变化和接续安排。若两者都有依据，在知悉段用短句分别讲清工时变化与交接窗口，不额外分段。交集是人，不等于岗位空缺。没有岗位明细、加班依据或同期比较，不能点名、编接不上岗的数字或说其余方面没有变化。'
    : '用两个有联系的事实支持一条判断。解释事实如何影响当前选择，不能只列履历或复述同一指标。'
  return [aim,scope,
    '标题写成一句能读出建议或变化的话。用专业、清晰的中文，不用“跑通、跑成一版、落在、接着用、或许多一步判断”等含糊说法。称呼用“这位员工”或省略主语。每项建议只用一次建议词，不要以“经历、衔接、轨迹、分工、线索”收尾。直接讲业务。整篇只用最有解释力的两条事实，不提不相关的证书、缺记录或同月巧合。不写免责尾句。建议不设没有依据的达标次数或修改数量。禁用“衔接线索、参与角色以安排为准、验收看、核对复用”。用同事听得懂的短句，少写登记、核实、尚难判断。建议是面向未来的可选做法，可以设计新任务但不能当作已发生的事实。不能只建议查看资料、问本人、做面谈或继续观察。无需为了谨慎而列出相反猜测。拒绝空泛口号。'].join('\n')
}

export function checkAction(kind: Kind, audience: string | undefined, advice: string) {
  if (!audience) return
  if (/(?:建议|可以考虑|不妨).{1,60}(?:建议由|建议让|建议先|建议把)/.test(advice)) throw Error('format')
  const action = advice.replace(/^(?:建议|可以考虑|可考虑|不妨)(?:先|再)?/, '')
  if (/^(?:去|请人力|请主管)?(?:核实|核查|核对|查阅|查询|找出|查|抽看|抽取|抽查|查看|询问|了解|调取|追问|问问|对照.*(?:核实|查看))|[？?]$/.test(action))
    throw Error('format')
  if (kind === 'org') return
  const development = /练|学习|辅导|培养|带教|复盘|反馈|点评|独立.{0,12}(?:能否|反馈|看|是否)|逐步|尝试|自评|结对|请教|改写|训练|从.+到|进步|提升|示范|同事|讨论|自行|对比两|再让|减少提示|下次.{0,8}能|换.{0,6}(?:案例|条件|场景|题)|对比.{1,10}差异|比较.{1,10}差异|单独|脱离|不再依赖/
  const assignment = /安排|分工|让|交给|由|承担|负责|交付|把关|先做|试做|分配|保留|优先|分担|推迟|暂缓|暂不|维持|调配|协助|参与|承接|调[整班]|错开|留出|减少|主笔|起草/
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
