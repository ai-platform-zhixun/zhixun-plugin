import type { Role, Signals } from './org-reading'

export type FocusProfile = {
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
  const rows=f.roles??[]
  const lead=top(rows,r=>r.fresh)
  const young=f.ages[0],senior=f.ages[2]
  const concentrated=n>=8&&senior/n>=.4&&young/n<.2
  const succession=top(rows.filter(r=>r.n>=5&&!r.young&&r.senior>=2),r=>r.senior/r.n)
  const profiles=(p.insights?.children??[]).filter(c=>c.count>=8&&c.facts.ages[2]/c.count>=.4&&c.facts.ages[0]/c.count<.2)
  const aging=top(profiles,c=>c.facts.ages[2]/c.count)
  const age=describe(
    concentrated?'45 岁及以上占 '+pct(senior,n)+'，需核对后备':aging?aging.label+'需关注年龄梯队':'35 岁以下占 '+pct(young,n),
    succession?family(succession.label)+'共 '+amount(succession.n)+'，没有 35 岁以下员工。':
      aging?aging.label+'有 '+amount(aging.facts.ages[2])+'达到 45 岁，占该组织的 '+pct(aging.facts.ages[2],aging.count)+'。':
      '35 岁以下 '+amount(young)+'，45 岁及以上 '+amount(senior)+'。',
    concentrated||aging?'按岗位核实后备人选及交接安排。':'结合岗位经验核对各年龄段的接续安排。')
  const ages=()=>add('年龄',[['35 岁以下',young],['35 至 44 岁',f.ages[1]],['45 岁及以上',senior]],age)
  if(concentrated||aging)ages()
  const fresh=f.fresh
  const roleHistory=p.sections[1].tables.find(t=>t.title==='岗位配置')?.rows.find(r=>r.values[0]===lead?.label)?.values[5]
  const joiners=lead&&lead.fresh>0
  const period='近三年入职'
  const text=joiners?family(lead.label)+'共 '+amount(lead.n)+'，'+amount(lead.fresh)+'为集团新人'+
      (qualified(roleHistory)&&roleHistory>0&&roleHistory<=lead.fresh?'，其中 '+amount(roleHistory)+'有入职前经历。':'。'):
    '集团新人 '+amount(fresh)+'，占在岗人数的 '+pct(fresh,n)+'。'
  if(qualified(fresh)&&fresh<=n)add('入职年限',[['入职不足三年',fresh],['三年及以上',n-fresh]],
    describe(fresh===0?'近三年无新入职员工':fresh*2===n?'半数员工为集团新人':period+'占 '+pct(fresh,n),
      text,
      joiners?'优先核对'+family(lead.label)+'的带教分工与独立交付记录。':'按岗位核对人员接续和培养需求。'))
  if(!concentrated&&!aging)ages()
  add('性别',[['男',f.men],['女',f.women]],describe(
    '男性 '+amount(f.men)+'，女性 '+amount(f.women),
    '分别占在岗人数的 '+pct(f.men,n)+' 和 '+pct(f.women,n)+'。',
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
  const diff=rows.find(r=>current?.has(r.label)&&current.get(r.label)!==r.slots)
  const lacking=top(roles,r=>r.short),extra=top(roles,r=>r.over)
  const both=children?.find(c=>c.facts.short&&c.facts.over)
  const vacancy=top(children??[],c=>c.facts.short)
  const rise=top(rows.filter(r=>r.slots&&r.target!=null&&r.target>r.slots),r=>Number(r.target)/r.slots)
  const status='核定 '+amount(f.slots)+'，在岗 '+amount(count)+(f.frozen?'，冻结 '+amount(f.frozen):'')+'。'
  const gap=(r?:Role)=>r&&r.short?family(r.label)+'缺 '+amount(r.short):r&&r.over?family(r.label)+'超 '+amount(r.over):''
  const structure=absent?describe(family(absent.label)+'尚未设岗',years[0]+' 年规划 '+amount(current!.get(absent.label)!)+'，当前核定为 0 人。','先核实职责归属，再决定独立设岗或兼任。'):
    f.short&&f.over?describe((!balance?'总量平衡，':'')+'岗位存在错配',
      both?both.label+'缺 '+amount(both.facts.short)+'、超 '+amount(both.facts.over)+'，需逐岗核对。':
        lacking&&extra?gap(lacking)+'，'+gap(extra)+'。':'各岗位合计缺 '+amount(f.short)+'，超 '+amount(f.over)+'。',
      '先对照岗位职责和任职条件，再决定调配或补员。'):
    f.short||f.over?describe(f.short?'可用编制缺 '+amount(f.short):'在岗超出可用编制 '+amount(f.over),
      (gap(lacking)||gap(extra)||(vacancy&&f.short?vacancy.label+'缺 '+amount(vacancy.facts.short):'')||status).replace(/。?$/,'。'),
      f.short?'核实空缺岗位是否承担关键职责，再排补员顺序。':'核对临时借调与岗位归属，再评估设置是否合理。'):
    diff?describe(family(diff.label)+'编制与规划有差异',years[0]+' 年规划 '+amount(current!.get(diff.label)!)+'，已核定 '+amount(diff.slots)+'。','核对岗位职责变化和编制审批范围。'):
    rise&&target!=null?describe('岗位齐备，'+family(rise.label).replace('工程师','岗')+'增幅最大',
      family(rise.label)+'核编 '+amount(rise.slots)+'，'+year+' 年规划增至 '+amount(rise.target!)+'。',
      '明确'+family(rise.label)+'的复核分工，分批培养后备。'):
    current&&target!=null?describe('当前岗位与年度规划一致',years[0]+' 年规划 '+amount(target)+'，'+current.size+' 类岗位均已设置。','定期复核各岗位的职责和协作边界。'):
    describe(count?'编制与在岗人数相符':'暂无在岗记录',status,'结合岗位职责核对分工和后备人选。')
  const matched=!!current&&!absent&&!diff&&rows.every(r=>current.get(r.label)===r.slots)
  const groups=staffing(p)
  const people=groups[0]??describe('人员构成待核','缺少可对比的分组记录。','补齐统计口径后再核对。')
  return {rows,groups,matched,structure,people,years,year,target,balance,roles,status}
}

export function organizationReply(p:FocusProfile,question:string,tab:number,selectedYear?:number):string[]{
  if(!p.insights?.facts)return p.sections.slice(0,2).flatMap(s=>[s.heading,s.detail].filter((s):s is string=>!!s))
  const year=Number(question.match(/20\d\d/)?.[0])
  const a=assess(p,year||selectedYear)
  const lines=(v:Assessment)=>[v.judgment,v.evidence,'建议'+v.action]
  if(year&&!a.years.includes(year))return ['当前画像没有 '+year+' 年的岗位规划。']
  const group=/党员|党籍/.test(question)?'党员分布':/年龄|老龄|年轻/.test(question)?'年龄':/性别|男女|女员工/.test(question)?'性别':/新人|入职|带教/.test(question)?'入职年限':''
  if(group){
    const g=a.groups.find(i=>i.label===group)
    return g?lines(g):['当前范围缺少可公开的'+group+'汇总。']
  }
  if(/工时|负荷|考勤|出差|休假/.test(question))return ['当前可分析组织结构和人员配置。可以询问编制、岗位分工或人员梯队。']
  const role=a.rows.find(r=>question.includes(family(r.label))||question.includes(r.label)||question.includes(family(r.label).replace('工程师','岗')))
  if(role)return [role.label,'核定 '+amount(role.slots)+'，在岗 '+amount(role.n)+'。',role.target==null?'':a.year+' 年规划 '+amount(role.target)+'。'].filter(Boolean)
  if(/人员配置|人员构成|梯队|员工结构/.test(question)||(!/编制|岗位|结构|规划/.test(question)&&!year&&tab===2))return lines(a.people)
  const plan=a.target==null?'':a.year+' 年规划 '+amount(a.target)+'。'
  const extra=a.matched?a.years[0]+' 年各岗位核编与规划一致。':''
  const summary=year||/规划/.test(question)?a.rows.filter(r=>r.target!=null).map(r=>family(r.label)+' '+amount(r.target!)).join('，'):''
  return [a.status+extra+plan,...(summary?[summary+'。']:[]),...lines(a.structure)]
}
