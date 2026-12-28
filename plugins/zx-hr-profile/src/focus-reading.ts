import { skillDecision,skillRows,workloadRows } from './review-evidence.ts'
import { shortRole,deriveStructure } from './structure-review.ts'
import { bandNames, professionalSummary, share, staffingReply, sum } from './staffing.ts'
import { diagnose, fullCount, staffingSignal } from './org-reading.ts'
import type { Role, Signals } from './org-reading'

export type FocusProfile = {
  employeeContext?:import('./employee-brief').EmployeeContext
  title:string
  count?:number
  sections:{title:string;heading?:string;detail?:string;tables:{title:string;columns:string[];rows:{values:(string|number|null)[]}[]}[]}[]
  insights?:Signals
}
export type Assessment={judgment:string;evidence:string;action:string}
type Segment = Assessment & {label:string;values:[string,number][]}

const describe=(judgment:string,evidence:string,action:string):Assessment=>({judgment,evidence,action})
const top=<T,>(rows:T[],score:(row:T)=>number)=>[...rows].sort((x,y)=>score(y)-score(x))[0]
const amount=(n:number)=>n.toLocaleString('zh-CN')+' 人'
const pct=(n:number,count:number)=>count?Number((100*n/count).toFixed(1))+'%':'—'
const qualified=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v)&&v>=0
const family=(s:string)=>s.replace(/^人工智能(产品|应用|评测)/,'$1')

function readPlan(p:FocusProfile){
  const table=p.sections[1]?.tables.find(t=>t.title==='年度规划')
  const names=table?.rows.map(r=>r.values[0])??[]
  const plans=new Map<number,Map<string,number>>()
  if(!table||!names.length||names.some(v=>!v||typeof v!=='string')||new Set(names).size!==names.length)return plans
  table.columns.forEach((label,i)=>{
    const year=label.match(/^(\d{4})\s*年$/)
    if(!year)return
    const rows=new Map<string,number>()
    for(const {values} of table.rows){
      const n=values[i]
      if(!qualified(n))return
      rows.set(String(values[0]),n)
    }
    plans.set(Number(year[1]),rows)
  })
  return plans
}

const grades=['部门管理','专家','高级','中级','初级']
function staffing(p:FocusProfile){
  const {facts:f}=p.insights!
  const n=p.count??0
  const groups:Segment[]=[]
  if(!n)return groups
  const add=(label:string,values:[string,number][],reading:Assessment)=>{
    const known=values.reduce((sum,[,k])=>sum+k,0)
    if(!known||known>n||values.some(([,k])=>!qualified(k)))return
    if(known<n)values.push(['待核',n-known])
    groups.push({label,values,...reading})
  }
  const signal=staffingSignal(p.insights!,n)
  const {levels,ladder,staffing:policy}=p.insights!.team
  if(policy&&sum(policy.bands)>0){
    const {bands,reference}=policy
    const total=sum(bands)
    const above=reference&&100*bands[2]>(reference[2]+5)*total
    const middleGap=reference?Number((reference[1]-100*bands[1]/total).toFixed(1)):0
    const evidence=above&&middleGap>0?
      '中级人员占 '+share(bands[1],total)+'，比参考比例低 '+middleGap+' 个百分点。'+
      (bands[1]?'在册专业人员中，中级与初级及以下人数为 '+bands[1]+' 比 '+bands[2]+'。':'目前没有中级人员。'):
      professionalSummary(policy)
    const title=above?'初级及以下占专业人员 '+share(bands[2],total):'高级及以上占专业人员 '+share(bands[0],total)
    groups.push({label:'职级',values:bandNames.map((label,i)=>[label,bands[i]]),...describe(title,
      evidence,
      above?'优先对照各岗位的中级人数要求，只有任职评估达标才考虑职级调整。':'职级比例不能反映岗位余量，暂不据此增减编制。')})
  }else if(fullCount(levels,n)){
    const [heads,experts,high,middle,junior]=levels
    const gap=signal.gradeGap
    const core=top(ladder??[],r=>r.levels[1]+r.levels[2])
    add('职级',grades.map((label,i)=>[label,levels[i]]),gap?describe(
      family(gap.label)+'暂无中级人员',
      '共 '+amount(gap.count)+'，专家和高级人员合计 '+amount(gap.levels[1]+gap.levels[2])+'，初级 '+amount(gap.levels[4])+'。',
      '若岗位有明确的中级人数下限，优先考虑内部培养或同专业调配。'):describe(
      '专家和高级人员占 '+pct(experts+high,n),
      core&&core.levels[1]+core.levels[2]>0?family(core.label)+'有专家 '+amount(core.levels[1])+'、高级 '+amount(core.levels[2])+'。':
        '部门管理 '+amount(heads)+'，中级 '+amount(middle)+'，初级 '+amount(junior)+'。',
      '是否需要调整职级配置，取决于各岗位的任职要求。'))
  }
  const rows=f.roles??[]
  const lead=top(rows,r=>r.fresh)
  const young=f.ages[0],senior=f.ages[2]
  const {ageFlag:concentrated,older:succession,senior:aging}=signal
  const age=describe(
    sum(f.ages)!==n?'45 岁及以上已登记 '+amount(senior)+'，年龄资料不全':concentrated?'45 岁及以上占 '+pct(senior,n):aging?aging.label+'的 45 岁及以上人员占比较高':'35 岁以下占 '+pct(young,n),
    sum(f.ages)!==n?'已登记年龄 '+amount(sum(f.ages))+'，暂不判断各年龄段占比。':succession?family(succession.label)+'共 '+amount(succession.n)+'，没有 35 岁以下员工。':
      aging?aging.label+'有 '+amount(aging.facts.ages[2])+'达到 45 岁，占该组织的 '+pct(aging.facts.ages[2],aging.count)+'。':
      '35 岁以下 '+amount(young)+'，45 岁及以上 '+amount(senior)+'。',
    '年龄构成本身不说明岗位缺人，人员调整应依据岗位空缺和任职要求。')
  const ages=()=>add('年龄',[['35 岁以下',young],['35 至 44 岁',f.ages[1]],['45 岁及以上',senior]],age)
  if(concentrated||aging||succession)ages()
  const fresh=f.fresh
  const positionTable=p.sections[1]?.tables.find(t=>t.title==='岗位配置')
  const roleHistory=positionTable?.rows.find(r=>r.values[0]===lead?.label)?.values[positionTable.columns.indexOf('其中有入职前经历')]
  const joiners=lead&&lead.fresh>0
  const period='近三年入职'
  const text=joiners?family(lead.label)+'共 '+amount(lead.n)+'，'+amount(lead.fresh)+'为集团新人'+
      (qualified(roleHistory)&&roleHistory>0&&roleHistory<=lead.fresh?'，其中 '+amount(roleHistory)+'有入职前经历。':'。'):
    '集团新人 '+amount(fresh)+'，占在册人数的 '+pct(fresh,n)+'。'
  if(qualified(fresh)&&fresh<=n)add('入职年限',[['入职不足三年',fresh],['三年及以上',n-fresh]],
    describe(fresh===0?'近三年无新入职员工':fresh*2===n?'半数员工为集团新人':period+'占 '+pct(fresh,n),
      text,
      joiners?'区分已有同类经验和首次从事该岗位的员工，培养投入优先支持专业评定确认的短板。':'入职时间不能代替岗位经验，培养投入以评定结果为准。'))
  if(!concentrated&&!aging&&!succession)ages()
  add('性别',[['男',f.men],['女',f.women]],describe(
    '男性 '+amount(f.men)+'，女性 '+amount(f.women),
    '分别占在册人数的 '+pct(f.men,n)+' 和 '+pct(f.women,n)+'。',
    '结合岗位分布观察构成，不按性别判断胜任。'))
  // Match the aggregate suppression rule at the read boundary, including for follow-up questions.
  if(n>=8&&qualified(f.party)&&Math.min(f.party,n-f.party)>=3){
    const eligible=(p.insights?.children??[]).filter(c=>c.count>=8&&c.facts.party!=null&&Math.min(c.facts.party,c.count-c.facts.party)>=3)
    const rate=(c:typeof eligible[number])=>Number(c.facts.party)/c.count
    const max=top(eligible,rate),min=top(eligible,c=>-rate(c))
    const spread=max&&min&&rate(max)>rate(min)
    add('党员分布',[['党员',f.party],['其他',n-f.party]],describe('党员占 '+pct(f.party,n),
      spread?max.label+' '+pct(Number(max.facts.party),max.count)+'，'+min.label+' '+pct(Number(min.facts.party),min.count)+'。':
      '本期汇总 '+amount(n)+'，其中党员 '+amount(f.party)+'。',
      spread?'结合各组织人数和统计覆盖核对分布差异。':'仅显示群体统计，结合部门规模核对分布。'))
  }
  return groups
}

// Compare the authorized establishment with each planning horizon. Only current vacancies subtract freezes.
export function assess(p:FocusProfile,requested?:number){
  const {facts:f,children}=p.insights!
  const count=p.count??0
  const roles=f.roles??[]
  const plans=readPlan(p)
  const years=Array.from(plans.keys()).sort((a,b)=>a-b)
  const year=requested&&plans.has(requested)?requested:years[1]??years[0]
  const plan=plans.get(year),current=plans.get(years[0])
  const balance=f.slots-f.frozen-count
  const keys=new Set([...Array.from(plan?.keys()??[]),...roles.map(r=>r.label)])
  const rows=Array.from(keys,label=>{
    const r=roles.find(k=>k.label===label)
    return {label,slots:r?.slots??0,n:r?.n??0,target:plan?.get(label)??null,short:r?.short??0,over:r?.over??0}
  })
  const target=plan?Array.from(plan.values()).reduce((a,b)=>a+b,0):null
  const absent=rows.find(r=>(current?.get(r.label)??0)>0&&!r.slots)
  const capacity=p.insights!.team.capacity
  const adjusted=capacity&&capacity.original+capacity.increase===f.slots&&capacity.increase>0
  const diff=rows.find(r=>current?.has(r.label)&&current.get(r.label)!==r.slots)
  const lacking=top(roles,r=>r.short),extra=top(roles,r=>r.over)
  const both=children?.find(c=>c.facts.short&&c.facts.over)
  const vacancy=top(children??[],c=>c.facts.short)
  const rise=top(rows.filter(r=>r.slots&&r.target!=null&&r.target>r.slots),r=>Number(r.target)/r.slots)
  const above=top(rows.filter(r=>r.target!=null&&r.n>r.target),r=>r.n-Number(r.target))
  const status='核定 '+amount(f.slots)+'，在册 '+amount(count)+(f.frozen?'，冻结 '+amount(f.frozen):'')+'。'
  const gap=(r?:Role)=>r&&r.short?family(r.label)+'缺 '+amount(r.short):r&&r.over?family(r.label)+'超 '+amount(r.over):''
  const structure=absent?describe(family(absent.label)+'暂无核定编制',years[0]+' 年规划 '+amount(current!.get(absent.label)!)+'，当前核定为 0 人。','核对核编批准时间和预计到岗时间。'):
    f.short&&f.over?describe((!balance?'总量平衡，':'')+'岗位存在错配',
      both?both.label+'缺 '+amount(both.facts.short)+'、超 '+amount(both.facts.over)+'，需逐岗核对。':
        lacking&&extra?gap(lacking)+'，'+gap(extra)+'。':'各岗位合计缺 '+amount(f.short)+'，超 '+amount(f.over)+'。',
      '先对照岗位职责和任职条件，再决定调配或补员。'):
    f.short||f.over?describe(f.short?'可用编制缺 '+amount(f.short):'在册超出可用编制 '+amount(f.over),
      (gap(lacking)||gap(extra)||(vacancy&&f.short?vacancy.label+'缺 '+amount(vacancy.facts.short):'')||status).replace(/。?$/,'。'),
      f.short?'核实空缺岗位是否承担关键职责，再排补员顺序。':'核对临时借调与岗位归属，再评估设置是否合理。'):
    adjusted&&target!=null?describe(
      year===years[0]?'12 月已增编 '+amount(capacity.increase):year+' 年规划 '+amount(target)+'，现有 '+amount(count),
      year===years[0]?'原规划 '+amount(capacity.original)+'，调整后核编 '+amount(f.slots)+'，新增岗位已到岗。':
        '距规划还差 '+amount(target-count)+'。'+(rise?family(rise.label)+'由 '+amount(rise.n)+'增至 '+amount(rise.target!)+'。':''),
      year===years[0]?'结合新员工的专业方向核对培养安排。':above?'先核对'+family(above.label)+'现有 '+amount(above.n)+'、规划 '+amount(above.target!)+'的差异，再定招聘人数。':
        '按岗位核实培养和引进需求，再定招聘人数。'):
    diff?describe(family(diff.label)+'编制与规划有差异',years[0]+' 年规划 '+amount(current!.get(diff.label)!)+'，已核定 '+amount(diff.slots)+'。','核对岗位职责变化和编制审批范围。'):
    rise&&target!=null?describe('当前满编，'+family(rise.label).replace('工程师','岗')+'增幅最大',
      family(rise.label)+'核编 '+amount(rise.slots)+'，'+year+' 年规划增至 '+amount(rise.target!)+'。',
      '按规划增量核对内部培养、转岗和外部引进人数。'):
    current&&target!=null?describe('本年核编与岗位规划一致',years[0]+' 年规划 '+amount(target)+'，'+current.size+' 类岗位均已设置。','核对各岗实际到岗与本月进出情况。'):
    describe(count?'编制与在册人数相符':'暂无在岗记录',status,'总量相符仍需对照逐岗编制和职级要求。')
  const matched=!!current&&!absent&&!diff&&rows.every(r=>current.get(r.label)===r.slots)
  const groups=staffing(p)
  const signal=staffingSignal(p.insights!,count)
  const people=groups.find(g=>signal.alert&&g.label===signal.topic)??groups[0]??describe('人员构成待核','缺少可对比的分组记录。','补齐统计口径后再核对。')
  return {rows,groups,matched,structure,people,years,year,target,balance,roles,status}
}

export function organizationReply(p:FocusProfile,question:string,tab:number,selectedYear?:number):string[]{
  if(!p.insights?.facts)return p.sections.slice(0,2).flatMap(s=>[s.heading,s.detail].filter((s):s is string=>!!s))
  const year=Number(question.match(/20\d\d/)?.[0])
  const review=!year?deriveStructure(p.insights):undefined
  if(!year){
    const q=question
    if(/到岗|实际出勤|今天.*出差|当日.*休假/.test(q)){
      const day=p.insights.run.day
      return day?[day.date+' 实际到岗 '+(day.present??'待核')+'、休假 '+(day.leave??'待核')+'、出差 '+(day.travel??'待核')+'（人）。','当天的出勤与编制在岗分开核对。']:['当前缺少当日出勤记录。']
    }
    // Resolve the longest title first, then classify only the remaining question.
    const jobs=(p.insights.team.staffing?.posts??[]).flatMap(post=>{
      const job=shortRole(post.label)
      return [post.label,job,job.replace(/工程师$/,'岗')].map(alias=>({job,alias}))
    })
    const matched=jobs.filter(x=>x.alias&&q.includes(x.alias)).sort((a,b)=>b.alias.length-a.alias.length)[0]
    const job=matched?.job
    const intent=matched?q.replace(matched.alias,''):q
    const unknownJob=!job&&/[一-龥]{2}(?:岗的|岗是否|岗需|工程师的)/.test(q)
    const skills=skillRows(p.insights)
    const named=skills.filter(row=>intent.includes(row.name))
    if(named.length||/组织能力|模型评测|专业技能|技能差距|培训|培养预算/.test(intent)){
      if(p.insights.children?.length)return ['汇总人数无法判断各岗位的技能差距，培养预算应依据各部门同岗位的专业评定。']
      const pool=(named.length?named:skills).filter(row=>!job||row.job===job)
      if(unknownJob||!pool.length||!named.length&&/模型评测/.test(intent))return ['暂无对应岗位和技能的评定依据，暂不建议追加专项培养预算。']
      const selected=named.length?pool:pool.slice(0,1)
      return selected.flatMap(item=>{const row=skillDecision(item);return [row.analysis,row.advice]})
    }
    if(unknownJob&&/工时|负荷|饱和度/.test(q))return ['缺少该岗位的工时资料，不能用部门平均值代替。']
    if(job&&/工时|负荷|饱和度/.test(q)){
      const row=workloadRows(p.insights).find(r=>r.job===job)
      if(!row)return [job+'缺少本期工时依据，暂不判断人员余量。']
      return [job+'本月饱和度为 '+row.rate+'%。'+(row.lasting!=null?'连续三个月高负荷 '+amount(row.lasting)+'。':''),row.decision.advice]
    }
    if(/产品线|推广|代码知识工程|综合洞察/.test(q)||(/增编|招人|招聘|补员/.test(q)&&!/职级|中级|高级|初级|本月|12\s*月/.test(q))){
      const {reading,action}=diagnose(p.insights,p.count??review?.policy.count??0)
      return [reading,action].filter(Boolean)
    }
  }
  if(review){
    const q=question
    if(/(中级|职级|增编|招聘|招人|补员)/.test(q)&&/怎么|如何补|要招|能否|需要|建议|不增编|该不该/.test(q)&&review.scenario){
      const {moves,after,toTarget}=review.scenario
      return [review.grades.analysis,review.grades.advice,
        '按原有 '+review.prof+' 名专业人员测算，三档人数将为 '+after.join('、')+' 人。'+
        (toTarget&&toTarget>moves?'精确达到目标需调整 '+toTarget+' 人。':'')+'职级调整不会增加可用工时。若岗位持续承压，仍需评估同专业人员调配。']
    }
    const finding=/新老搭配/.test(q)?review.staff:/人员配置.*(问题|合理|建议)/.test(q)?(review.staffCount?review.grades:review.staff):
      /组织结构.*(问题|合理|建议)/.test(q)?review.structureOnly:undefined
    if(finding)return [finding.analysis,'建议'+finding.advice]
  }
  const a=assess(p,year||selectedYear)
  const lines=(v:Assessment)=>[v.judgment,v.evidence,'建议'+v.action]
  const {work,team}=p.insights
  if(team.staffing&&(!year||year===2026)){
    const post=team.capacity?.roles.find(r=>question.includes(family(r.label)))
    if(post&&/在册|在岗|产假|可到岗/.test(question))
      return [post.label+'核编 '+amount(post.slots)+'，在册 '+amount(post.count)+'，实际在岗 '+amount(post.available)+'。',
        post.leave?'休产假 '+amount(post.leave)+'，保留编制。':''].filter(Boolean)
    const answer=staffingReply(team.staffing,question)
    if(answer)return answer
  }
  if(/复核|审批分工/.test(question))return ['当前画像无法确认具体复核分工。岗位规划和在岗人数只能说明人员配置。']
  if(!year&&/空岗|没有人员|无人到岗|无人任职/.test(question)){
    const insight=diagnose(p.insights,p.count??0)
    if(p.insights.children?.length)return [insight.teamNote,'进入对应下级组织可逐岗核对到岗情况。']
    if(!a.roles.length)return ['当前没有逐岗到岗数据。']
    return insight.empty.length?insight.empty.map(r=>family(r.label)+'可用编制 '+amount(r.slots-(r.frozen??0))+'，无人到岗。'):
      ['有可用编制的岗位均已有人到岗。',insight.teamNote]
  }
  if(!year&&/缺编|超编|缺岗|满编|冗余|人手|负荷|工时|饱和度|出差|运行情况|岗位不足|接续|综合洞察|优先关注|重点工作/.test(question)){
    const insight=diagnose(p.insights,p.count??0)
    if(/出差/.test(question))return ['本月出差 '+p.insights.facts.travel+' 次。出差属于工作投入，不能直接折算为缺岗人数。']
    if(/负荷|工时|饱和度|运行情况/.test(question))return [insight.loadDecision.analysis,insight.loadDecision.advice]
    if(work?.conditions?.length&&/重点工作|交付|验收|延期/.test(question))return [insight.workNote,'「'+work.conditions.join('」「')+'」按时完成。建议先落实验收条件，不据此增编。']
    if(/重点工作/.test(question)&&!work?.annual?.length)return [insight.workNote,work?.goal??''].filter(Boolean)
    if(/缺编|超编|缺岗|满编|岗位不足/.test(question))return [insight.teamNote,...insight.units.filter(r=>r.short||r.over).map(r=>r.name+'在册 '+amount(r.n)+'，缺编 '+amount(r.short)+'、超编 '+amount(r.over)+'。'),insight.action].filter(Boolean)
    if(!work?.annual?.length||!/重点工作/.test(question))return [insight.reading,insight.action].filter(Boolean)
  }
  const staffing=team.capacity
  if(staffing&&/产假|可到岗|可投入|在岗人数|实际出勤/.test(question)){
    const onLeave=staffing.roles.filter(r=>r.leave>0)
    return ['在册 '+amount(p.count??0)+'，休产假 '+amount(staffing.leave)+'，实际在岗 '+amount(staffing.available)+'。',
      ...onLeave.map(r=>family(r.label)+'在册 '+amount(r.count)+'，实际在岗 '+amount(r.available)+'。'),
      '仅扣除产假人数，实际出勤以考勤为准。']
  }
  if(staffing&&/本月入职|12\s*月.*入职|新入职|增编/.test(question)){
    return ['12 月增编 '+amount(staffing.increase)+'，入职 '+amount(staffing.hires)+'。',
      staffing.roles.filter(r=>r.hires).map(r=>family(r.label)+' '+amount(r.hires)).join('，')+'。',a.status]
  }
  if(team.management?.length&&/总监|管理分工|管理职务/.test(question)){
    return team.management.map(r=>r.title+' '+amount(r.count)+'，负责'+r.area+'，直接管理 '+amount(r.reports)+'。')
  }
  if(work?.annual?.length&&/重点工作|年度工作|年度目标|建设任务|上云|算力建设|模型建设|平台底座建设/.test(question)){
    if(year&&year!==2026&&year!==2027)return ['当前仅有 2026 年和 2027 年的年度工作目标。']
    const named=work.annual.filter(r=>question.includes(r.label))
    const initiatives=work.initiatives?.filter(r=>question.includes(r.group)||question.includes(r.label))??[]
    const list=initiatives.length?initiatives:named.length?named:work.annual
    return list.map(r=>r.label+' · '+[year!==2027?'2026 年'+r.current:'',year!==2026?'2027 年'+r.next:''].filter(Boolean).join('。')+'。')
  }
  if(!year&&/职级|专家|高级人员|中级人员|初级人员/.test(question)&&fullCount(team.levels,p.count??0)){
    const row=team.ladder?.find(r=>question.includes(r.label)||question.includes(family(r.label)))
    const levels=row?.levels??team.levels
    return [(row?.label??p.title)+'在册 '+amount(row?.count??p.count??0)+'。',
      grades.map((label,i)=>label+' '+amount(levels[i])).join('，')+'。']
  }
  if(year&&!a.years.includes(year))return ['当前画像没有 '+year+' 年的岗位规划。']
  const group=/党员|党籍/.test(question)?'党员分布':/年龄|老龄|年轻/.test(question)?'年龄':/性别|男女|女员工/.test(question)?'性别':/新人|入职|带教/.test(question)?'入职年限':''
  if(group){
    const g=a.groups.find(i=>i.label===group)
    return g?lines(g):['当前范围缺少可公开的'+group+'汇总。']
  }
  if(/考勤|休假/.test(question))return ['本月休假 '+(p.insights.run.leave??'—')+' 小时，当前仅展示组织汇总。']
  const role=a.rows.find(r=>question.includes(family(r.label))||question.includes(r.label)||question.includes(family(r.label).replace('工程师','岗')))
  if(role)return [role.label,'核定 '+amount(role.slots)+'，在册 '+amount(role.n)+'。',role.target==null?'':a.year+' 年规划 '+amount(role.target)+'。'].filter(Boolean)
  if(!year&&/人员配置|人员构成|梯队|员工结构/.test(question)){
    const signal=staffingSignal(p.insights,p.count??0)
    const group=a.groups.find(g=>g.label===signal.topic)
    return group?[signal.text,group.evidence,...(signal.alert?['建议'+group.action]:[])]:[signal.text]
  }
  if(!/编制|岗位|结构|规划/.test(question)&&!year&&tab===2)return lines(a.people)
  const plan=a.target==null?'':a.year+' 年规划 '+amount(a.target)+'。'
  const extra=a.matched?a.years[0]+' 年各岗位核编与规划一致。':''
  const summary=year||/规划/.test(question)?a.rows.filter(r=>r.target!=null).map(r=>family(r.label)+' '+amount(r.target!)).join('，'):''
  return [a.status+extra+plan,...(summary?[summary+'。']:[]),...lines(a.structure)]
}
