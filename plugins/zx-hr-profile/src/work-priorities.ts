import type {Signals} from './org-reading'

export type WorkItem={name:string;target:string;skills:string[]}
export type Direction={name:string;goal:string;skills:string[];kind:'基础'|'应用'|'其他';items:WorkItem[]}
export type Plan=Direction[]
type SkillEvidence={name:string;job:string;total:number;below:number;missing:number;met:number}
type Work=Signals['work']

// O19 supplies the current commitments. These editable mappings interpret the two approved
// plans for one department. A plan never establishes completion or individual proficiency.
const roadmap=[
  ['应用建设','从检索、生成拓展到分析研判和受控执行'],
  ['模型建设','从通用模型走向专项训练和行业模型'],
  ['数据建设','沉淀可复用的业务语料和专业知识库'],
  ['平台底座','统一接入模型、数据和应用，支撑智能体复用'],
  ['算力建设','按训练与推理需求分阶段扩充算力'],
] as const
const mapping=new Map<string,[number,string[]]>([
  ['代码生成',[0,['大模型API集成','应用集成']]],
  ['质量监督',[0,['评测集建设','模型评测']]],
  ['智能会议',[0,['智能应用原型设计','应用集成']]],
  ['智能人力',[0,['AI应用需求建模','应用集成']]],
  ['智能监查',[0,['评测集建设','模型评测']]],
  ['模型部署',[1,['模型适配','模型评测']]],
  ['专项训练',[1,['模型适配','模型评测']]],
  ['语料库与知识库',[2,['知识工程','AI应用需求建模']]],
  ['代码知识工程',[2,['知识工程','应用集成']]],
  ['统一人工智能平台',[3,['大模型API集成','验收设计']]],
  ['个人工作助手',[3,['应用集成','智能应用原型设计']]],
  ['新增算力',[4,['算力规划','验收设计']]],
  ['算力扩容',[4,['算力规划']]],
])
export const scopeKey=(unit:string,department:string,period?:string)=>JSON.stringify([unit,department,period??''])
export const splitSkills=(s:string)=>Array.from(new Set(s.split(/[、，,；;\n]/).map(x=>x.trim()).filter(Boolean)))
export function initialPlan(unit:string,department:string,w:Work):Plan{
  const smart=unit==='飞创公司'&&department==='智能产品部'&&w.period==='2026年'
  const groups=new Map<string,Direction>()
  for(const item of w.initiatives??[]){
    const match=smart?mapping.get(item.label):undefined
    const [name,goal]=match?roadmap[match[0]]:[item.group||'年度工作','']
    const g:Direction=groups.get(name)??{name,goal,kind:item.kind,skills:[],items:[]}
    g.items.push({name:item.label,target:item.current,skills:match?[...match[1]]:[]})
    groups.set(name,g)
  }
  if(!groups.size&&w.annual?.length===1&&w.annual[0].current){
    const {current,next}=w.annual[0]
    groups.set(current,{name:next?'下一年度':'部门工作',goal:next||'',kind:'其他',skills:[],
      items:[{name:current,target:w.goal??'',skills:[]}]})
  }
  if(!groups.size&&w.direction){
    const items=(w.items??[]).map(([name,,due])=>({name,target:due?'计划交付 '+due:'',skills:[]}))
    groups.set(w.direction,{name:w.direction,goal:'',kind:'其他',skills:[],items})
  }
  return Array.from(groups.values()).sort((a,b)=>{
    const rank=(x:Direction)=>{const i=roadmap.findIndex(([name])=>name===x.name);return i<0?roadmap.length:i}
    return rank(a)-rank(b)
  })
}

export function validatePlan(plan:Plan){
  const groups=new Set<string>(),tasks=new Set<string>()
  for(const group of plan){
    const name=group.name.trim()
    if(!name)return '请填写工作方向'
    if(groups.has(name))return '工作方向重复，请合并同一方向'
    groups.add(name)
    for(const row of group.items){
      const label=row.name.trim()
      if(!label)return '请填写近期事项名称'
      if(tasks.has(label))return '近期事项重复，请保留一条'
      tasks.add(label)
    }
  }
  return ''
}

export function workSummary(groups:Plan,evidence:SkillEvidence[]){
  const rows=groups.flatMap(g=>g.items.map(t=>({...t,group:g.name,kind:g.kind,skills:[...new Set([...g.skills,...t.skills])]})))
  const linked=new Map<string,string[]>()
  for(const row of rows)for(const name of row.skills){
    const tasks=linked.get(name)??[]
    tasks.push(row.name)
    linked.set(name,tasks)
  }
  const skills=Array.from(linked,([name,tasks])=>({name,tasks,jobs:evidence.filter(e=>e.name===name&&e.total>0)}))
  const unmatched=skills.filter(x=>!x.jobs.length)
  const priority=skills.flatMap(skill=>skill.jobs.filter(job=>job.below>0).map(job=>({...skill,job})))
    .sort((a,b)=>b.tasks.length*b.job.below-a.tasks.length*a.job.below||b.tasks.length-a.tasks.length)[0]
  const unlinked=groups.filter(g=>g.goal&&!g.items.length).length
  const missing=rows.filter(row=>!row.skills.length).length
  const applications=rows.filter(x=>x.kind==='应用').length
  let analysis='',advice=''
  if(unlinked){
    const group=groups.find(g=>g.goal&&!g.items.length)!
    analysis=group.name+'已有长期目标，尚未关联近期事项。'
    advice='明确下一阶段要交付的成果，再确定所需技能。'
  }else if(priority){
    const {name,tasks,job}=priority
    analysis=tasks.slice(0,2).join('、')+(tasks.length>2?'等 '+tasks.length+' 项工作':'')+'需要'+name+'。'+job.job+'有 '+job.below+' 人自评低于对应职级参考。'
    advice=name==='模型评测'&&tasks.includes('智能监查')?'用智能监查样本验证评测能力，形成专项训练和应用验收共用的评测方法。':
      '先用“'+tasks[0]+'”的实际成果验证'+name+'能力，再决定是否安排专项培养。'
  }else if(missing){
    analysis='有 '+missing+' 项近期工作还没有对应的技能要求。'
    advice='从“'+rows.find(r=>!r.skills.length)!.name+'”的交付目标提炼所需技能。'
  }else if(unmatched.length){
    analysis=unmatched.slice(0,2).map(x=>x.name).join('、')+'在当前岗位技能汇总中没有同名记录。'
    advice='先确认岗位标准中的技能名称与分工，再决定是否补充技能要求。'
  }else if(rows.length){
    const common=skills.slice().sort((a,b)=>b.tasks.length-a.tasks.length)[0]
    const incomplete=skills.find(x=>x.jobs.some(j=>j.missing))
    analysis=incomplete?incomplete.name+'的登记不完整，暂不能判断覆盖情况。':common.name+'用于 '+common.tasks.length+' 项近期工作，现有登记未显示职级差异。'
    advice=incomplete?'补充登记后，结合实际成果判断。':common.tasks.length>1?'统一相关工作的验收标准，复用已验证的经验。':'在交付验收时保留可复用的能力证据。'
  }
  return {groups,rows,applications,skills,priority,unlinked,unmatched,missing,analysis,advice}
}
export type WorkSummary=ReturnType<typeof workSummary>
