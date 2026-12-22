import {createHash} from 'node:crypto'
import {wordTemplates} from './word-templates.ts'
import {capabilities,profiles,profileFor,type Pack} from './office-policy.ts'
import {readFileSync} from 'node:fs'
import {businessSkill} from './report-evidence.ts'
import {visualSkill} from './report-style.ts'
export type Editor='docs'|'sheets'|'slides'
type Rule={bundled?:string[],shared?:string[],automaticShared?:string[]}
export type OfficeConfig={skills?:Partial<Record<Editor,Rule>>}
type Entry={name:string,description:string,invocation:{userInvocable:boolean,modelInvocable?:boolean}}
export type SkillRegistry={list(options?:{signal:AbortSignal}):Promise<Entry[]>;get(name:string,options?:{signal:AbortSignal}):Promise<(Entry&{content:string})|undefined>}

// Plugin-local instructions are part of the offline package, never copied into the employee's library.
const minutes=['SKILL.md','references/gb-t-9704-2012.md','references/layout.md','references/examples.md']
  .map(file=>readFileSync(new URL('./skills/committee-minutes/'+file,import.meta.url),'utf8'))
  .join('\n').replace(/^---[\s\S]*?\n---\s*/,'')
const assessment=readFileSync(new URL('./skills/open-source-review/SKILL.md',import.meta.url),'utf8')
const bundled={
  docs:[
    ['公文校核','核对行文、主体和依据','核对文种、主送对象、行文主体、时态和依据。保持事实、文号和日期不变。缺失项单列说明，不虚构审批或承诺。'],
    ['审阅修改','保留原意并标明变更','优先修正逻辑断点与歧义，保留专业术语和原文数字。涉及实质变化的内容列出理由供核对。'],
    ['技术架构委员会会议纪要','依据会议记录起草和核对委员会纪要，区分汇报、建议和决议',minutes],
    ['开源技术准入评估','按申请和验证材料起草、修订或审阅开源引入评估报告',assessment]
  ],
  sheets:[
    ['数据核对','检查重复、空值与统计口径','人力核查用 audit_staff_records，按工号核对花名册、考勤审批和年度应训，整人未报也要查。任务台账优先使用部门、任务编号、任务名称、状态和计划完成日期。按部门汇总任务用 summarize_tasks。选区制图先核验全量类别、数量和单位，按时间用折线，长类别比较用条形，不混入总计，不能把缺失当零。先识别表头、范围和主键。检查空值、重复记录、日期格式、单位和汇总范围。列出可定位的异常位置，保留原始数据。应收和流水用 reconcile_receivables，按期间、币种分别核平，应收等于匹配加未收，净收等于匹配加未匹配。分收归集，负数冲减，不猜近似编号。多附件比对使用 compare_attached_workbooks，按共同字段核对完整行，不依赖文本预览。员工明确要求导入或按行合并时才使用 merge_attached_workbooks。'],
    ['公式审查','核对引用与计算结果','检查相对与绝对引用、跨表范围、空值和除零。指出公式位置与影响，未要求修改时只反馈结论。']
  ],
  slides:[
    ['集团汇报选版','按整稿内容分配版式并复核重复','按页判断要回答的问题和证据，先做全稿版式规划。排名用横向条形，整体与部分有依据才用占比，可比系列保留相同尺度。检查连续重复结构，不用换色代替结构变化。使用可编辑图形与表格。'],
    ['经营复盘','经营分析、业务回顾、风险与行动安排',businessSkill],
    ['指标口径校验','多指标汇报的数值、单位与可比性复核','逐项核对对象、时间、分母与单位。先验证指标属于同一批次、同一口径，区分时点数和期间数。缺少对照时只描述本期，不写趋势和因果。'],
    [visualSkill.name,visualSkill.description,visualSkill.body]
  ]
} as const

function allowed(rule:string[]|undefined,name:string){
  return rule===undefined||Array.isArray(rule)&&rule.includes(name)
}

// Only the build and the host may access raw resources. No HTTP parameter
// (including a claimed template ID) can request a template body.
const packs:Pack[]=bundled.docs.flatMap(([name,description,body])=>{
  const profile=profileFor(name)
  if(!profile)return []
  if(!body.trim()||body.length>32000)throw Error('模板规则不可用')
  const version=createHash('sha256').update(JSON.stringify([profile,body])).digest('hex')
  return [{id:profile.id,description:'内置 · '+description,version,body}]
})
export function wordPacks(config:OfficeConfig){
  return packs.filter(pack=>allowed(config.skills?.docs?.bundled,capabilities.find(c=>c.id===pack.id)!.name))
}
export function validateCatalog(templates=wordTemplates){
  const registered=new Set(templates.map(t=>t.id))
  if(registered.size!==templates.length||new Set(templates.map(t=>t.title.trim())).size!==templates.length)
    throw Error('模板标识或名称重复')
  for(const template of templates){
    const matches=profiles.filter(p=>p.template===template.id)
    if(!template.title.trim()||matches.length!==1||!matches[0].tool||!packs.some(pack=>pack.id===matches[0].id))
      throw Error('模板缺少唯一有效的技能绑定')
  }
  if(profiles.some(p=>!registered.has(p.template)))throw Error('技能缺少模板入口')
  const names=new Set<string>(),ids=new Set<string>()
  for(const item of capabilities){
    if(names.has(item.name)||ids.has(item.id))throw Error('内置技能标识重复')
    names.add(item.name)
    ids.add(item.id)
    if(!bundled[item.editor].some(([name])=>name===item.name))throw Error('内置技能缺少资源')
    if('uses' in item)for(const id of item.uses){
      if(!capabilities.some(dep=>dep.id===id&&dep.editor===item.editor&&!('template' in dep)))throw Error('模板依赖无效')
    }
  }
  for(const [kind,items] of Object.entries(bundled)){
    if(items.some(([name])=>!capabilities.some(c=>c.editor===kind&&c.name===name)))throw Error('内置技能缺少声明')
  }
}

export async function officeSkills(config:OfficeConfig,registry:SkillRegistry|undefined,kind:unknown,name?:unknown,automatic=false){
  if(kind!=='docs'&&kind!=='sheets'&&kind!=='slides')throw Error('未知的文档助手。')
  const rule=config.skills?.[kind]
  if(profileFor(name))throw Error('请在匹配的文档中使用模板。')
  const local=bundled[kind].filter(([id])=>!profileFor(id)&&allowed(rule?.bundled,id))
  const own=local.find(([id])=>id===name)
  if(own)return own[2]
  const list=local.map(([name,description])=>({name,description:'内置 · '+description}))
  const reserved=new Set(Object.values(bundled).flat().map(([id])=>String(id)))
  const permitted=(s:Entry)=>s.invocation?.userInvocable===true&&!reserved.has(s.name)&&allowed(rule?.shared,s.name)&&
    (!automatic||s.invocation.modelInvocable===true&&Array.isArray(rule?.automaticShared)&&rule.automaticShared.includes(s.name))
  let shared:Entry[]=[]
  let unavailable=false
  if(rule?.shared?.length!==0&&(!automatic||rule?.automaticShared?.length)){
    try{
      if(!registry)unavailable=true
      else shared=(await registry.list()).filter(permitted)
    }catch{unavailable=true}
  }
  if(name===undefined){
    const bindings=kind==='docs'&&!automatic?wordPacks(config).map(({id,version})=>({id,version})):[]
    return {entries:[...list,...shared.map(({name,description})=>({name,description:'技能库 · '+description}))],unavailable,bindings}
  }
  if(!registry||typeof name!=='string'||!shared.some(s=>s.name===name))throw Error('技能未启用或已移除。')
  const skill=await registry.get(name)
  if(!skill||!permitted(skill)||skill.name!==name||!skill.content?.trim())throw Error('技能已失效，请重新选择。')
  if(skill.content.length>32000)throw Error('技能正文过长，请精简后使用。')
  return skill.content
}
