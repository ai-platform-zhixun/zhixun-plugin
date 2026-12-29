import type { Personality } from './employee-personality'
type Entry=Record<string,string>
type Group<T>={count:number;value:T|null}
type Compared<T>={name:string;team:Group<T>;company:Group<T>}
export type WorkStats={start:string;end:string;rate:number|null;leave:number;trips:number;days:number}
export type WorkMonth={month:string;leave:number;days:number;team:Group<number>;company:Group<number>}
export type EmployeeContext={
  history?:WorkMonth[]
  cards?:import('./employee-cards').CardFacts
  file?:import('./employee-file').EmployeeFile|null
  education:[string,string|null,string,string|null,string|null,string|null][]
  external:[string,string|null,string,string][]
  started:string|null
  skills:Compared<string>[]
  ratings:Compared<number>[]
  cycle:string|null
  performance?:import('./employee-performance').PerformanceReference|null
  work:WorkStats|null
}
type Input={
  context?:EmployeeContext;job:string;specialty:string;family:string;when:string
  jobs:Entry[];education:Entry[];skills:{name:string;level:string;active:boolean}[]
  personality?:Personality;feedback:Entry[];home?:Entry;coverage?:{total:number}
}
const rank=['了解','熟悉','熟练','精通']
const period=(value?:string|null)=>value?.slice(0,7).replace('-','.')||''
function span(start:string,end?:string|null){
  return period(start)+(end?' – '+period(end):' 至今')
}
function safe<T>(s?:Group<T>):Group<T>{
  return s&&Number.isSafeInteger(s.count)&&s.count>=0?
    {count:s.count,value:s.count>=5?s.value:null}:{count:0,value:null}
}
export function professionalArea(specialty:string,job:string,family:string){
  if(/统筹/.test(specialty))return specialty.replace('统筹','')
  if(specialty==='会议纪要与内容提取')return '智能应用开发与文本信息抽取'
  if(specialty==='智能会议应用')return '语音识别与智能应用开发'
  if(specialty==='智能会议产品设计')return '智能语音产品设计'
  if(/代码知识/.test(specialty))return '代码知识库建设'
  if(/代码生成/.test(specialty))return '智能编程工具开发'
  if(/语料治理|脱敏|知识检索|数据治理/.test(specialty))return '数据治理与知识检索'
  if(/训练/.test(specialty))return '模型训练与数据准备'
  if(/算力/.test(specialty)&&!/产品经理/.test(job))return '算力规划与部署'
  if(/平台底座架构/.test(specialty))return '智能平台架构'
  if(/算法/.test(job))return '模型适配与推理优化'
  if(/评测/.test(job))return '模型与应用评测'
  if(/人工智能产品经理/.test(job))return '智能产品规划'
  if(/人工智能应用工程师|智能应用岗/.test(job))return '智能应用开发'
  return (specialty||family||job).replace(' · 部门管理','管理')
}

export function executiveOverview({context:c,skills,education,jobs,home,when,specialty,job,family,personality,feedback}:Input){
  const area=professionalArea(specialty,job,family)
  const school=c?.education?.length?c.education.map(([start,end,school,major,degree,award])=>({
    when:span(start,end),name:school,note:[major,degree,award].filter(Boolean).join(' · ')
  })):education.map(e=>({when:'教育经历',name:e.学校||e.专业,note:[e.学校&&e.专业,e.学历,e.学位].filter(Boolean).join(' · ')}))
  const external=(c?.external??[]).map(([start,end,industry,role])=>{
    const prior=c?.file?.employers?.[start]
    return {when:span(start,end),name:prior?.[0]||industry+'行业',note:prior?.[1]||role,start,end}
  })
  const history=[...external,...jobs.slice().reverse().map(r=>{
    const post=c?.file?.posts?.find(t=>t[0]===r.生效日&&t[2]===r.部门&&t[3]===r.岗位)
    const note=post?.[4]&&post[4]!=='成员'?post[4]+' · '+r.岗位:r.岗位
    return {when:span(r.生效日,r.止日),name:r.部门,note,start:r.生效日,end:r.止日}
  })].sort((a,b)=>a.start.localeCompare(b.start))
  const journey=[...school,...history]
  const reference=new Map(c?.skills.map(r=>[r.name,r]))
  const registered=skills.filter(s=>rank.includes(s.level)).map(s=>({
    ...s,team:safe(reference.get(s.name)?.team),company:safe(reference.get(s.name)?.company)
  }))
  const active=registered.filter(s=>s.active)
  const top=(active.length?active:registered).filter(s=>!/复验|复核单|主责|待办|流程使用记录/.test(s.name)).sort((a,b)=>
    rank.indexOf(b.level)-rank.indexOf(a.level)||Number(Boolean(b.team.value))-Number(Boolean(a.team.value))||
    Number(Boolean(b.company.value))-Number(Boolean(a.company.value)))
  const comparisons=top.filter(s=>s.company.value||s.team.value)
  const ratings=(c?.ratings??[]).flatMap(r=>{
    const values=feedback.filter(f=>f.来源==='同事'&&f.轮次===c?.cycle&&f.能力===r.name)
    const own=Number(values[0]?.组均值)
    const team=safe(r.team),company=safe(r.company)
    if(values.length!==1||!Number.isFinite(own)||own<1||own>5||(!team.value&&!company.value))return []
    return [{name:r.name,own,team,company}]
  })
  const strengths=ratings.filter(r=>r.team.value!=null&&r.company.value!=null&&r.own>r.team.value&&r.own>r.company.value)
  const gaps=ratings.filter(r=>r.team.value!=null&&r.company.value!=null&&r.own<r.team.value&&r.own<r.company.value)
  const largest=(rows:typeof ratings)=>rows.slice().sort((a,b)=>
    Math.abs(b.own-b.company.value!)-Math.abs(a.own-a.company.value!))[0]
  const high=largest(strengths),low=largest(gaps)
  const work=c?.work??undefined
  const above=(level:string,median:string|null)=>{
    const upper=rank.indexOf(median?.split('至').at(-1)??'')
    return upper>=0&&rank.indexOf(level)>upper
  }
  const direct=comparisons.find(s=>above(s.level,s.team.value)&&above(s.level,s.company.value))

  const topLevel=top[0]?.level
  const best=top.filter(s=>s.level===topLevel).slice(0,2).map(s=>s.name).join('、')
  const years=c?.started&&when?Math.floor(((Number(when.slice(0,4))-Number(c.started.slice(0,4)))*12+
      Number(when.slice(5,7))-Number(c.started.slice(5,7)))/12):null
  const tenure=years!=null&&Number.isFinite(years)&&years>=0?(years?'从业 '+years+' 年':'从业不足一年'):''
  const core=best?(active.length?'本人登记':'过往登记')+'的'+best+(best.includes('、')?'均为':'为')+'“'+topLevel+'”。':''
  const intro=home?'主要从事'+area+'。':''
  const distinct=direct?direct.name+'登记为“'+direct.level+'”，高于部门和公司中位档。':core
  const gap=low&&Math.min(low.company.value!,low.team.value!)-low.own>=0.3?low:undefined
  const relative=high&&gap?'同事对其'+high.name+'的评价高于部门和公司中位数，'+gap.name+'则低于两者。':
    high?'同事对其'+high.name+'的评价高于部门和公司中位数。':
    gap?'同事对其'+gap.name+'的评价低于部门和公司中位数。':''
  const traits=personality?.report?personality.positive.slice(0,2).map(t=>t.label).join('、'):''
  const style=traits?'测评显示，'+traits+'。':''
  const allocation=gap?.name==='协作推进'&&direct?'建议优先考虑专业骨干方向，跨部门统筹仍需考察协作表现。':
    work?.rate!=null&&work.rate>100?'本年饱和度 '+work.rate+'%，增加职责时宜同步调整现有分工。':
    !work&&home&&c?'现岗尚无完整考勤周期。':''
  const conclusion=intro+distinct+style+relative+allocation
  return {area,journey,school,history,external,direct,gap,high,skills:registered,top,comparisons,work,ratings,cycle:c?.cycle,tenure,conclusion}
}
