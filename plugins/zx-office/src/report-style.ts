import {isReportRequest} from './group-plan.ts'

export const modes={auto:'智能选择',standard:'集团标准模板',brand:'集团自由排版',free:'自由设计'} as const
export type Choice=keyof typeof modes
export type ReportMode=Exclude<Choice,'auto'>
export const visualSkill={
  name:'集团视觉规范',
  description:'沿用正式汇报的母版、标准色和标题层级，正文按证据构图',
  body:'沿用本地汇报母版，保留封面与页眉，不把标识当作内容。正文先给可核验的结论，再呈现证据。比较用同尺度，流程用有序节点，异单位并列展示。简短结论可单独成页，避免每页都用等宽卡片。',
  palette:{ink:'#123B60',deep:'#003E77',accent:'#0076BC',paper:'#FFFFFF',mist:'#E5F1FA',muted:'#365976',font:'Microsoft YaHei'}
} as const

export function reportMode(query:string,choice:Choice):ReportMode{
  if(choice!=='auto')return choice
  if(/(?:不用|不要|不使用|不套用|不基于|不依赖|无|无需|禁用)(?:集团|任何|固定|现有|默认|标准)*模板|不用集团|不使用集团|自由设计|自定义风格|墨绿|红色主题|暗色/i.test(query))
    return /保留集团|沿用集团|集团风格|集团自由排版/.test(query)?'brand':'free'
  if(/集团自由排版|保留集团视觉|仅保留集团/.test(query))return 'brand'
  if(/集团标准|集团模板|正式汇报|董事会|上报材料|固定版式/.test(query))return 'standard'
  if(/集团自由排版|集团风格|动态构图|自由排版|业务架构|流程图|图解|多种布局|多样化/.test(query))return 'brand'
  if(/培训课件|产品发布会|创意演讲|科普|品牌路演|宣讲/.test(query))return 'free'
  return 'standard'
}

// Only new-deck requests use this path. Keep edits, questions and previews on the native agent.
export function createsReport(query:string){
  return isReportRequest(query.replace(/自由设计|自定义风格|不用集团|不使用集团|墨绿|红色主题|暗色/g,' '))
}
