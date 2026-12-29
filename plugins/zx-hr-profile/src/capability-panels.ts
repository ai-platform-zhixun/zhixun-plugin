import type {Panel,Row,Criteria} from './department-report.ts'
import type {Signals} from './org-reading.ts'
import {shortRole} from './structure-review.ts'
import {skillRows} from './review-evidence.ts'
import {lacksAdvancedSkill} from './skill-coverage.ts'

export const levels=['了解','熟悉','熟练','精通']
export const bands=['初级及以下','中级','高级及以上']
export const strategySkills:Record<string,string>={'知识工程':'RAG知识库构建','专项训练':'LoRA微调','应用开发':'智能应用开发','模型评价':'模型评测'}
const sum=(a:number[])=>a.reduce((n,v)=>n+v,0)
const average=(a:number,b:number)=>b?+(100*a/b).toFixed(1)+'%':'—'
const normal=[1,2,2]
function skillsOf(s:Signals,c:Criteria){
 const posts=s.team.staffing?.posts??[]
 return skillRows(s).map(r=>{
   const lines=posts.find(p=>shortRole(p.label)===r.job)?.register?.filter(x=>x[0]===r.name)??[]
   const limits=c.standard?.[r.job]??normal
   const parts=lines.map(([,i,n,...bins])=>{
     const target=limits[i]??normal[i],low=sum(bins.slice(0,target))
     return {i,target,bins,low,met:sum(bins)-low,missing:n-sum(bins)}
   }).sort((a,b)=>a.i-b.i)
   const below=sum(parts.map(x=>x.low))
   const advanced=lacksAdvancedSkill(r.job,r.name,r.senior,r.seniorKnown,r.expert,c.expertMin??1)
   return {...r,parts,below,met:r.total-r.missing-below,advanced,known:r.bins[2]+r.bins[3],key:r.job+' · '+r.name}
 })
}
export type Skill=ReturnType<typeof skillsOf>[number]
export function skillDetail(r:Skill){
 const rows:Row[]=r.parts.map(({i,met,low,missing})=>[bands[i],met,low,missing])
 const upper=sum(r.parts.filter(x=>x.i>0).map(x=>x.low))
 const scope=upper&&upper===r.below?'中高级人员':upper?'多个职级':'初级人员'
 const advice:Record<string,string>={'模型评测':'补强评价指标设计和模型质量分析能力。','智能应用开发':'围绕复杂应用架构和性能优化，补充或培养开发骨干。','评测集建设':'加强样本选取、分类和评测集质量控制。','验收设计':'结合实际方案评价验收场景设计和边界条件分析能力。','大模型API集成':'加强接口调用和异常处理的工程实践。','模型适配':'围绕模型选型和适配效果分析安排专业交流。'}
 return {rows,title:r.below?r.name+'的差距集中在'+scope:r.name+'已登记人员达到本级要求',
   analysis:r.job+'有 '+r.below+' 人自评低于本级要求。'+(upper===r.below&&upper&&r.parts.some(p=>!p.i&&p.met&&!p.missing)?'初级人员均已达到本级要求，宜集中补强中高级专业力量。':''),
   advice:advice[r.name]??'结合实际成果，针对'+r.name+'的薄弱环节安排专业支持。'}
}
export function capabilityPanels(s:Signals,c:Criteria={}):Panel[]{
 const e=s.department!
 const rows=skillsOf(s,c)
 const under=rows.filter(r=>r.below).sort((a,b)=>b.below-a.below)
 const model=under.find(r=>r.name==='模型评测')
 const main=model??under[0]??rows[0]
 const app=rows.find(r=>r.name==='智能应用开发'&&r.job==='智能应用岗')
 const expert=c.expertMin??1
 const total=sum(rows.map(r=>r.total)),bad=sum(rows.map(r=>r.below)),missing=sum(rows.map(r=>r.missing))
 const empty=e.required.filter(x=>!x[2]),top=e.ext.filter(a=>a[2]>0)
 const required=e.required.filter(x=>x[1].includes('必需'))
 const concentrated=rows.filter(r=>!r.missing&&(c.skillMin?.[r.name]??0)>r.known)
 const reserve=Object.entries(strategySkills).map(([direction,name])=>{
   const core=rows.find(r=>r.name===name)
   const actual=core?core.known:e.ext.find(x=>x[0]===name)?.[2]
   const target=c.strategyMin?.[name]??0
   return {direction,name,actual,target,warn:actual!=null&&!core?.missing&&target>actual}
 })
 const shortages=reserve.filter(x=>x.warn)
 const groups=['组织能力全貌','能力匹配','专业人才储备','能力储备']
 function panel(i:number,p:Omit<Panel,'tab'|'area'>):Panel{return {tab:3,area:groups[i],...p}}
 const all=rows.map(r=>r.name)
 const label=(r:Skill)=>all.indexOf(r.name)===all.lastIndexOf(r.name)?r.name:r.key
 const concern=concentrated.map(r=>r.name+' '+r.known+' 人，要求至少 '+c.skillMin?.[r.name]+' 人').join('；')
 const support=shortages.map(x=>x.name+' '+x.actual+' 人，目标 '+x.target+' 人').join('；')
 return [
  panel(0,{id:'ability',name:'核心能力画像',kind:'heat',labels:levels,skills:rows,rows:rows.map(r=>[label(r),...r.bins]),keys:[],
   title:rows.length+' 项岗位必需技能',analysis:'按本岗最新有效自评汇总，每人可登记多项技能。',advice:'选择技能查看各职级达标情况。',fact:'选择技能查看水平分布'}),
  panel(0,{id:'skill-grade',name:'能力水平分布',kind:'stack',skills:rows,labels:['达到本级要求','低于本级要求','未登记'],
   ...(main?skillDetail(main):{rows:[],title:'无适用记录',analysis:'',advice:''}),keys:[]}),
  panel(1,{id:'coverage',name:'能力需求覆盖',kind:'ring',rows:[['已有登记',e.required.length-empty.length],['未见登记',empty.length]],labels:['所需技能'],keys:[],
   title:'技能登记覆盖率 '+average(e.required.length-empty.length,e.required.length),analysis:'按能力编号去重，覆盖率只统计是否有人登记。',advice:'缺少登记不判定能力缺失。',
   fact:'必需技能 '+(required.filter(x=>x[2]).length)+' / '+required.length+' 项有登记'+(empty.length?' · '+empty.length+' 项未见登记':''),
   detail:[...empty,...e.required.filter(x=>x[2])].map(([n,k,v])=>n+' · '+k+' · '+v+' 人')}),
  panel(1,{id:'register',name:'岗位能力匹配',kind:'stack',labels:['达到要求','低于要求','未登记'],rows:rows.map(r=>[label(r),r.met,r.below,r.missing]),keys:under.map(r=>r.key),
   title:model?'模型评测能力仍不完善':under.length?under[0].name+'存在专业能力差距':'已登记的技能达到岗位参考',
   analysis:main&&bad?skillDetail(main).analysis+(model&&under.some(x=>x.name==='评测集建设')?'评测集建设也存在差距，模型评价和样本设计需要同步加强。':''):'按各岗位和职级分别对照登记水平。',
   advice:main&&bad?skillDetail(main).advice:'按技能标准持续观察。',fact:total+' 条技能对照 · '+bad+' 条低于要求'+(missing?' · '+missing+' 条未登记':''),
   detail:under.map(r=>r.key+' · 低于参考 '+r.below+' 人')}),
  panel(2,{id:'advanced',name:'专业能力梯队',kind:'table',labels:levels,rows:app?.parts.map(p=>[bands[p.i],...p.bins])??[],highlight:app?.advanced?['高级及以上']:[],keys:app?.advanced?[app.key]:[],
   title:app?.advanced?'智能应用开发缺少高级能力':'智能应用开发高级能力覆盖',
   analysis:app?.advanced?'智能应用岗 '+app.senior+' 名高级及以上人员中，'+app.expert+' 人自评精通，低于 '+expert+' 人的要求。复杂应用的架构设计和性能优化缺少高水平专业支撑。':'按高级及以上人员的完整登记判断。',
   advice:'补充或培养能负责复杂智能应用架构设计与性能优化的核心骨干。',fact:expert?'高级及以上至少 '+expert+' 人精通'+(app&&app.seniorKnown<app.senior?' · 登记不全':''):'未设置精通人数下限'}),
  panel(2,{id:'concentration',name:'关键能力集中度',kind:'bars',labels:['熟练及以上人数'],rows:rows.map(r=>[label(r),r.known]),keys:concentrated.map(r=>'集中/'+r.key),
   highlight:concentrated.map(label),title:concern?'关键技能的专业力量低于储备下限':rows.filter(r=>r.known===1).length+' 项技能各有 1 人达到熟练及以上',
   analysis:concern?concern+'。可分担同类专业工作的人员较少。':'分技能统计熟练及以上人数，相同人员可能出现在不同技能中。',
   advice:'优先从具备相关经验的人员中补充专业力量，分散对少数骨干的依赖。',fact:'按本岗统计，缺登记时不判短缺',detail:rows.map(r=>r.key+' · '+(c.skillMin?.[r.name]?'下限 '+c.skillMin[r.name]+' 人':'未设下限'))}),
  panel(3,{id:'additional',name:'复合能力储备',kind:'bars',labels:['熟练及以上人数'],rows:top.slice(0,6).map(r=>[r[0],r[2]]),keys:[],
   title:'岗位要求以外，'+top.length+' 项技能有人达到熟练及以上',analysis:'已排除所有岗位的必需、优先和发展技能。',advice:'从额外能力中识别可利用的专业资源。',fact:e.extraPeople+' 人拥有额外熟练技能 · 共 '+e.ext.length+' 项额外登记',
   detail:e.ext.map(([n,a,b])=>n+' · '+a+' 人登记，'+b+' 人熟练及以上')}),
  panel(3,{id:'support',name:'战略能力储备',kind:'table',labels:['熟练及以上','目标人数'],rows:reserve.map(r=>[r.direction+' · '+r.name,r.actual??-1,r.target]),keys:shortages.map(r=>'储备/'+r.name),
   highlight:shortages.map(r=>r.direction+' · '+r.name),title:shortages.length?shortages.map(r=>r.direction).join('、')+'专业储备不足':'重点方向的技能储备',
   analysis:support?support+'。现有熟练人员尚不能满足规划储备要求。':'岗位技能按本岗统计，额外技能按部门统计。',
   advice:'先结合已有专业成果识别内部人选，再按规划目标补充专业骨干。',fact:'未设目标的方向只展示储备，缺记录不判短缺'})
 ]
}
