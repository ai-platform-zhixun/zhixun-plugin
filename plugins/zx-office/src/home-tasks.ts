export const kinds=['docs','sheets','slides'] as const
export type Kind=typeof kinds[number]
export const pages=['home',...kinds] as const
export type Page=typeof pages[number]
export const titles={home:'办公首页',docs:'文字',sheets:'表格',slides:'演示'}
export const slideExamples=[
  ['年度经营分析报告','集团汇报风格，围绕核心指标、区域差异、风险和下期行动展开。'],
  ['项目立项汇报','围绕项目背景、目标、方案、资源和需决策事项展开。'],
  ['阶段工作复盘','围绕目标、进展、差距、经验和后续安排展开。'],
  ['年度工作部署','围绕重点方向、里程碑、责任单位、交付时间和保障措施展开。']
] as const

export function slideRequest(index:number){
  const [title,outline]=slideExamples[index]
  return '请制作一份《'+title+'》PPT。'+outline+'只使用已提供的事实，缺少必要材料时先问我。'
}
