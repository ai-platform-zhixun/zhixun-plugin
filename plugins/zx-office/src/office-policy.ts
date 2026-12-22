import type {Editor} from './office-skills.ts'

// Stable IDs are independent of the labels used by the existing DSH configuration.
export const capabilities=[
  {id:'docs.check',editor:'docs',name:'公文校核'},
  {id:'docs.review',editor:'docs',name:'审阅修改'},
  {id:'docs.minutes',editor:'docs',name:'技术架构委员会会议纪要',template:'committee-minutes',uses:['docs.check','docs.review'],tool:'draft_minutes'},
  {id:'docs.assessment',editor:'docs',name:'开源技术准入评估',template:'open-source-review',uses:['docs.review'],tool:'fill_assessment'},
  {id:'sheets.check',editor:'sheets',name:'数据核对'},
  {id:'sheets.formulas',editor:'sheets',name:'公式审查'},
  {id:'slides.layout',editor:'slides',name:'集团汇报选版'},
  {id:'slides.business',editor:'slides',name:'经营复盘'},
  {id:'slides.metrics',editor:'slides',name:'指标口径校验'},
  {id:'slides.visual',editor:'slides',name:'集团视觉规范'}
] as const satisfies readonly {id:string;editor:Editor;name:string;template?:string;uses?:readonly string[];tool?:string}[]

export const profiles=capabilities.filter(item=>'template' in item)
// One tool may serve multiple registered templates. Undeclared templates
// cannot borrow another template's grant through the registry order.
export function permitsTool(kind:Editor,template:string|undefined,name:string,
  grants:readonly {tool:string;template:string}[]=profiles){
  return !grants.some(p=>p.tool===name)||kind==='docs'&&grants.some(p=>p.tool===name&&p.template===template)
}
export type Profile=typeof profiles[number]
export type Binding={id:string;version:string}
export type Pack=Binding&{body:string;description:string}
export const profileFor=(name:unknown)=>profiles.find(item=>item.name===name)

export function declined(query:string,name=''){
  const text=query.replace(/[\s「」“”]/g,'')
  return /(?:不要|不用|禁用|无需|别|不使用|不启用|关闭|禁止)(?:自动|使用|调用|任何|所有|全部|的|匹配|选择|启用)*(?:技能|skills?)/i.test(text)||
    !!name&&['不要','禁用','不用','不','别用','不启用','禁止','关闭','无需'].some(no=>text.replace(/使用|调用/g,'').includes(no+name))
}

export function boundProfile(packs:Pack[],bindings:Binding[],template:unknown){
  const profile=profiles.find(p=>p.template===template)
  if(!profile)return
  const pack=packs.find(p=>p.id===profile.id)
  if(pack&&bindings.some(b=>b.id===pack.id&&b.version===pack.version))return {...pack,name:profile.name}
}

export function permittedDependency(profile:Profile,name:string){
  const item=capabilities.find(entry=>entry.name===name)
  return !!item&&(profile.uses as readonly string[]).includes(item.id)
}
