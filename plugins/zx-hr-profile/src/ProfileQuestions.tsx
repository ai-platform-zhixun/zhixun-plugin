import {I} from './Charts'
import {Card} from './ui'
import {InsightLogo} from './InsightLogo'
import type {Report} from './department-report'
import type {WorkSummary} from './work-priorities'

export type AskProfile=(question:string,lines?:string[])=>void
type Prompt={question:string;lines?:string[]}

function suggestions(model:Report|undefined,work:WorkSummary|undefined,peers:boolean):Prompt[]{
  if(peers)return ['哪些组织有编制空缺？','梯队需要怎么调整？','持续高负荷集中在哪？','重点工作进展如何？'].map(question=>({question}))
  const prompts:Prompt[]=[]
  if(model){
    const {items,issues,d,insight}=model
    const load=items.find(p=>p.id==='load'&&p.keys.length)
    const care=items.find(p=>p.id==='care'&&p.keys.length)
    if(load)prompts.push({question:'负荷为什么偏高，需要增加人手吗？',
      lines:[load.title,load.analysis,load.advice,'判断补员需求时，应先区分短期出勤变化和长期专业力量不足。']})
    if(insight)prompts.push({question:'智能应用岗应优先补强哪些力量？',lines:[insight.title,insight.analysis,insight.advice]})
    else if(d.scenario)prompts.push({question:'不增编，如何补强中级力量？',lines:[d.grades.analysis,d.grades.advice]})
    if(issues[3].length)prompts.push({question:'哪些岗位能力有差距，如何补强？',
      lines:[...issues[3],...items.filter(p=>p.tab===3&&p.keys.length).map(p=>p.advice)]})
    if(care&&!load)prompts.push({question:'持续高负荷集中在哪里？',lines:[care.title,care.analysis,care.advice]})
    if(issues[2].length)prompts.push({question:'人员配置需要怎样调整？',lines:items.filter(p=>p.tab===2&&p.keys.length).flatMap(p=>[p.analysis,p.advice])})
  }
  if(work?.analysis)prompts.push({question:'重点工作需要哪些专业支持？',lines:[work.analysis,work.advice]})
  for(const question of ['哪些岗位缺编或超编？','人员配置有哪些问题？','哪些岗位负荷集中？','重点工作进展如何？']){
    if(prompts.length>=4)break
    prompts.push({question})
  }
  return prompts
}

export function Questions({ask,model,work,peers=false}:{ask:AskProfile;model?:Report;work?:WorkSummary;peers?:boolean}){
  return <Card className="dm-questions">
    <h2><InsightLogo size={28}/>问问智询</h2>
    <div>{suggestions(model,work,peers).map(({question,lines})=>
      <button type="button" key={question} onClick={()=>ask(question,lines)}>{question}<I k="right" s={17}/></button>)}</div>
  </Card>
}
