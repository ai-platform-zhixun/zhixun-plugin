import { review360, reviewAnswer } from './review360.ts'
import { leaderView } from './leader.ts'
import { employeeAnswer, employeeEvidence } from './employee-evidence.ts'
import type { Reading } from './executive-reading'
import type { Data } from './analysis'
import { consecutiveReviews, employeeWorkPosition, organizationPosition, scriptedFeedback } from './insight-profile.ts'
import { generateInsightPlot } from './insight-generation.ts'
import { readNamedWorkload } from './insight-workload.ts'
import { canComplete } from './insight-page.ts'
import { rows, type Chart } from './layered-model.ts'
import type { Row } from './layered-cache'

export type DimensionCopy = { title: string; analysis: string; advice: string; evidence: string[] }
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const fmt = (v: number, fraction = 1) => v.toLocaleString('zh-CN', { maximumFractionDigits: fraction })
const pct = (v: number) => v.toFixed(1) + '%'
const point = (value: number, reference: number) => {
  const diff = Number((Number(value.toFixed(1)) - Number(reference.toFixed(1))).toFixed(1))
  return diff ? (diff > 0 ? '高 ' : '低 ') + fmt(Math.abs(diff)) + ' 个百分点' : '接近'
}
const value = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : ''
const finish = (title: string, facts: (string | undefined)[], advice: string, evidence: string[]): DimensionCopy => ({
  title, analysis: facts.filter(Boolean).join(' '), advice, evidence,
})
const compare = (current: number, ref: number, label: string) => {
  const difference = point(current, ref)
  return pct(current) + '，' + label + '为 ' + pct(ref) + '，' +
    (difference === '接近' ? '两者接近。' : '相差' + difference.replace(/^(高|低)/,'') + '。')
}

export function hasDimensionDemo(x: Data, available: boolean, tab: number) {
  return available && tab > 0 && canComplete(x) && (!!x.person || x.path.length === 2)
}

function lastMonths(x: Data) {
  return (x.facts?.months ?? []).filter(row =>
    typeof row.月份 === 'string' && /^\d{4}-\d{2}$/.test(row.月份) && row.月份 < x.date.slice(0, 7),
  ).slice().sort((a,b) => String(a.月份).localeCompare(String(b.月份)))
}

function recentProject(x: Data) {
  return (x.facts?.projects ?? []).find(row => row.项目 && row.分工 && row.进度 === '进行中') ??
    (x.facts?.projects ?? []).find(row => row.项目 && row.分工)
}

export function staffEvidence(x: Data) {
  const p = x.person ?? {}
  const personal = p.基本信息 ?? {}
  const [job, ...older] = rows(p.关键历练?.任职详情)
    .filter(j => j.部门 && j.开始 && j.任职类型 === '主要任职')
    .sort((a,b) => String(b.开始).localeCompare(String(a.开始)))
  const previous = older.find(j => j.部门 !== job?.部门)
  const project = recentProject(x)
  const annual = consecutiveReviews(x)
  const text = annual?.run && annual.run.length >= 2
    ? '最近连续 ' + annual.run.length + ' 年考核良好及以上' + (annual.excellent >= 2 ? '，最近 ' + annual.excellent + ' 年为优秀。' : '。')
    : annual ? annual.latest + ' 年考核为' + annual.latestGrades + '。' +
      (annual.missing ? annual.missing + ' 年缺可比记录。' : '') : ''
  const assignment = project ? '《' + project.项目 + '》中担任' + project.分工 +
    (project.进度 ? '，登记进度为' + project.进度 : '') + '。' : ''
  const projectOutcome = project ? [value(project.评审), value(project.采用)].filter(Boolean).join('、') : ''
  return { personal, job, previous, annual, annualLine: text, assignment, projectOutcome }
}

function employeeDimension(x: Data, tab: number): DimensionCopy {
  const { personal, job, previous, annual, assignment, projectOutcome } = staffEvidence(x)
  const evidence = employeeEvidence(x)
  const jobTitle = value(personal.登记岗位) || '现岗'
  const department = value(personal.部门)
  const tenure = num(personal.现岗整月) ? '现岗任职 ' + fmt(personal.现岗整月) + ' 个月。' : ''
  const domain = value(x.facts?.position?.[0]?.登记专长)
  const transition = previous && job ? '此前在' + previous.部门 + '任职，' + job.开始 + '起登记于' + job.部门 + '。' : ''
  const review = scriptedFeedback(x)
  const last = lastMonths(x).at(-1)
  switch (tab) {
    case 1:
      return finish(department ? department + ' · ' + jobTitle : '现岗与个人背景',
        [tenure, personal.最高学历?'最高学历为'+personal.最高学历+'。':'',evidence.summary.replaceAll('*',''), transition,
          domain ? '当前登记专长为' + domain + '。' : undefined],
        '', ['基本信息 · 当前单位、部门及岗位', '任职详情 · 主岗开始日期', '教育经历 · 按登记学历'])
    case 2:
      return finish(previous && job ? '从' + previous.部门 + '到' + job.部门 + '，职责随岗位调整' : jobTitle+'的项目经历',
        [transition||evidence.career, assignment, !transition&&!evidence.career ? tenure : undefined],
        '', ['任职详情 · 主岗和兼任分别列示', '项目经历及项目角色 · 按员工登记'])
    case 3: {
      const v=review360(x)
      if(v)return finish(v.title,[v.summary.replaceAll('*','')],v.next,[v.source,v.rule,...[...v.records,...v.tagRows].map(row=>row.join(' · '))])
      const skills = (x.facts?.skills ?? []).filter(r => value(r.技能))
      const mastered = [...new Set(skills.filter(r => r.等级 === '掌握').map(r => value(r.技能)))]
      const reviewLine = review.map(r => r.role + ' ' + r.count + ' 人反馈' + r.strength + '。').join(' ')
      return finish(review.length ? (review[0].strength + '是本轮反馈提到的优势') : mastered.length ? '已掌握 '+mastered.length+' 项专业技能' : '岗位技能与项目分工',
        [...evidence.qualifications.map(row=>row.join(' · ')+'。'),mastered.length ? '登记为掌握的技能涉及' + mastered.slice(0,3).join('、') + '。' : undefined,
          assignment, reviewLine || '分角色反馈未登记。'],
        review.length ? review.slice(0,2).map(r => r.role + '反馈中提到' + r.improvement + '。').join(' ') : '能否独立承担交付，还要看项目中实际负责的环节。',
        ['技能、资格及项目分工', ...(review.length ? ['本轮分角色固定反馈 · 与已有测评分项分列'] : [])])
    }
    case 4:
      return finish(annual?.run && annual.run.length >= 2 ? '连续 '+annual.run.length+' 年有可比考核记录' : '年度考核与项目成果',
        [evidence.performance.summary.replaceAll('*',''), ...evidence.awards.map(row=>row.join(' · ')+'。'), assignment, projectOutcome ? '项目评审或采用的登记为' + projectOutcome + '。' : undefined],
        '', ['历年考核 · 缺年和同年等级冲突中止连续计算', '项目阶段、个人角色、评审和采用分别核对'])
    default: {
      const work = employeeWorkPosition(x)
      const chart = generateInsightPlot(x, '', '工作投入', true, '工时为什么变化？')
      const recent = work ? work.latest : undefined
      const line = work && recent ? String(recent.month) + ' 个人饱和度 ' +
        (recent.ref ? compare(recent.work,recent.ref.median,'同部门其他员工中位数') : pct(recent.work) + '。') +
        (work.above >= 2 ? '连续 ' + work.above + ' 个完整月高于部门中位数。' : '') : ''
      return finish(work&&work.above>=2?'连续 '+work.above+' 个月投入高于部门中位数':'近期工作负荷与项目投入', [
        line, chart?.note, num(last?.项目) ? '本期登记项目工时 ' + fmt(last.项目) + ' 小时。' : undefined,
      ], work&&work.above>=3?'连续 '+work.above+' 个月高于同部门中位数，下一轮排班可先分担其固定值守任务。':'',
      ['最近完整月 · 个人及同部门参照的有效工作日', '项目工时与其他时间分开'])
    }
  }
}

function organizationDimension(x: Data, tab: number): DimensionCopy {
  const prep = x.org?.[1] ?? {}
  const month = lastMonths(x).at(-1)
  const internal = month ? organizationPosition(x, String(month.月份)) : undefined
  const current = internal?.current
  const group = internal?.group
  const present = x.status?.在岗
  const biggest = Object.entries(x.org?.[0]?.岗位人数前十 ?? {}).filter(([, count]) => num(count) && count > 0)
    .sort(([, left], [, right]) => Number(right) - Number(left))[0]
  const basics = [
    '在册 ' + fmt(x.count,0) + ' 人' + (num(present) ? '，当日在岗 ' + present + ' 人。' : '。'),
    x.facts?.coverage?.length&&x.count?'硕士和博士共 '+x.facts.coverage.reduce((n,row)=>n+Number(row.硕士||0)+Number(row.博士||0),0)+' 人。':undefined,
    current?.age !== undefined && group?.age !== undefined ? '40 岁以下占年龄有效人员 ' +
      compare(current.age,group.age,'集团整体') : undefined,
  ]
  const plan = prep.快照次日至次年末计划轮岗人数
  const cross = prep.轮岗与预计退休交集
  const year = num(x.transfers) ? '年内已轮岗 ' + x.transfers + ' 人。' : ''
  const planned = num(plan) ? '到 2027 年底计划轮岗 ' + plan + ' 人' +
    (current?.plan != null && group?.plan != null ? '，占在册 ' + compare(current.plan,group.plan,'集团整体') : '。') : '未来轮岗计划未登记。'
  switch (tab) {
    case 1:
      return finish(biggest?biggest[0]+'人数最多，有 '+biggest[1]+' 人':'当前在册 '+fmt(x.count,0)+' 人',
        [...basics, biggest ? '岗位人数最多的是' + biggest[0] + '，共 ' + biggest[1] + ' 人。' : undefined],
        '', ['当前在册、当日在岗', '年龄和学历分母及同快照集团参照'])
    case 2:
      return finish(num(cross) && cross > 0 ? cross+' 人既要轮岗又临近退休，需提前安排交接' : '人员轮岗与退休安排',
        [basics[0], year, planned, num(cross) ? '同时在计划轮岗和预计退休名单中有 ' + cross + ' 人。' : undefined],
        num(cross)&&cross?'这 '+cross+' 人的交接应在轮岗前完成，避免退休前再交接一次。':'', ['实际轮岗按年内去重', '未来轮岗与退休按各自时间范围统计'])
    case 3: {
      const trained = month?.培训人数
      const involved = month?.项目人数
      const both = month?.同月培训项目人数
      return finish(num(both) && both > 0 ? both+' 人在培训当月参与项目' : '专业资格与项目实践',
        [num(x.qualified) && x.count > 0 ? fmt(x.qualified,0) + ' 人有资格登记，占在册 ' + pct(x.qualified / x.count * 100) + '。' : undefined,
        num(trained) && num(involved) ? month?.月份 + ' 培训 ' + trained + ' 人、参与项目 ' + involved + ' 人。' : undefined,
        num(both) ? '其中 '+both+' 人既参加培训，也参与项目。' : undefined],
        '', ['资格登记 · 按人去重', '培训、项目、交集 · 最近完整月相同范围'])
    }
    default: {
      const working = current && internal ? '最近完整月本部门折算工时饱和度 ' +
        compare(current.work,internal.work,'集团内部门中位数') : ''
      const breakdown = generateInsightPlot(x, '', '工作投入', true, '工时为什么变化？')
      const named = current && month ? readNamedWorkload(x, String(month.月份), current.work) : []
      const people = named.length && current
        ? '部门内投入较高的是' + named.map(r => r.name + '（' + pct(r.ratio) + '）').join('、') +
          '，均高出本部门 ' + pct(current.work) + ' 至少 8 个百分点。'
        : undefined
      return finish(current?'本部门饱和度 '+pct(current.work)+(named.length?'，有 '+named.length+' 人负荷较高':''):'近期工作负荷与出差情况', [
        working, breakdown?.note, people,
        num(month?.出差次数) ? month?.月份 + ' 登记出差 ' + month.出差次数 + ' 次。' : undefined,
      ], named.length?'先看'+named[0].name+'下个月的值班和项目安排，避免两个任务同时需要到场。':'',
      ['完整月工时 ÷（有效工作日 × 7 小时）', '同层中位数和集团加权参照分列'])
    }
  }
}

export function dimensionInsight(x: Data, tab: number) {
  return x.person ? employeeDimension(x, tab) : organizationDimension(x, tab)
}

export function dimensionQuestions(person: boolean, tab: number) {
  const questions = person ? [
    ['现岗职责和专业背景如何衔接？', '最近一次转岗后有什么变化？'],
    ['最近一次转岗后有什么变化？', '这位员工在当前项目中负责哪些环节？'],
    ['360评价中，哪些表现得到认可？', '哪些反馈能看出担当精神？', '360评价里，大家看法一致吗？'],
    ['历年考核表现怎么样？', '这位员工在当前项目中负责哪些环节？'],
    ['这位员工的工时饱和度在部门处于什么水平？', '本期工时变化主要来自哪里？'],
  ] : [
    ['学历和年轻化在集团处于什么位置？', '怎样核对工作组和管理覆盖？'],
    ['谁需要优先安排轮岗交接？', '部门的轮岗计划和集团相比如何？'],
    ['培训与项目实践有多少交集？', '如何核对培训后的应用情况？'],
    ['部门工时饱和度处于什么位置？', '哪些员工投入较高？', '本期工时变化主要来自哪里？'],
  ]
  return questions[tab - 1] ?? []
}

export function dimensionAnswer(x: Data, tab: number, question: string) {
  const review=reviewAnswer(review360(x),question)
  if(review)return review
  const reply = x.person && employeeAnswer(employeeEvidence(x), question)
  if (reply) return reply.map(text => text.replaceAll('*', ''))
  if (x.person && /评价|360|反馈/.test(question)) {
    if (x.model === '1.3') return ['分角色反馈未登记。', '现有专项测评未区分上级、同级和下级，无法按评价来源作答。']
    const feedback = scriptedFeedback(x)
    if (feedback.length) return [
      '分角色反馈与待发展项',
      ...feedback.map(r => r.role + ' ' + r.count + ' 人。肯定点是' + r.strength + '。关注' + r.improvement + '。'),
    ]
  }
  const dim = x.person
    ? /考核|成果/.test(question) ? 4
      : /转岗|任职变化|项目分工|负责什么/.test(question) ? 2
      : /优势|技能|反馈/.test(question) ? 3
      : /饱和|工时|投入/.test(question) ? 5 : tab
    : /学历|年轻|工作组/.test(question) ? 1
      : /轮岗|交接/.test(question) ? 2
      : /培训|实践/.test(question) ? 3
      : /饱和|工时|投入/.test(question) ? 4 : tab
  const result = dimensionInsight(x, dim)
  return [result.title, result.analysis, '关注：' + result.advice]
}

// Only compare values from the same chart and one declared measure.
export function chartFinding(card: Chart, date: string) {
  if (!card.rows.length || /示例|身份|个人信息|家庭|汇报|联络/.test(card.title)) return
  const type = card.cols[0]
  if (!type) return
  const metric = card.cols.find(k => /^(工时|小时|学时|项目数|月数|合计|有效工时|[一-龥]*(人数|次数|条数|件数))$/.test(k))
  if (!metric) return
  const valid = card.rows.flatMap(row => {
    const label = value(row[type]) || (type === '年度' && num(row[type]) ? String(row[type]) : '')
    const amount = row[metric]
    return label && num(amount) && amount >= 0 ? [{ label, amount }] : []
  })
  const unit = /工时|小时/.test(metric) ? ' 小时' : metric === '学时' ? ' 学时' : metric === '月数' ? ' 个月' :
    metric.endsWith('人数') ? ' 人' : metric.endsWith('次数') ? ' 次' : metric.endsWith('条数') ? ' 条' : metric.endsWith('件数') ? ' 件' : metric === '项目数' ? ' 项' : ''
  if (/月份|年月|^年度$/.test(type)) {
    const period = type === '年度' ? /^\d{4}$/ : /^\d{4}-\d{2}$/
    const mentioned = valid.filter(row => period.test(row.label) && row.label < date.slice(0,type === '年度' ? 4 : 7))
    const periods = mentioned.filter(row => mentioned.filter(r => r.label === row.label).length === 1)
      .sort((a,b) => b.label.localeCompare(a.label))
    if (!periods.length) return
    const [latest, prior] = periods
    const delta=prior?latest.amount-prior.amount:0
    const fact=latest.label+' 的'+metric+'为 '+fmt(latest.amount)+unit+
      (prior?delta===0?'，与 '+prior.label+' 持平。':'，比 '+prior.label+(delta>0?' 增加 ':' 减少 ')+fmt(Math.abs(delta))+unit+'。':'。')
    const label=prior?metric+(latest.amount===prior.amount?'持平':latest.amount>prior.amount?'增加':'减少'):''
    return {fact,label,rule:'取该图最近两个有记录的完整期间，按同一指标比较。'}
  }
  if (!/类别|分类|类型|年龄|阶段|等级|分工|组织|部门|目的地|岗位|分组|领域|进度/.test(type) || !valid.length ||
    valid.some(row => /合计|集团整体|累计|含下属/.test(row.label))) return
  const [first, second] = valid.slice().sort((a,b) => b.amount - a.amount)
  const fact=first.label+'的'+metric+'为 '+fmt(first.amount)+unit+
    (second?first.amount===second.amount?'，与'+second.label+'并列。':'，比'+second.label+'多 '+fmt(first.amount-second.amount)+unit+'。':'。')
  const label=first.amount>0&&unit&&!first.label.includes('/')&&first.label.length<=10&&!/未登记|未分类|暂无|未填|其他|合计|不详/.test(first.label)
    ?first.label+' '+fmt(first.amount)+unit.trim():''
  return {fact,label,rule:'按图内同一指标比较各分类，显示数值最高的一项。'}
}

// Prefer a finding from this panel. Only use the chart's own measure for comparison.
export function chartGroupInsight(x: Data, tab: number, group: string, cards: Chart[], note = '', profile?:Reading): DimensionCopy {
  const evidence=cards.filter(c=>!/示例|个人信息|家庭|联络/.test(c.title)).map(c=>c.title).slice(0,5)
  const signals=profile?.coverage?.panels[tab-1]?.filter(s=>s.panel===group)??[]
  const facts=Array.from(new Set(signals.map(s=>s.fact)))
  const chart=cards.map(c=>chartFinding(c,x.date)).find(Boolean)
  const copy=(title:string,detail:string,action='')=>finish(title,[detail],action,
    [...new Set([...signals.map(s=>s.source+' · '+s.rule),...evidence,...(!evidence.length&&!signals.length?[group]:[])])])
  const v=x.person&&tab===3?profile?.review??review360(x):undefined
  if(v&&/测评|反馈|评分/.test(group))return copy(v.title,v.strength+v.contrast,v.next)
  const work=tab===(x.person?5:4)?leaderView(x):undefined
  if(work){
    const {now,prev,month,baseline}=work
    if(/差旅|出行|请假|休假|出勤|出差|接手/.test(group)){
      const trips=num(now.data.出差次数)?now.data.出差次数:undefined
      const leave=num(now.data.休假)?now.data.休假:undefined
      const info=[trips!=null?'出差 '+fmt(trips)+(x.person?' 次':' 人次'):'',leave!=null?'休假 '+fmt(leave)+(x.person?' 天':' 人天'):''].filter(Boolean)
      if(facts.length||info.length)return copy(signals[0]?.label||month+'出差与休假',
        facts[0]||month+info.join('，')+'。'+(chart?.fact??''))
    }
    if(/投入分布|时间分配|项目工时|新增工时/.test(group)&&num(now.data.项目)&&now.hours>0){
      const title='项目占当月工时的 '+pct(100*now.data.项目/now.hours)
      const delta=prev&&num(prev.data.项目)?now.data.项目-prev.data.项目:undefined
      return copy(title,month+'共投入 '+fmt(now.hours)+' 小时，项目用时 '+fmt(now.data.项目)+' 小时'+
        (delta===undefined?'':delta===0?'，与上月持平':'，比上月'+(delta>0?'增加 ':'减少 ')+fmt(Math.abs(delta))+' 小时')+'。')
    }
    if(/工时与|饱和|作息|月度明细/.test(group)){
      const ref=x.person?baseline?.median:x.path.length&&x.facts?.coverage?.length?118.5:undefined
      const comparison=x.person?'同部门其他员工中位数':'集团平均水平'
      const rank=ref==null?'':point(now.rate,ref)==='接近'?'，与'+comparison+'持平':'，比'+comparison+point(now.rate,ref)
      const change=prev?point(now.rate,prev.rate):''
      return copy(month+'饱和度 '+pct(now.rate)+rank,month+'日均工作 '+now.daily.toFixed(2)+' 小时。'+
        (prev?'上月饱和度 '+pct(prev.rate)+'，本月'+(change==='接近'?'与上月接近':'比上月'+change)+'。':'')+
        (facts.find(t=>t.includes('连续'))??''))
    }
  }
  if(x.person&&/绩效|考核|近期表现/.test(group)){
    const e=profile?.employee??employeeEvidence(x)
    return copy(e.performance.tag,e.performance.summary.replaceAll('*','')+(e.award?e.award.join(' · ')+'。':''))
  }
  if(facts.length)return copy(signals[0].label,facts.slice(0,2).join(' '))
  if(chart)return copy(chart.label||group,chart.fact)
  const d=profile?.dimensions[tab-1]
  if(x.person&&/培训|学习|课程|资格/.test(group)){
    const e=profile?.employee??employeeEvidence(x)
    const line=e.qualifications.filter(row=>/资格/.test(group)?row[0].includes('资格'):!row[0].includes('资格'))
    if(line.length)return copy(line[0][1],line.map(row=>row.join(' · ')).join('。')+'。')
  }
  if(x.person&&/项目|工作经历|分工|历练/.test(group)){
    const task=rows(x.person.成就信息?.个人贡献)[0]
    if(task?.事项)return copy(String(task.事项),[task.分工,task.个人贡献,task.进展].filter(Boolean).join('，')+'。')
  }
  const local=note&&!/核对|口径|点击|只统计|仅统计|按.*计算/.test(note)?note:''
  if(d)return copy(group,local||d.summary.replaceAll('*',''))
  const fallback=dimensionInsight(x,tab)
  return copy(group,local||fallback.analysis)
}
