import type {Indicator} from './assessment-report'

// Use the recorded band, never a score threshold. Health scales have no workplace label.
const behaviors:ReadonlyMap<string,readonly [string,string]>=new Map([
  ['学习能力',['善于举一反三','新情境下需要示范']],
  ['分析思维',['能灵活调整思路','易局限于最初判断']],
  ['信息获取',['善于多方求证','信息来源较单一']],
  ['信息理解',['能准确把握关键条件','易忽略适用条件']],
  ['责任感',['勇于担当','分工不清时较少担责']],
  ['自信',['敢于独立判断','受质疑时容易动摇']],
  ['自觉自律',['能自觉坚持计划','自我约束不足']],
  ['积极主动',['主动寻找改进机会','常等明确安排']],
  ['坚韧不拔',['遇阻仍能坚持','受挫后易放弃']],
  ['合作精神',['乐于分享协作','较少主动协作']],
  ['沟通意识',['主动沟通澄清','有时省略背景说明']],
  ['严谨细致',['做事细致周全','有时遗漏细节']],
  ['创新精神',['乐于尝试新方法','偏重沿用旧方法']],
  ['内归因',['善于反思自身做法','较少反思自身做法']]
])

const healthTopics=new Map([
  ['偏执','人际信任'],['抑郁','情绪状态'],['焦虑','压力反应']
])

export function healthTopic(name:string){
  return healthTopics.get(name)
}

export function behaviorLabel(name:string,grade:string){
  const labels=behaviors.get(name)
  return grade==='优势'?labels?.[0]:grade==='待发展'?labels?.[1]:undefined
}

export function workFindings(items:Indicator[],grade:string){
  return items.filter(p=>p.grade===grade&&behaviors.has(p.name))
}
