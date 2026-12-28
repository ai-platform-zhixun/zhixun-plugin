import type { FocusProfile } from './focus-reading'
import type { LocalMember } from './LocalRoster'

type Employee=LocalMember & {family:string;path:number[]}
type Input={profile:FocusProfile;member:Employee;directory:Employee[];catalog:string[][];when:string}
type Table=FocusProfile['sections'][number]['tables'][number]
type Row=Record<string,string>
export const employeeLevels=['精通','熟练','熟悉','了解']
export const employeeTopics=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度']
export const leaderQuestions=['哪些工作可以考虑这位员工？','跨部门调配要考虑什么？','当前绩效能说明什么？','能否扩大牵头范围？']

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

function compareFeedback(rows:Row[]){
  const feedback=rows.filter(r=>r.轮次&&r.能力&&['同事','上级','下级'].includes(r.来源)&&
    (numeric(r.人数)??0)>=(r.来源==='上级'?1:3)&&score(r.组均值)!=null)
  const axes=[...new Set(feedback.map(r=>r.能力))]
  const pairs=axes.map(name=>{
    const ratings=feedback.filter(r=>r.能力===name)
    const value=(source:string)=>score(ratings.find(r=>r.来源===source)?.组均值)
    return {name,manager:value('上级'),peer:value('同事')}
  })
  const radar=axes.length>=3&&axes.length<=8&&new Set(feedback.map(r=>r.轮次)).size===1&&
    rows.filter(r=>r.来源==='上级'||r.来源==='同事').length===axes.length*2&&
    pairs.every(p=>p.manager!==null&&p.peer!==null)?
    pairs.map(p=>({name:p.name,manager:p.manager!,peer:p.peer!})):[]
  return {feedback,radar}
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
  const {feedback,radar}=compareFeedback(rows(2,'360 评价'))
  const annual=rows(4,'年度考核').filter(r=>r.结果&&/^\d{4}$/.test(r.年度)&&(!r.发布日||!when||r.发布日<=when)).map(r=>({
    year:r.年度,result:r.结果,period:!home?'任期待核':r.年度+'-12-31'<home.生效日?'原岗':r.年度+'-01-01'<home.生效日?'跨岗年度':'现岗'
  })).sort((a,b)=>b.year.localeCompare(a.year))
  const awards=rows(4,'荣誉与创新').filter(r=>['表彰','奖励','嘉奖'].includes(r.类型))
  const outputs=rows(4,'已确认的贡献').filter(r=>r.验收==='通过'&&r.成果&&r.验收日&&(!when||r.验收日<=when))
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
  const area=m.initiative&&specialty?.includes(m.initiative)?m.initiative:specialty||work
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
    reuse?'已有成果被其他部门持续采用。可先在采用部门推广已有做法，再决定是否需要人员长期调入。':
    effort.latest?.rate!=null&&effort.latest.rate>100?'最近一个月核实工时已超过净应出勤，跨部门增派职责需同步调整原岗承担的工作。':
    '现有记录无法说明原部门能否释放这个岗位，跨部门调配还需核实接续安排。'
  const summary=remit+proof+distribution
  const placement=!home?'当前主岗归属不清，暂不能把历史经验计入现岗人员储备。':
    repeated&&coverage?.middle!=null&&m.grade==='初级'&&coverage.middle<=1?
    '本部门同岗 '+coverage.total+' 人中，中级有 '+coverage.middle+' 人。'+p.title+'现为初级，已有 '+times+' 次独立牵头并通过验收的经历。补强中级梯队时，可纳入内部培养考察，能否承担更大范围的责任仍需验证。':previous?
    '从'+previous.部门+previous.岗位+'转入'+m.department+'后，'+(current.length?'已有新岗位验收记录。需要衔接两类业务时，可作为内部人选考察。':'尚缺现岗验收记录。原岗经历可用于寻找跨岗人选，现岗承责范围仍需另行判断。'):
    '当前主岗为'+m.job+(specialty?'，专业方向为'+specialty:'')+'。'+(m.initiative?'盘点“'+m.initiative+'”的人力时，应按实际承担的职责核定可用力量。':'暂无跨岗历练依据，跨专业任用还需目标岗位的履职记录。')
  const scope=!featured?'暂无可归到现岗的验收贡献，不能从参与名单推定牵头经历。':
    (repeated?'最近一次牵头的《'+featured.成果+'》通过验收，已在同类工作中多次独立完成交付。':proof)+(leads.length?(reuse?'有成果被持续采用，跨部门推广可把本人列入专业负责人选。':
      '可考察同类专项牵头。尚无持续复用记录，跨部门推广的成效仍待验证。'):
      '已能看清个人贡献。若考虑扩大到整体牵头，还缺承担最终交付责任的记录。')
  const capability=peer?concentration+'。'+(common?'相比之下，“'+common.name+'”同岗均有登记。':'')+
    '优先核实前者的后备人选，登记集中并不等于无人可替。':
    common?'同岗 '+coverage!.total+' 人均登记使用“'+common.name+'”。这一项无法区分人选，选拔时更应看本人在验收成果中承担的责任。':
    (skills.length?'本人登记了“'+skills.slice(0,2).map(s=>s.name).join('”“')+'”等能力。':'暂无本人登记的能力。')+
      '现有记录不足以判断部门内能否相互替补，不能据此压减岗位。'
  const gap=[...radar].sort((a,b)=>Math.abs(b.manager-b.peer)-Math.abs(a.manager-a.peer))[0]
  const styleNote=gap&&Math.abs(gap.manager-gap.peer)>=1?
    '在“'+gap.name+'”上，上级评价 '+gap.manager.toFixed(1)+' 分，同事评价 '+gap.peer.toFixed(1)+' 分。若拟扩大到跨团队统筹，需结合平级协作成果判断，单看主管意见会遗漏重要分歧。':
    style.length?'工作观察显示“'+(style.find(r=>r.情境==='协作')??style[0]).观察结果+'”。从专业分工转向团队管理，还需带队结果支持，个人工作习惯无法证明管理能力。':
    '暂无核准的行为观察，不宜据此判断跨团队协作或带队能力。'
  const last=annual[0]
  const achievement=last?last.year+' 年考核为“'+last.result+'”。'+(last.period==='原岗'?'这次考核早于现岗任职。'+(current.length?'评议现岗表现时，应另看转岗后通过验收的工作，避免用原岗等级遮蔽新岗位贡献。':'新岗位绩效仍待确认。'):
    last.period==='跨岗年度'?'该年度跨越岗位变动，不能把全年等级归于当前岗位。':
    last.period==='现岗'?'可作为本岗位选人的参考。扩大任用范围还需看拟任职责与本人已承担责任是否一致。':'任职期间尚待核实，不能据此评定现岗表现。'):
    '当前没有可用的年度考核结果，专项验收和奖项不能代替年度绩效。'
  const notes=[placement,scope,capability,styleNote,achievement,effort.finding,message]
  return {member:m,home,previous,jobs,skills,counts,coverage,annual,awards,outputs,current,leads,leadDates,featured,feedback,radar,
    specialty,pulse,before,after,signal,style,example,summary,notes,remit,distribution,...effort,
    education:rows(0,'教育经历'),certs:rows(0,'资格与证照'),tasks:rows(1,'分工与角色'),visit:rows(6,'回访纪要与后续安排')[0]}
}

export type EmployeeReading=ReturnType<typeof readEmployee>
export function employeeAnswer(x:EmployeeReading,question:string,tab:number){
  if(/调配|借调|调出|跨部门支援/.test(question))return [x.distribution,x.finding]
  if(/扩大|带队|统筹|牵头/.test(question))return [x.notes[1],x.notes[3]]
  if(/选人|人选|考虑这位|适合|用人/.test(question))return [x.summary]
  const i=[/基本|学历|身份|岗位/,/经历|历练|背景/,/能力|专业|技能/,/风格|性格|偏好/,/成就|成果|绩效|奖惩|贡献/,/工作投入|工时|出差|加班/,/敬业|体验|意愿/].findIndex(re=>re.test(question))
  return [x.notes[i>=0?i:tab-1]??x.summary]
}
