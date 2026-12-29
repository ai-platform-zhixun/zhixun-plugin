import { ageAtMonth, serviceYears, engagementSnapshot } from './employee-file.ts'
import { matchSkills, workSignal, type CardFacts } from './employee-cards.ts'
import { performanceReview } from './employee-performance.ts'
import { executiveOverview } from './employee-brief.ts'
import type { FocusProfile } from './focus-reading'
import type { LocalMember } from './LocalRoster'
import { collaborationReading, compareFeedback, readPersonality } from './employee-personality.ts'

type Employee=LocalMember & {family:string;path:number[]}
type Input={profile:FocusProfile;member:Employee;directory:Employee[];catalog:string[][];when:string}
type Table=FocusProfile['sections'][number]['tables'][number]
type Row=Record<string,string>
export const employeeLevels=['精通','熟练','熟悉','了解']
export const employeeTopics=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度']
export {employeeAnswer} from './employee-review.ts'

export function employeeEvidence<T extends Table>(p:{sections:{tables:T[]}[]},index:number){
  const original=p.sections[index].tables
  const ability=p.sections[2].tables
  if(index===2)return ability.filter(t=>['本人申报','技能来源'].includes(t.title))
  if(index===1)return original.filter(t=>['任职历程','轮岗经历'].includes(t.title))
  if(index===4)return original.filter(t=>['年度考核','荣誉与创新'].includes(t.title)).map(t=>t.title!=='年度考核'?t:{
    ...t,rows:t.rows.map(r=>({...r,values:r.values.map((v,i)=>t.columns[i]==='口径'&&v==='年度考核V1'?'年度考核（统一标准）':v)}))
  })
  if(index===3)return original.filter(t=>t.title!=='五因素性格测评'||!original.some(r=>r.title==='性格测评'))
  if(index===6)return [...original,...ability.filter(t=>t.title==='360 评价')]
  return original
}

const text=(v:unknown)=>v==null||v==='—'?'':String(v).trim()
const numeric=(v:unknown)=>{
  const value=text(v).replaceAll(',','')
  return value&&Number.isFinite(Number(value))?Number(value):null
}
const score=(v:unknown)=>{
  const n=numeric(v)
  return n!==null&&n>=1&&n<=5?n:null
}
const records=(t?:Table):Row[]=>t?.rows.map(({values})=>Object.fromEntries(t.columns.map((key,i)=>[key,text(values[i])])))??[]
const names=(s?:string)=>new Set((s??'').split('、').map(text).filter(Boolean))
const ownUse=(m:Employee)=>names(m.currentSkills)
const readSkills=(rows:Row[],m:Employee)=>rows.map(r=>({
  name:r.技能||r.能力,level:r.自评,kind:r.领域||r.类别,months:numeric(r.使用月数??r.月数),last:r.最近使用,
  scene:r.应用场景,active:ownUse(m).has(r.技能||r.能力)
})).filter(s=>s.name).sort((a,b)=>Number(b.active)-Number(a.active)||employeeLevels.indexOf(a.level)-employeeLevels.indexOf(b.level)||b.last.localeCompare(a.last))

// Only compare complete, visible cohorts. No peer identity leaves this selector.
function peerUsage({member:m,directory,catalog}:Input,skills:ReturnType<typeof readSkills>){
  const peers=directory.filter(p=>p.unit===m.unit&&p.department===m.department&&p.job===m.job&&p.family===m.family&&
    p.path.length===m.path.length&&p.path.every((n,i)=>n===m.path[i]))
  if(peers.length<5||peers.some(p=>!p.id||p.record||!ownUse(p).size)||new Set(peers.map(p=>p.id)).size!==peers.length||
    !peers.some(p=>p.id===m.id&&p.currentSkills===m.currentSkills))return
  const relevant=new Set(catalog.filter(([family,job,,need])=>family===m.family&&job===m.job&&['必需','优先'].includes(need)).map(r=>r[2]))
  const entries=skills.filter(s=>s.active&&relevant.has(s.name)).map(s=>({
    name:s.name,level:s.level,number:peers.filter(p=>ownUse(p).has(s.name)).length
  })).sort((a,b)=>a.number-b.number)
  if(!entries.length)return
  const grades=peers.map(p=>p.grade)
  const middle=grades.every(g=>g&&['初级','中级','高级','专家级','见习','助理级'].includes(g))?
    grades.filter(g=>g==='中级').length:undefined
  return {total:peers.length,entries,middle,distinct:entries.find(s=>s.number===1&&['熟练','精通'].includes(s.level))}
}

function readPulse(table?:Table){
  const [,before,after]=table?.columns??[]
  const pulse=records(table).map(r=>({name:r.回访主题,before:score(r[before]),after:score(r[after])})).filter(r=>r.name&&r.after!=null)
  const moves=pulse.filter(p=>p.before!=null&&p.after!==p.before)
  const down=moves.filter(p=>p.after!<p.before!)
  const up=moves.filter(p=>p.after!>p.before!)
  const shift=(ps:typeof moves)=>ps.slice(0,2).map(p=>p.name+'从 '+p.before+' 分'+(p.after!>p.before!?'升至':'降至')+' '+p.after+' 分').join('，')
  const signal=[shift(down),shift(up)].filter(Boolean).join('，')
  const participation=down.some(p=>['工作认同','主动担责'].includes(p.name))
  const message=!pulse.length?'暂无具名回访，跨岗意愿仍需本人确认。':
    !pulse.some(p=>p.before!=null)?'仅有一期回访，无法判断变化。扩大职责前仍需确认本人意愿。':
    (signal||'可比的回访项目均与上期持平')+'。'+(participation?
      '扩大职责前，先了解本人是否愿意长期承担这一方向。现有回访不足以判断离职意向。':
      down.some(p=>p.name==='资源支持')?'若扩大职责，需把资源保障与新增责任一并考虑，避免将支持条件的变化归因于个人。':
      '内部选人仍要单独征询意愿，回访分数不代表本人接受新岗位。')
  return {pulse,before,after,signal,message}
}

function readEffort(section:FocusProfile['sections'][number]&{bars?:[string,number][]},rows:Row[],job:string){
  const hours=rows.map(r=>{
    const total=numeric(r.核实小时),base=numeric(r.净应出勤)
    const rate=total!==null&&total>=0&&base!==null&&base>0?Number((100*total/base).toFixed(1)):null
    return {month:r.月份,total,base,overtime:numeric(r.已含加班),rate}
  }).filter(x=>/^\d{4}-\d{2}$/.test(x.month)).sort((a,b)=>a.month.localeCompare(b.month))
  const latest=hours.at(-1)
  const uses=(section?.bars??[]).filter(([,n])=>Number.isFinite(n)&&n>0).sort((a,b)=>b[1]-a[1])
  const matched=!!latest?.total&&Math.abs(uses.reduce((sum,[,n])=>sum+n,0)-latest.total)<0.01
  const main=matched?uses[0]:undefined
  const month=latest?Number(latest.month.slice(-2))+' 月':''
  const atypical=!!(latest?.total&&main&&main[0]==='管理协调'&&main[1]>latest.total/2&&/工程师|研发|开发/.test(job))
  const finding=!latest||latest.rate===null?'缺少可比的核实工时，无法据此判断可调配时间。':
    atypical?month+'核实的 '+latest.total+' 小时中，'+main![1]+' 小时记在管理协调。按工程师人数估算研发余量可能偏高。追加研发职责前，需核清实际分工与工时归类。':
    month+'投入率为 '+latest.rate+'%'+(main?'，其中'+main[0]+'占 '+main[1]+' 小时':'')+'。'+
      (latest.rate>100?'如需长期支援其他部门，应同步决定原职责由谁承接，避免同一份人力在两边重复计算。':'历史工时不能换算为可借调时间。跨部门共享前，仍需明确原岗保留哪些职责。')
  return {hours,latest,month,uses:matched?uses:[],finding,atypical}
}

// Only job-related evidence enters the leadership paragraph.
function leadershipNote(b:ReturnType<typeof executiveOverview>,p:ReturnType<typeof performanceReview>,
  engagement:ReturnType<typeof engagementSnapshot>,changed:boolean){
  const lead=b.direct?b.direct.name+'登记为“'+b.direct.level+'”，高于部门和公司中位档。':
    b.high?'同事对其'+b.high.name+'的评价高于部门和公司中位数。':''
  const strain=b.work?.rate!=null&&b.work.rate>100
  const falling=engagement.find(e=>e.delta!=null&&e.delta<0)
  if(p.streak>=2)return p.summary+(changed?'可将原岗优势延伸到'+b.area+'，现岗表现需结合转岗后的首个完整考核年度判断。':
    '可纳入'+b.area+'方向的专业骨干培养范围，扩大职责前还要看能否带动团队。')
  if(strain&&falling)return (lead||'目前主要从事'+b.area+'。')+
    '本年饱和度已超过 100%，'+falling.name+'较上期下降 '+(-falling.delta!)+' 分。建议先了解本人发展意愿，再考虑扩大职责。'
  if(b.gap&&b.direct)return lead+'同事对其'+b.gap.name+'的评价低于两者，现阶段更适合发挥'+b.area+'方面的专业优势。'
  if(!p.count&&!b.work)return '新到岗，专业方向为'+b.area+'。当前可按登记技能匹配工作，首个完整考核周期后再评估岗位适应情况。'
  if(changed&&p.tag==='绩效回落')return (lead||'现从事'+b.area+'。')+'上一次绩效回落发生在转岗前，评议现岗表现时应单独看转岗后的工作。'
  if(strain)return (lead||'目前主要从事'+b.area+'。')+'本年饱和度已超过 100%，如需跨部门支援，建议同时调整原有职责。'
  if(falling)return (lead||'目前主要从事'+b.area+'。')+falling.name+'较上期下降 '+(-falling.delta!)+' 分，讨论下一步培养方向时要听取本人意愿。'
  if(!lead)return '当前专业方向为'+b.area+'。'+p.summary+p.advice
  return lead+'可优先考虑'+b.area+'方向的专业岗位。'+(changed?'原岗经验可供参考，现岗表现需分开评估。':'')
}

export function readEmployee(input:Input){
  const {profile:p,member:m,when}=input
  const table=(i:number,title:string)=>p.sections[i]?.tables.find(t=>t.title===title)
  const rows=(i:number,title:string)=>records(table(i,title))
  const jobs=rows(0,'岗位与职责').filter(r=>r.关系==='主岗'&&r.生效日&&(!when||r.生效日<=when)).sort((a,b)=>b.生效日.localeCompare(a.生效日))
  const active=jobs.filter(r=>!r.止日||when&&r.止日>=when)
  const home=active.length===1&&active[0].岗位===m.job&&active[0].部门===m.department?active[0]:undefined
  const previous=home?jobs.find(r=>r.止日&&r.止日<home.生效日):undefined
  const specialty=m.specialty||rows(0,'岗位与专业方向')[0]?.专业方向
  const skills=readSkills(rows(2,'本人申报'),m)
  const counts=employeeLevels.map(level=>skills.filter(s=>s.level===level).length)
  const coverage=home?peerUsage(input,skills):undefined
  const evaluation=compareFeedback(rows(2,'360 评价'))
  const {feedback,radar}=evaluation
  const personality=m.record?undefined:readPersonality(rows(3,'五因素性格测评'),when,rows(3,'性格测评'))
  const isExecutive=!!p.employeeContext&&!m.record
  const performance=performanceReview(rows(4,'年度考核'),when,home?.生效日,isExecutive?p.employeeContext?.performance:undefined)
  const annual=performance.annual
  const awards=rows(4,'荣誉与创新').filter(r=>['表彰','奖励','嘉奖'].includes(r.类型))
  const outputs=isExecutive?[]:rows(4,'已确认的贡献').filter(r=>r.验收==='通过'&&r.成果&&r.验收日&&(!when||r.验收日<=when))
    .sort((a,b)=>b.验收日.localeCompare(a.验收日))
  const current=outputs.filter(r=>home&&r.任职阶段==='现岗'&&r.验收日>=home.生效日)
  const leads=current.filter(r=>r.任务角色==='牵头')
  const featured=leads[0]??current[0]
  const independent=leads.filter(r=>r.履职结论==='独立完成'&&r.任务能力===featured?.任务能力)
  const times=new Set(independent.map(r=>r.验收日)).size
  const leadDates=new Set(leads.map(r=>r.验收日)).size
  const repeated=times>=2&&!!featured?.任务能力
  const reuse=current.some(r=>(numeric(r.复用部门)??0)>0)
  const work=featured?.任务能力||specialty||m.job
  const area=work
  const {pulse,before,after,signal,message}=readPulse(table(6,'敬业度回访对照'))
  const effort=readEffort(p.sections[5],rows(5,'每月投入'),m.job)
  const style=rows(3,'工作中的表现')
  const example=rows(3,'协作事例与建议')[0]
  const peer=coverage?.distinct
  const common=coverage?.entries.find(e=>e.number===coverage.total&&e.name===work)??coverage?.entries.find(e=>e.number===coverage.total)
  const concentration=peer&&coverage?m.department+'同岗 '+coverage.total+' 人中，只有'+p.title+'登记在现岗使用“'+peer.name+'”':''
  const remit=featured?repeated?'建议将'+p.title+'列入“'+area+'”同类专项的牵头人选。':
    leads.length?'选拔'+area+'的专项负责人时，可把'+p.title+'纳入考察范围。':
      '组织需要'+area+'经验时，可考虑'+p.title+'承担专业分工。':
    '目前只能依据'+(outputs.length?'过往经历':'本人登记和任职记录')+'寻找人选，尚不能判断'+p.title+'能否承担现岗同类工作的牵头责任。'
  const proof=featured?(repeated?'转入现岗后，已 '+times+' 次牵头完成“'+work+'”工作并通过验收':'现岗'+(leads.length?'牵头':'参与')+'的《'+featured.成果+'》已通过验收')+'。':''
  const distribution=peer?concentration+'。外部门如需这项经验，优先考虑留岗支援。整岗调出前，需确认原部门有谁能接续。':
    reuse?'已有现岗成果被其他部门采用。优先共享成果，调人还需考虑原岗职责能否由其他人承担。':
    effort.latest?.rate!=null&&effort.latest.rate>100?'最近一个月核实工时已超过净应出勤，跨部门增派职责需同步调整原岗承担的工作。':
    '现有记录无法说明原部门能否释放这个岗位，跨部门调配还需核实接续安排。'
  const collaboration=collaborationReading({personality,evaluation,observed:style,lead:leads.length>0,contribution:!!featured,reused:reuse})
  const detailSummary=remit+proof+distribution+collaboration.boundary
  const placement=!home?'当前主岗归属不清，暂不能把历史经验计入现岗人员储备。':
    repeated&&coverage?.middle!=null&&m.grade==='初级'&&coverage.middle<=1?
    '本部门同岗 '+coverage.total+' 人中，中级有 '+coverage.middle+' 人。'+p.title+'现为初级，已有 '+times+' 次独立牵头并通过验收的经历。补强中级梯队时，可纳入内部培养考察，能否承担更大范围的责任仍需验证。':previous?
    '从'+previous.部门+previous.岗位+'转入'+m.department+'后，'+(current.length?'已有新岗位验收记录。需要衔接两类业务时，可作为内部人选考察。':'尚缺现岗验收记录。原岗经历可用于寻找跨岗人选，现岗承责范围仍需另行判断。'):
    '当前主岗为'+m.job+(specialty?'，专业方向为'+specialty:'')+'。'+(m.initiative?'盘点“'+m.initiative+'”的人力时，应按实际承担的职责核定可用力量。':'暂无跨岗历练依据，跨专业任用还需目标岗位的履职记录。')
  const scope=!featured?'暂无可归到现岗的验收贡献，不能从参与名单推定牵头经历。':
    (repeated?'最近一次牵头的《'+featured.成果+'》通过验收，已在同类工作中多次独立完成交付。':proof)+(leads.length?(reuse?'有成果被其他部门采用，是否扩大授权还要看本人在该成果中的职责。':
      '可考察同类专项牵头。尚无持续复用记录，跨部门推广的成效仍待验证。'):
      '已能看清个人贡献。若考虑扩大到整体牵头，还缺承担最终交付责任的记录。')
  const capability=peer?concentration+'。'+(common?'相比之下，“'+common.name+'”同岗均有登记。':'')+
    '优先核实前者的后备人选，登记集中并不等于无人可替。':
    common?'同岗 '+coverage!.total+' 人均登记使用“'+common.name+'”。这一项无法区分人选，选拔时更应看本人在验收成果中承担的责任。':
    (skills.length?'本人登记了“'+skills.slice(0,2).map(s=>s.name).join('”“')+'”等能力。':'暂无本人登记的能力。')+
      '现有记录不足以判断部门内能否相互替补，不能据此压减岗位。'
  const styleNote=collaboration.note
  const last=annual[0]
  const achievement=last?last.year+' 年考核为“'+last.result+'”。'+(last.period==='原岗'?'这次考核早于现岗任职。'+(current.length?'评议现岗表现时，应另看转岗后通过验收的工作，避免用原岗等级遮蔽新岗位贡献。':'新岗位绩效仍待确认。'):
    last.period==='跨岗年度'?'该年度跨越岗位变动，不能把全年等级归于当前岗位。':
    last.period==='现岗'?'可作为本岗位选人的参考。扩大任用范围还需看拟任职责与本人已承担责任是否一致。':'缺少对应的任职起止时间，不能据此评定现岗表现。'):
    '当前没有可用的年度考核结果，专项验收和奖项不能代替年度绩效。'
  const overview=executiveOverview({context:m.record?undefined:p.employeeContext,job:m.job,family:m.family,
    skills,education:rows(0,'教育经历'),jobs,home,when,specialty,personality,feedback})
  const file=isExecutive?p.employeeContext?.file:undefined
  const age=ageAtMonth(file?.birth,when)
  const archive={file,when,age,started:p.employeeContext?.started,
    groupYears:serviceYears(file?.joined,when),jobYears:serviceYears(home?.生效日,when),
    careerYears:serviceYears(p.employeeContext?.started,when),changes:rows(0,'任职变动'),posts:rows(0,'岗位与职责')}
  const cards:CardFacts=isExecutive?p.employeeContext?.cards??{}:{}
  const workHistory=isExecutive?p.employeeContext?.history??[]:[]
  const matchedSkills=matchSkills(input.catalog,m.family,m.job,skills.map(s=>s.name))
  const loadSignal=workSignal(effort.hours)
  const engagement=engagementSnapshot(pulse)
  const workStats=overview.work
  const workNote=workStats?'本年截至 '+Number(workStats.end.slice(5))+' 月，'+
    (workStats.rate===null?'净应出勤为零，饱和度不计算':'饱和度 '+workStats.rate+'%')+
    '，休假 '+workStats.leave+' 天，出差 '+workStats.trips+' 次、共 '+workStats.days+' 天。'+
    (workStats.rate!=null&&workStats.rate>100?'核实工时超过净应出勤，需结合持续时间判断负荷。':'') : effort.finding
  const registered=overview.top.filter(t=>t.level===overview.top[0]?.level).slice(0,3)
  const strengths=registered.map(t=>t.name).join('、')
  const skillsNote=registered.length?'本人登记为“'+registered[0].level+'”的技能包括'+strengths+'。'+
    (overview.comparisons.some(t=>t.team.value&&t.company.value)?
      '部门和公司中位档按同一技能的登记者计算，未登记者不参与比较。':'同一技能的登记者较少，暂不作跨组织水平判断。'):capability
  const history=rows(2,'技能来源')
  const career=jobs.map(r=>{
    const current=r===home
    const names=current?overview.top.filter(s=>s.active).map(s=>s.name):
      history.filter(s=>s.阶段!=='现岗'&&s.对应经历===r.部门+' · '+r.岗位).map(s=>s.技能)
    return {start:r.生效日.slice(0,7),end:r.止日?.slice(0,7),department:r.部门,job:r.岗位,current,
      skills:[...new Set(names)].filter(n=>n&&!/复验|主责|待办/.test(n)).slice(0,4)}
  })
  const prior=career.find(r=>!r.current&&r.end&&home&&r.end<=home.生效日)
  const direction=previous?'从'+previous.部门+previous.岗位+'转入'+m.department+'，现从事'+overview.area+'。':
    '在'+m.department+'从事'+overview.area+'。'
  const pathway=prior?.skills.length?'曾在'+prior.department+'使用'+prior.skills.slice(0,2).join('、')+'。':''
  const focus=pathway+(strengths?'现岗登记的主要技能有'+strengths+'。':'')+
    (previous?'两段经历可作为衔接'+previous.部门+'与'+m.department+'业务的选人依据。':
    '专业选人可优先考虑'+overview.area+'方向。')
  if(isExecutive&&performance.streak>=2){
    const highlight=performance.series.slice(0,performance.streak).every(a=>a?.period==='原岗')?'原岗':''
    overview.conclusion=overview.conclusion.replace(/^([^。]+。)/,'$1'+highlight+'连续'+(performance.streak===3?'三':'两')+'年优秀。')
  }
  const brief=leadershipNote(overview,performance,engagement,!!previous)
  const summary=isExecutive?overview.conclusion+performance.summary:detailSummary
  const notes=isExecutive?[direction+performance.summary,focus,skillsNote,styleNote,
    performance.summary+performance.advice,workNote,message]:
    [placement,scope,capability,styleNote,achievement,workNote,message]
  return {member:m,overview,archive,engagement,cards,history:workHistory,matchedSkills,loadSignal,brief,performance,career,direction,isExecutive,home,previous,jobs,skills,counts,coverage,annual,awards,outputs,current,leads,leadDates,featured,feedback,radar,personality,gap:evaluation.gap,
    repeated,times,reuse,rating:collaboration.rating,concern:evaluation.concern,coaching:evaluation.pairs.find(p=>p.name==='人才辅导'),
    specialty,pulse,before,after,signal,style,example,summary,notes,remit,distribution,...effort,
    education:rows(0,'教育经历'),certs:rows(0,'资格与证照'),tasks:isExecutive?[]:rows(1,'分工与角色'),visit:rows(6,'回访纪要与后续安排')[0]}
}

export type EmployeeReading=ReturnType<typeof readEmployee>
