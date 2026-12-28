import type { Meaning } from './demo-catalog'

export const axes = ['专业判断','执行落实','沟通协作','主动担当','改进创新','风险意识'] as const
export type ReviewGroup = {
  label: string
  count: number
  scores: number[]
  original?: string
  summary?: string
  praise?: string
  suggestion?: string
}
export type ReviewSignal = {
  label: string
  meaning: Meaning
  rule: string
  fact: string
  axis: number
  kind: 'strength' | 'behavior' | 'attention' | 'fact'
  example?: string
}

// These phrases refer to the approved, positive part of this round's feedback.
// Never classify a development goal, a job title, or a project outcome as praise.
const traits = [
  {
    label: '判断准确', ask: /专业判断|判断力|分析能力|研判能力/,
    actions: [
      ['善于权衡', /讲清各自的影响|说明方案的利弊|讲清不同方案的取舍/],
      ['善抓重点', /说清业务验证的重点|指出问题的关键|能抓住关键/],
      ['判断及时', /很快判断|判断及时|及时判断/],
      ['定位问题准', /问题定位得准|定位到问题根源/],
      ['善用对比分析', /比较做得细|把开盘和连续交易分开看|分开分析比较有用/],
    ],
  },
  {
    label: '执行力强', ask: /执行落实|执行力|落实能力/,
    actions: [
      ['善于分工', /工作分得很清楚|分工清楚|分工明确|把任务拆到人/],
      ['授权骨干带队', /给骨干独立带队的机会|让骨干独立负责/],
      ['按期交付', /按期完成|按期交付|按计划投用|按约定时间交付/],
      ['跟进到底', /逐项跟到交付|跟进到问题解决/],
      ['推进有序', /分批落实|分批更换设备时步骤清楚|按节点拆开/],
      ['能独立模拟巡检', /模拟巡检已经能自己完成/],
    ],
  },
  {
    label: '善于协作', ask: /沟通协作|沟通能力|协调能力|协作能力|带教能力/,
    actions: [
      ['交接清楚', /交接及时清楚|交代清楚了|交代得很细|交接时能把来龙去脉讲清楚/],
      ['善于协调', /及时协调|协调到位|三方配合顺畅|提前协调各方/],
      ['讲解清楚', /步骤便于跟随|步骤便于执行|把操作要点讲清楚/],
      ['重视带教', /带着新人逐步练习|示范后让新人独立操作/],
    ],
  },
  {
    label: '有担当精神', ask: /担当|主动性|主动担责|敢担责|责任心|主动接手|主动补位/,
    actions: [
      ['主动补位', /主动补位|主动补上空缺/],
      ['主动接手', /职责交叉的事项会主动接手/],
      ['及时补救', /发现了撤单测试遗漏，补得很及时|发现问题后及时补救/],
      ['主动争取实践', /主动申请实操/],
      ['主动牵头', /主动牵头|主动承担牵头/],
      ['独立牵头', /由他独立主持|独立牵头|首次牵头按期交付|第一次牵头就按期完成/],
      ['遇事敢担责', /主动承担责任|出现问题时先承担责任/],
    ],
  },
  {
    label: '善于改进', ask: /改进创新|创新能力|创新意识|改进能力|优化流程/,
    actions: [
      ['善于简化流程', /简化流程|交接已经缩短|合并了重复步骤/],
      ['敢试新办法', /愿意试用简化办法|新规则已开始试跑|先小范围试用/],
      ['善于总结经验', /整理成可复用的清单|整理成操作指引/],
    ],
  },
  {
    label: '风险意识强', ask: /风险意识|风险识别|风险防范|风险敏感/,
    actions: [
      ['善查遗漏', /发现了撤单测试遗漏|发现容易遗漏|识别交易测试遗漏|指出容易漏测|检查减少了遗漏|找到了两个薄弱环节/],
      ['把关细致', /核对得仔细|核对得很细|日期差异发现得很及时|材料不全的申请都退回|逐项核对关键条件/],
      ['提前预警', /提前提醒相关人员|提前提示潜在风险/],
      ['应对有预案', /提前准备了备用方案|提前演练过应急方案/],
    ],
  },
] as const

// Preserve only observed clauses. A request for the future cannot substantiate a tag.
function positiveComments(group: ReviewGroup) {
  const text = group.label === '上级' ? group.original : group.summary
  const lines = [text, group.praise].flatMap(value => {
    if (!value) return []
    const observed = value.split(/建议|希望|下一[步次]|下次|下轮|今后|还需|但|不足|有待|需要|应当|最好|请其|请他|请她|期待|要加强|尽快|宜由/)[0]
    return observed.split(/[。！？；\n]/).map(line => line.trim().replace(/[，、]$/, ''))
      .filter(line => line && !/不(?!全的申请)|未|无法|没有|仍需|还要|计划让|很少|缺乏|有待|并非|应该|尽量|有时会漏|能否|若能|如果|假如|争取做到|下期/.test(line.replaceAll('不同','')))
  })
  return [...new Set(lines)]
}

export function askAxis(text: string) {
  return traits.findIndex(t => t.ask.test(text))
}

export function reviewTraits(groups: ReviewGroup[], scores: number[], gaps: number[]) {
  const sorted = axes.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a])
  const positive: ReviewSignal[] = []
  const actions: ReviewSignal[] = []
  const evidence = groups.map(group => ({group, lines:positiveComments(group)}))
  const scoresByRole = (i:number) => groups.map(g=>g.label+' '+g.scores[i]+' 分').join('、')
  for (const i of sorted) {
    if (gaps[i] >= 8 || scores[i] < 80) continue
    const trait = traits[i]
    const before=actions.length
    for (const [label, pattern] of trait.actions) {
      const sources = evidence.flatMap(({group,lines})=>{
        const line = lines.find(v=>pattern.test(v))
        if (!line || group.scores[i] < 80) return []
        return [group.label+(group.label==='上级'?'评语':'反馈')+'提到，'+line+'。']
      })
      if (!sources.length) continue
      actions.push({ label, axis:i, kind:'behavior', meaning:'达标', example:sources[0],
        fact:sources.join('')+axes[i]+'综合 '+scores[i]+' 分。',
        rule:'本轮反馈肯定了这一行为。对应分项综合分和反馈组评分均不低于 80 分，组间分差小于 8 分。' })
    }
    if (groups.length >= 2 && scores[i] >= 90) {
      positive.push({ label:trait.label, axis:i, kind:'strength', meaning:'达标',
        rule:'至少两组有效评价，'+axes[i]+'按人数加权达到 90 分，组间分差小于 8 分。',
        fact:axes[i]+' '+scores[i]+' 分。'+scoresByRole(i)+'。'+(actions[before]?.example??'') })
    }
  }
  return {positive, actions}
}
