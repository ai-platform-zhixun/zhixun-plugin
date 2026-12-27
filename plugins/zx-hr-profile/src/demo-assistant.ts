import {isOrg,type Meaning,type Topic,type Story} from './demo-catalog.ts'
import {flow,fork,promptFor,recipeOf,scopeRows,signalError,signalFor,weekDays,withSignal,type Plan} from './demo-rules.ts'

export const examples:{topic:Topic;text:string}[]=[
  {topic:'load',text:'找出连续三个月日均工时达到 8.5 小时的员工，标红预警'},
  {topic:'performance',text:'找出连续三年优秀、首次带队并完成验收的员工'},
  {topic:'education',text:'只看博士学历员工，按月刷新'},
  {topic:'handover',text:'一年内退休且还需要验证岗位交接的员工，标黄关注'},
  {topic:'application',text:'按部门统计成果应用率，达到 60% 标绿'}
]

// Match only scenarios supported by the offline catalog. Never execute user text.
function identify(q:string):[Topic,number]|undefined{
  if(/学历|硕士|博士|硕博/.test(q))return ['education',/占比|比例/.test(q)?1:0]
  if(/交接|带教|退休|接替|演练|接手/.test(q))return ['handover',/交接|待验证|接替/.test(q)?2:/带教|演练|接手/.test(q)?1:0]
  if(/工时|负荷|加班|排班/.test(q))return ['load',/人数|多少人/.test(q)?2:/连续|持续|负荷|预警|加班/.test(q)?1:0]
  if(/成果|采纳率/.test(q))return ['application',/率|比例|占比/.test(q)?2:/采纳|应用/.test(q)?1:0]
  if(/绩效|考核|带队|优秀|牵头/.test(q))return ['performance',/交付率|验收率/.test(q)?3:/交付|验收/.test(q)?2:/带队|牵头/.test(q)?1:0]
}

const reviewFocus:Record<Topic,string>={
  education:'按毕业日期和基准日核对最高学历，同一员工只计一次。',
  performance:'对照三年考核、首次牵头和项目验收，区分首次带队与已完成交付。',
  load:'连续性按完整月份核对。工时信号需要结合排班和请假记录判断。',
  handover:'区分参加演练、完成巡检和独立主持恢复，证据缺失时保留待验证。',
  application:'按成果编号去重。已试用、获奖和已正式采纳需要分开统计。'
}
export function colorAdvice(p:Plan){
  if(p.condition)return {kind:p.signals[p.focus].kind,text:'条件命中时采用所选业务含义，未命中和待核对保留原始判断。'}
  const stage=recipeOf(p).stages[p.focus]
  const configured=p.signals[p.focus]
  if(stage.unit&&configured.kind!=='事实'&&!signalError(p)){
    return {kind:configured.kind,text:'沿用已设置的条件 '+configured.op+' '+configured.limit+stage.unit+'，未触发时保留统计值。'}
  }
  const kind=stage.meaning??'事实'
  if(p.topic.startsWith('portrait:'))return {kind,text:'按画像记录核对。'+stage.rule}
  const reason:Record<Meaning,string>={
    事实:stage.unit?'当前是统计值，没有管理目标时只记录事实。':'该字段描述客观情况，不据此评价员工。',
    达标:'已有可核验的考核或验收记录，满足条件时标为达标。',
    关注:'需要跟进带队支持或交接安排，先核实情况。',
    预警:'连续高负荷提示排班风险，优先安排核查。'
  }
  return {kind,text:reason[kind]}
}
export function pickSamples(p:Plan){
  const seen=new Set<string>()
  return scopeRows(p).filter(row=>{
    const key=isOrg(row.subject)?row.subject:row.values[p.focus]
    if(seen.has(key))return false
    seen.add(key)
    return true
  }).map(row=>row.subject)
}
export function reviewAdvice(p:Plan,rows:Story[]){
  const uncertain=rows.filter(row=>/不足|待核对|未见|待验证/.test(row.values[p.focus]))
  const marked=rows.filter(row=>signalFor(p,row,p.focus))
  const findings=uncertain.length?'优先核对'+uncertain.map(row=>row.subject+'（'+row.values[p.focus]+'）').join('、')+'。':''
  const colored=p.signals[p.focus].kind==='事实'?'':marked.length+' 项触发「'+p.signals[p.focus].kind+'」。'
  return findings+colored+(reviewFocus[p.topic]??'逐项核对画像原文、记录对象与适用范围。')
}
export function preflight(p:Plan,reviewed:number,total:number){
  const errors:string[]=[]
  const missing=flow(p)[p.focus].fields.filter(f=>!p.inputs.includes(f))
  const off=p.names.filter((_,i)=>!p.enabled[i])
  if(missing.length)errors.push('缺少字段：'+missing.join('、'))
  if(off.length)errors.push('已停用：'+off.join('、'))
  if(!total||reviewed!==total)errors.push('样本尚未全部复核')
  if(signalError(p))errors.push(signalError(p))
  if(p.frequency==='定时'&&!p.time)errors.push('未选执行时间')
  return errors
}

type Proposal={plan:Plan;source:Plan;error?:never}|{error:string;plan?:never;source?:never}
export function propose(text:string,plans:Plan[],origin?:Plan):Proposal{
  const q=text.trim().replaceAll('％','%').replace(/\s+/g,'')
  const candidates=plans.filter(p=>p.id===p.topic)
  const exact=candidates.find(p=>p.names[p.focus]===q)
  const intent=identify(q)
  const base=origin??exact??(intent&&candidates.find(p=>p.topic===intent[0]&&p.focus===intent[1]))
  if(!base)return {error:'暂未匹配到可用规则。请描述学历、绩效、工时、交接或成果应用。'}
  const {topic,focus}=base
  const stage=flow(base)[focus]
  const durations=Array.from(q.matchAll(/([零一二三四五六七八九十两\d]+)个?(年|月)/g))
  if(topic==='performance'&&durations.some(([,n,unit])=>unit!=='年'||!['三','3'].includes(n))){
    return {error:'持续高绩效采用 2023 至 2025 年连续三年优秀的口径。'}
  }
  if(topic==='load'&&(durations.some(([,n,unit])=>unit!=='月'||!['三','3'].includes(n))||
    Array.from(q.matchAll(/(\d+(?:\.\d+)?)小时/g)).some(([,n])=>Number(n)!==8.5))){
    return {error:'目前的持续高负荷规则仅支持连续 3 个完整月、月日均工时达到 8.5 小时。'}
  }
  const colors:Meaning[]=[]
  if(/预警|标红|红色/.test(q))colors.push('预警')
  if(/关注|标黄|黄色/.test(q))colors.push('关注')
  if(/达标|标绿|绿色/.test(q))colors.push('达标')
  if(/灰色|仅事实|标灰/.test(q))colors.push('事实')
  if(colors.length>1)return {error:'一条标签只能设置一种含义，请分开描述。'}
  const baseName=base.names[focus]
  let plan=fork(base,focus,'proposal')
  const suggestedName:Record<string,string>={
    '持续高负荷':'连续三个月高负荷','首次带队已交付':'优秀骨干首次带队交付',
    '持续高绩效':'连续三年考核优秀','一年内退休':'未来一年退休人员'
  }
  let title=suggestedName[baseName]??baseName+'（自定义）'
  if(topic==='education'&&focus===0){
    if(/博士/.test(q)&&!/硕士|硕博/.test(q)){plan.degree='仅博士';title='博士学历'}
    else if(/仅硕士|只看硕士/.test(q)){plan.degree='仅硕士';title='硕士学历'}
    else if(/硕博|硕士及以上/.test(q))plan.degree='硕士及以上'
  }
  if(topic==='education'&&focus===1&&/博士|仅硕士/.test(q)&&!/硕士及以上|硕博/.test(q)){
    return {error:'占比标签引用已有的学历判定。请先确定员工学历标签的统计口径。'}
  }
  const number=q.match(/(-?\d+(?:\.\d+)?)(%|人|项)/)
  if(number&&number[2]!==stage.unit)return {error:'给出的数值单位与所选规则不一致，请核对统计对象。'}
  if(number&&/(?:高于|低于|超过|大于|小于|[<>])[-\d]/.test(q)&&!/不低于|不高于|不超过/.test(q)){
    return {error:'目前支持包含临界值的条件，请使用“大于等于”或“小于等于”。'}
  }
  if(stage.unit&&colors.length&&colors[0]!=='事实'&&!number)return {error:'请给出触发阈值和单位，例如达到 60% 标绿。'}
  const kind=colors[0]??(number?'达标':stage.meaning??'事实')
  plan=withSignal(plan,{kind,op:/小于等于|不超过|不高于|至多|≤|<=|以下/.test(q)?'≤':'≥',limit:number?.[1]??''})
  const issue=signalError(plan)
  if(issue)return {error:issue}
  if(/手动/.test(q))plan.frequency='手动'
  else if(/每日|每天|每周|每月|按月|定时/.test(q)){
    plan.frequency='定时'
    plan.cycle=/每日|每天/.test(q)?'每日':/每周/.test(q)?'每周':'每月'
    plan.day=plan.cycle==='每周'?Math.max(1,weekDays.findIndex(w=>q.includes(w))+1):Number(q.match(/每月(\d+)[日号]/)?.[1]??1)
    const time=q.match(/(\d{1,2})[:：](\d{2})/)
    if(time)plan.time=time[1].padStart(2,'0')+':'+time[2]
    if(plan.day<1||plan.day>31||!/^([01]\d|2[0-3]):[0-5]\d$/.test(plan.time))return {error:'请核对执行日和时间。'}
  }
  const subject=scopeRows(plan).find(r=>q.includes(r.subject))
  if(subject)plan.scope=subject.subject
  if(/只看事实|不要建议/.test(q))plan.purpose='只看事实'
  const used=new Set(plans.map(p=>p.names[p.focus]))
  let unique=title
  for(let i=2;used.has(unique);i++)unique=title+' '+i
  plan.names[focus]=unique
  plan.enabled=base.enabled.map((v,i)=>i===focus||v)
  plan.prompt=promptFor(plan)
  return {plan,source:base}
}
