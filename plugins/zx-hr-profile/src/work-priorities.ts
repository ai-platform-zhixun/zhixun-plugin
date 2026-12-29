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
  ['代码生成',[0,['大模型API集成','智能应用开发']]],
  ['质量监督',[0,['评测集建设','模型评测']]],
  ['智能会议',[0,['智能应用原型设计','智能应用开发']]],
  ['智能人力',[0,['AI应用需求建模','智能应用开发']]],
  ['智能监查',[0,['评测集建设','模型评测']]],
  ['模型部署',[1,['模型适配','模型评测']]],
  ['专项训练',[1,['模型适配','模型评测']]],
  ['语料库与知识库',[2,['知识工程','AI应用需求建模']]],
  ['代码知识工程',[2,['知识工程','智能应用开发']]],
  ['统一人工智能平台',[3,['大模型API集成','验收设计']]],
  ['个人工作助手',[3,['智能应用开发','智能应用原型设计']]],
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
  let analysis='',advice='',basis='',signal='查看工作安排'
  if(unlinked){
    const group=groups.find(g=>g.goal&&!g.items.length)!
    signal='先明确人才投入时点'
    analysis='“'+group.name+'”的用人需求取决于启动时间。仅凭长期目标就提前配人，可能挤占现有工作的力量。'
    advice='本期启动就先明确第一项成果和所需技能。后续再启动，可先做人才储备。'
    basis='长期目标为“'+group.goal+'”，本期尚未关联具体工作。'
  }else if(priority){
    const {name,tasks,job}=priority
    const directions=[...new Set(rows.filter(row=>row.skills.includes(name)).map(row=>row.group))]
    const shared=directions.length>1
    const paired=name==='模型评测'&&tasks.includes('专项训练')&&tasks.includes('智能监查')
    signal=paired?'训练和应用能否共用评测人员？':shared?name+'能否由现有团队统筹？':job.job+'能否独立承担'+name+'？'
    const share=job.below===job.total?'全部':job.below*2===job.total?'半数':job.below*2>job.total?'超过半数':'部分'
    analysis=paired?'专项训练和智能监查上线都需要模型评测。'+job.job+'中'+share+'人员自评低于岗位参考，两项工作并行时可能争用评测骨干。':
      shared?'“'+directions[0]+'”和“'+directions[1]+'”都依赖'+name+'。如果只有少数人能独立承担，两项工作同时推进时就可能争用人员。':
      '“'+tasks[0]+'”能否由现有团队独立承担，取决于'+job.job+'能否在实际工作中用好'+name+'。仅凭自评还不能确定要补人。'
    advice=paired?'用误报、漏报案例对'+job.job+'做专业评定。优先调配能独立把关的人员，再按差距安排培养。':shared?'先用已有成果做专业评定。能独立把关且有余力的可跨组调配，能力有差距的再定向培养。':
      '先用“'+tasks[0]+'”的成果验证独立履职能力。若能力达标仍持续高负荷，再评估人员调配。'
    basis=name+'关联 '+tasks.length+' 项工作。'+job.job+'中有 '+job.below+' 人自评低于对应职级参考。自评不能代替专业评定。'
  }else if(missing){
    const first=rows.find(r=>!r.skills.length)!
    signal='先明确工作需要哪类人才'
    analysis='“'+first.name+'”需要哪个岗位承担还不明确，现阶段难以判断现有团队能否胜任。'
    advice='从预期成果中找出必须独立完成的环节，再对照岗位标准确定人选。'
    basis=missing+' 项近期工作未配置技能。'+(first.target?'“'+first.name+'”的目标为“'+first.target+'”。':'')
  }else if(unmatched.length){
    const skill=unmatched.slice().sort((a,b)=>b.tasks.length-a.tasks.length)[0]
    signal='先核对'+skill.name+'的岗位要求'
    analysis=skill.name+'的岗位要求可能用了不同名称。仅凭名称差异就提出招聘需求，容易忽略团队已有的能力。'
    advice='用“'+skill.tasks[0]+'”的能力要求核对现有岗位和员工成果。确认内部能力确有缺口后，再评估培养或引进。'
    basis=skill.name+'关联 '+skill.tasks.length+' 项工作，当前岗位技能汇总中没有同名记录。'
  }else if(rows.length){
    const common=skills.slice().sort((a,b)=>b.tasks.length-a.tasks.length)[0]
    const incomplete=skills.find(x=>x.jobs.some(j=>j.missing))
    if(incomplete){
      signal='先确认现有人员的能力覆盖'
      analysis='只看已登记的人员，可能低估团队承担“'+incomplete.tasks[0]+'”的能力。目前还不足以判断是否需要增设岗位。'
      advice='补齐'+incomplete.name+'登记，并用同类成果验证能否独立承担，再确定内部调配范围。'
      basis=incomplete.name+'的技能登记不完整，未登记不代表不具备。'
    }else{
      signal='可先沿用现有岗位安排'
      analysis='从已登记的技能看，可先沿用现有岗位安排。'+(common.tasks.length>1?'多项工作都需要'+common.name+'，不必按事项数量分别配人。':'目前没有因'+common.name+'单独补人的依据。')
      advice='若相关岗位持续高负荷，再区分是短期工作集中，还是长期人手不足。'
      basis='所需技能均有同名岗位记录，已登记的自评均达到职级参考。未核算可用工时。'
    }
  }
  return {groups,rows,applications,skills,priority,unlinked,unmatched,missing,analysis,advice,basis,signal}
}
export type WorkSummary=ReturnType<typeof workSummary>

// Verified outcomes take precedence over potential staffing risks. Conditional
// acceptances are recorded outside the unconditional count despite being on time.
export function workFinding(plan:WorkSummary|undefined,w:Pick<Work,'due'|'met'|'conditions'>,sustained:number){
  const conditional=w.conditions?.length??0
  if(w.due-w.met>conditional)return {
    analysis:'有工作未按期验收。'+(conditional?'另有按时完成但需落实验收条件的工作，两类情况要分开处理。':'仅凭交付偏差还不能断定人手不足。'),
    advice:'先查影响验收的环节，排除外部依赖后再决定是否安排专业人员支援。'
  }
  if(conditional)return {
    analysis:'工作按时完成，仍有验收条件要落实。当前应优先解决验收问题，暂不据此增加人手。',
    advice:'核对剩余条件需要的专业能力，优先安排有同类验收经验的人员处理。'
  }
  if(plan?.analysis)return plan
  if(!w.due)return {analysis:'本月没有到期工作，暂时无法从验收结果判断团队余力。',advice:'对照下一项交付所需的技能和可用工时安排人员。'}
  return sustained?{
    analysis:'如期交付的同时仍有人持续高负荷，按期完成不能说明团队还有余力。',
    advice:'优先协调同岗人员分担，再评估是否承接新增工作。'
  }:{analysis:'本期工作按期交付，暂未发现持续高负荷。',advice:'沿用现有分工，下期交付前再评估人员投入。'}
}
