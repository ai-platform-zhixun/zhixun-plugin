export const axisNames=['学习能力','分析思维','信息获取','信息理解','责任感','自信','自觉自律','积极主动','坚韧不拔','合作精神','沟通意识','严谨细致','创新精神','内归因','偏执','抑郁','焦虑'] as const
export const motiveNames=['学习成长','人际和谐','条件待遇','追求独立','成就欲望','尊重认可'] as const
export const recommendations=['不宜使用','慎重使用','推荐','积极推荐','强烈推荐'] as const

export type Indicator={
  name:string;score:number;grade:'优势'|'中等'|'待发展';description:string;application:string
}
export type Motive={name:string;score:number;brief:string;detail:string;actions:string[]}
export type Assessment={
  number:string;project:string;day:string;overall:number;stars:number;answered:number;total:number
  seconds:number;limit:number;points:Indicator[];values:Motive[]
  featureIntro?:string;valueIntro?:string;incentiveIntro?:string
}
type Traits={day:string;axes:{name:string;value:number;tag:string}[]}
type Scores={overall:number;aptitude:number[];values:number[]}

export function topMotives(report:Assessment){
  return [...report.values].sort((a,b)=>b.score-a.score).slice(0,3)
}

function text(v:unknown){return typeof v==='string'&&v.trim().length>0}
function whole(v:number,lo:number,hi:number){return Number.isInteger(v)&&v>=lo&&v<=hi}

// A supplemental report must agree with both of the employee's visible score sheets.
export function assessment(input:unknown,traits:Traits,scores:Scores):Assessment|undefined{
  if(!input||typeof input!=='object')return
  const r=input as Assessment
  if(!text(r.project)||!text(r.number)||!text(r.day)||r.day!==traits.day||
    !Number.isFinite(r.overall)||r.overall!==scores.overall||r.overall<1||r.overall>9||
    !whole(r.stars,1,5)||!whole(r.total,1,10000)||!whole(r.answered,0,r.total)||
    !whole(r.limit,1,86400)||!whole(r.seconds,0,r.limit)||
    !Array.isArray(r.points)||r.points.length!==17||!Array.isArray(r.values)||r.values.length!==6||
    traits.axes.length!==10||scores.aptitude.length!==4||scores.values.length!==6)return
  if(!axisNames.every((name,i)=>{
    const p=r.points[i]
    if(!p||p.name!==name||!whole(p.score,1,9)||!['优势','中等','待发展'].includes(p.grade)||
       !text(p.description)||typeof p.application!=='string'||(i<14&&p.grade!=='中等'&&!text(p.application)))return false
    if(i<4)return scores.aptitude[i]===p.score
    if(i>=14)return true
    const a=traits.axes[i-4]
    return a?.name===name&&a.value===p.score&&a.tag===p.grade
  }))return
  if(!motiveNames.every((name,i)=>{
    const m=r.values[i]
    return m?.name===name&&m.score===scores.values[i]&&whole(m.score,0,100)&&text(m.detail)&&
      typeof m.brief==='string'&&Array.isArray(m.actions)&&m.actions.every(text)
  }))return
  if(topMotives(r).some(m=>!text(m.brief)||!m.actions.length))return
  if([r.featureIntro,r.valueIntro,r.incentiveIntro].some(t=>t!==undefined&&!text(t)))return
  return r
}
