import {behaviorLabel} from './assessment-language.ts'

type Row=Record<string,string>
const definitions=[
  ['外向性','先思后说','主动交流','更习惯先独立梳理，再带着结论参加讨论。','更习惯边交流边形成想法，愿意主动发起讨论。'],
  ['宜人性','直陈分歧','注重共识','遇到不同看法，倾向于直接说出分歧。','讨论时倾向于先听取各方意见，寻找共同点。'],
  ['尽责性','灵活安排','计划有序','倾向于随任务变化调整顺序，保留临时安排的空间。','倾向于提前规划，按约定的节点核对进度。'],
  ['情绪稳定性','感受敏锐','心态平稳','对环境和气氛的变化感受较为明显。','面对突发变化时，自述心情起伏较小。'],
  ['开放性','偏好熟悉方法','探索新法','面对新问题时，倾向于先采用熟悉的做法。','愿意接触不同观点，尝试新的解决办法。']
] as const

type Trait = {title:string;label:string;basis:string;description:string}

const workplaceItems=['责任感','自信','自觉自律','积极主动','坚韧不拔','合作精神','沟通意识','严谨细致','创新精神','内归因']
const validDay=(day:string,when:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&day<=when&&
  Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day

// The recorded category drives grouping. Never assign a grade by score, peer rating or job.
function workplaceReport(rows:Row[],when:string){
  const day=rows[0]?.测评日
  if(rows.length!==workplaceItems.length||!validDay(day,when)||
    new Set(rows.map(r=>r.指标)).size!==workplaceItems.length)return
  if(rows.some(r=>r.版本!=='WORK10-D1'||r.来源!=='性格测评'||r.测评日!==day||
      !workplaceItems.includes(r.指标)||!/^[1-9]$/.test(r.得分)||
      !['优势','中等','待发展'].includes(r.等级)||!r.释义?.trim()))return
  const axes=rows.map(r=>({name:r.指标,value:Number(r.得分),tag:r.等级,description:r.释义}))
  const byGroup=(level:string):Trait[]=>axes.filter(a=>a.tag===level)
    .sort((a,b)=>level==='优势'?b.value-a.value:a.value-b.value)
    .map(a=>({title:a.name,label:behaviorLabel(a.name,a.tag)??a.description,description:a.description,basis:a.tag+' · '+a.value+' 分'}))
  const positive=byGroup('优势'),cautions=byGroup('待发展')
  const tags=positive.map(t=>t.title)
  const brief='性格测评'+(positive.length?'显示，'+positive.map(t=>t.label).join('、'):'未列出突出优势')+'。'+
    (cautions.length?'需要留意的表现有'+cautions.map(t=>t.label).join('、')+'。':'')
  const pick=tags[0]??cautions[0]?.title
  return {axes,tags,positive,cautions,day,brief,primary:Math.max(0,axes.findIndex(a=>a.name===pick)),report:true}
}

export function readPersonality(rows:Row[],when:string,report:Row[]=[]){
  if(report.length)return workplaceReport(report,when)
  const r=rows[0]
  if(rows.length!==1||r.版本!=='BF5-D1'||!['性格测评','模拟自评'].includes(r.来源))return
  const day=r.测评日
  if(!validDay(day,when))return
  const axes=definitions.map(([name,low,high,lower,higher])=>{
    const value=Number(r[name])
    const distance=Math.abs(Math.round(value*10)-30)
    const tag=distance<6?'':value>3?high:low
    const description=tag?(value>3?higher:lower):'本项接近量表中点，未呈现明显的单向偏好。'
    return {name,value,distance,tag,description}
  })
  if(axes.some(a=>!Number.isFinite(a.value)||a.value<1||a.value>5||!Number.isInteger(a.value*10)))return
  // Order neutral display tags by distance from the midpoint, never by desirability.
  const prominent=axes.filter(a=>a.tag).sort((a,b)=>b.distance-a.distance).slice(0,3)
  const tags=prominent.map(a=>a.tag)
  const positive:Trait[]=[],cautions:Trait[]=[]
  const brief=tags.length?'性格测评显示偏向“'+tags.slice(0,2).join('”“')+'”。':'性格测评五项均接近量表中点。'
  return {axes,tags,positive,cautions,day,brief,report:false,primary:axes.indexOf(prominent[0]??axes[0])}
}

export type Personality=NonNullable<ReturnType<typeof readPersonality>>

const sources=['上级','同事','下级']
const valid=(v:string)=>Number.isFinite(Number(v))&&Number(v)>=1&&Number(v)<=5
export function compareFeedback(rows:Row[]){
  const feedback=rows.filter(r=>r.轮次&&r.能力&&sources.includes(r.来源)&&
    Number.isInteger(Number(r.人数))&&Number(r.人数)>=(r.来源==='上级'?1:3)&&valid(r.组均值))
  // Different rounds, missing groups and duplicate results are never combined.
  const dimensions=[...new Set(feedback.map(r=>r.能力))]
  const pairs=dimensions.flatMap(name=>{
    const items=feedback.filter(r=>r.能力===name&&r.来源!=='下级')
    const boss=items.find(r=>r.来源==='上级'),peer=items.find(r=>r.来源==='同事')
    if(items.length!==2||!boss||!peer||boss.轮次!==peer.轮次)return []
    return [{name,manager:Number(boss.组均值),peer:Number(peer.组均值),round:boss.轮次}]
  })
  const comparable=new Set(feedback.map(r=>r.轮次)).size===1
  const radar=comparable&&pairs.length===dimensions.length&&pairs.length>=3&&pairs.length<=8&&
    rows.filter(r=>r.来源==='上级'||r.来源==='同事').length===2*pairs.length?pairs:[]
  const groups=comparable?pairs.map(pair=>{
    const others=feedback.filter(r=>r.能力===pair.name&&r.来源==='下级')
    const report=others.length===1?Number(others[0].组均值):undefined
    const values=[pair.manager,pair.peer,report??pair.peer]
    return {...pair,report,spread:Math.round(100*(Math.max(...values)-Math.min(...values)))/100}
  }):[]
  const gap=groups.filter(g=>g.spread>=1).sort((a,b)=>b.spread-a.spread)[0]
  const concern=groups.find(g=>g.name==='协作推进'&&Math.max(g.manager,g.peer)<3)
  return {feedback,radar,gap,concern,pairs:groups}
}

type Context={
  personality?:Personality
  evaluation:ReturnType<typeof compareFeedback>
  observed:Row[]
  lead:boolean
  contribution:boolean
  reused:boolean
}

export function collaborationReading({personality,evaluation,observed,lead,contribution,reused}:Context){
  const {gap,concern,pairs,feedback}=evaluation
  const behavior=observed.find(r=>r.情境==='协作')?.观察结果
  const primary=personality?.axes[personality.primary]
  const outreach=personality?.axes.find(a=>a.name==='外向性')?.tag
  const contrast=(outreach==='主动交流'&&behavior==='先独立准备再讨论')||
    (outreach==='先思后说'&&behavior==='主动协调接口人')
  const preference=personality?(contrast?'性格测评偏向“'+outreach+'”，主管观察到其习惯“'+behavior+'”。':
    personality.brief+(behavior?'主管观察到其习惯“'+behavior+'”。':primary?.tag?primary.description:'')):''
  const rating=gap?'“'+gap.name+'”一项，上级 '+gap.manager.toFixed(1)+' 分，同事 '+gap.peer.toFixed(1)+' 分'+
    (gap.report==null?'':'，下级 '+gap.report.toFixed(1)+' 分')+'。':
    pairs.length?'上级和同事对 '+pairs.length+' 项行为的评分差距均小于 1 分。':
    feedback.length?'可见评价尚不足以逐项比较上级与同事的看法。':
    '暂无可展示的分组评价。'
  const topic=gap?.name
  const shared=concern&&topic!=='协作推进'?'双方对“协作推进”的评分都低于中点，分别为 '+concern.manager.toFixed(1)+' 和 '+concern.peer.toFixed(1)+' 分。':''
  const verify=topic==='责任落实'?'核实其是否对跨部门交付的最终结果负责':
    topic==='学习迁移'?'核实其他部门能否独立采用其推广的方法':
    topic==='沟通表达'?'向合作单位核实其处理重大分歧的实际效果':
    '核实合作部门是否认可其牵头取得的共同成果'
  const decision=topic==='人才辅导'?'评估其能否承担更大团队的培养责任，建议看已培养的骨干中，有多少人能独立接任关键岗位。':
    concern&&lead?'已有专业牵头实绩。建议把专业负责与跨部门统筹分开授权，后者需有多方认可的共同交付结果。':
    lead?(gap?'已有专业牵头实绩。扩大到跨部门统筹前，建议'+verify+'。':
    reused?'已有牵头经历和跨部门复用记录。扩大授权前，建议区分专业成果推广与多部门共同决策的责任。':
    '同类专项已有牵头实绩。若考虑跨部门统筹，仍需核实合作单位是否持续采用其成果。'):
    contribution?'现岗已确认的是参与贡献。若考察跨部门负责人，建议先核实其独立承担最终交付责任的经历。':
    '缺少现岗牵头实绩。跨部门负责人考察应以共同交付结果和合作单位意见为依据。'
  const note=personality?.report?personality.brief+rating+shared:preference+(!personality&&behavior?'主管观察到其习惯“'+behavior+'”。':'')+rating+shared+decision
  const boundary=topic==='人才辅导'?'各方对人才辅导的评价存在分歧，扩大带队范围前还需考察后备梯队能否接任。':
    concern&&lead?'上级和同事对协作推进的评分均低于中点，跨部门统筹需另看共同交付实绩。':
    gap&&lead?'各方对“'+gap.name+'”的评价有分歧，跨部门统筹能力还需结合共同交付结果判断。':''
  return {note,boundary,decision,rating}
}
