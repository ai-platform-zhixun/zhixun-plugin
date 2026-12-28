import type { Data } from './analysis'
import type { Reading } from './executive-reading'
import { askAxis, axes, reviewTraits, type ReviewGroup as Group, type ReviewSignal as Sign } from './review-traits.ts'
import { commentsFor } from './review-comments.ts'
import { rows } from './layered-model.ts'

export { axes }

export const scopeRelease='SIM-1.3-ORG-d9ef64951f0b22488e60f6823ae7b6a7bb35b063acfa58800a3cd58894ebdf2f'
const actions=[
  '下次遇到不同方案时，请其说清选择依据和各自影响。',
  '下次交付前，先约定完成日期和验收结果。',
  '跨组任务启动时，请其把分工和交接时间发给协作方。',
  '下次安排一项由其跟进到完成的工作，明确谁负责解决中途的问题。',
  '请其从重复工作中选一个环节试行简化，对照调整前后的耗时。',
  '下次实施前，请其列出可能影响业务的情况和应对办法。'
]
type Row=[string,string,string]
const round=(v:number)=>Math.round(v*10)/10
const average=(values:number[])=>round(values.reduce((s,v)=>s+v,0)/values.length)
const strongest=(a:number[])=>a.indexOf(Math.max(...a))
const weakest=(a:number[])=>a.indexOf(Math.min(...a))
export function summarizeReview(input:Group[],period:string){
  const groups=input.filter(g=>g.label&&Number.isSafeInteger(g.count)&&g.count>=3&&g.scores.length===axes.length&&
    g.scores.every(v=>Number.isFinite(v)&&v>=0&&v<=100))
    .map(g=>g.label==='上级'?g:{...g,original:undefined})
  if(!groups.length)return
  const count=groups.reduce((s,g)=>s+g.count,0)
  const scores=axes.map((_,i)=>round(groups.reduce((s,g)=>s+g.scores[i]*g.count,0)/count))
  const spreads=axes.map((_,i)=>groups.map(g=>g.scores[i]))
  const gaps=spreads.map(a=>round(Math.max(...a)-Math.min(...a)))
  const high=strongest(scores),low=weakest(scores),diff=strongest(gaps),gap=gaps[diff]
  const best=groups[strongest(spreads[diff])],last=groups[weakest(spreads[diff])]
  const overall=average(scores)
  const main=axes[high]+' '+scores[high]+' 分'
  const strength=scores[high]===scores[low]?'六项均为 '+scores[high]+' 分。':main+'，是六项中得分最高的一项。'
  const contrast=gap?axes[diff]+'的评分相差 '+gap+' 分，'+best.label+' '+best.scores[diff]+' 分，'+last.label+' '+last.scores[diff]+' 分。':
    groups.length===1?'本轮仅有'+groups[0].label+'反馈。':'各组分项评分一致。'
  const weak=axes[low]+' '+scores[low]+' 分，比'+axes[high]+'低 '+round(scores[high]-scores[low])+' 分。'
  const detail=gap>=8||low===high?contrast:weak
  const focus=gap>=8?last:groups[weakest(spreads[low])]
  const opinion=focus.suggestion||groups.find(g=>g.suggestion)?.suggestion
  const next=opinion?opinion+'。':actions[gap>=8?diff:low]
  const {positive,actions:observations}=reviewTraits(groups,scores,gaps)
  const strengths=period.endsWith('跟岗反馈')?[...observations,...positive]:[...positive,...observations]
  const attention:Sign[]=[]
  if(gap>=8)attention.push({label:axes[diff]+'有分歧',axis:diff,kind:'attention',meaning:'关注',
    rule:'同一项的最高与最低组均分相差至少 8 分。',fact:contrast})
  if(scores[low]<80&&(gap<8||diff!==low))attention.push({label:axes[low]+'待加强',axis:low,kind:'attention',meaning:'关注',
    rule:'单项得分低于 80 分。',fact:low===high?strength:weak})
  const signals:Sign[]=[...strengths,...attention]
  if(!signals.length)signals.push({label:groups.length===1?groups[0].label+'反馈':high===low?'六项均衡':axes[high]+'较突出',
    axis:high,kind:'fact',meaning:'事实',rule:'只比较本轮六项表现，不与其他员工比较。',fact:strength})
  // The profile header is shared with education, performance, workload and other dimensions.
  const primary=strengths[0]
  // Prefer complementary strengths in judgment, delivery and collaboration.
  const focusAreas=['judgment','delivery','collaboration','delivery','judgment','judgment']
  const second=primary&&(strengths.find(s=>focusAreas[s.axis]!==focusAreas[primary.axis])
    ??observations.find(s=>s.axis!==primary.axis)??strengths.find(s=>s.axis!==primary.axis)??strengths[1])
  const core=[primary,second].filter((s):s is Sign=>!!s)
  const headline=core.map(s=>s.label).join('、')
  const title=(headline||signals[0].label)+(headline&&attention.length?'，'+attention[0].label:'')
  const detailLine=attention.length?attention[0].fact:''
  const summary=count+' 人参与，综合 *'+overall+' 分*。'+(high===low?strength:main+'。')+
    (observations[0]?.example??'')+detailLine
  const tagRows:Row[]=signals.map(s=>[s.label,axes[s.axis],s.fact])
  const records:Row[]=axes.map((name,i)=>[name,scores[i]+' 分',groups.map(g=>g.label+' '+g.scores[i]+' 分').join('，')])
  const comments:Row[]=groups.map(g=>[g.label+' '+g.count+' 人',g.original?'上级评语原文':'意见归纳',
    g.original||g.summary||[g.praise,g.suggestion].filter(Boolean).join('。')||axes[strongest(g.scores)]+'得分最高'])
  const metrics:[string,string][]=[['综合得分',overall+' 分'],['参与评价',count+' 人'],['最高项',main],
    groups.length===1?['评价来源',groups[0].label]:['最大分差',gap+' 分']]
  const source=period+' · '+groups.map(g=>g.label+' '+g.count+' 人').join('、')
  const rule='满分 100 分。每组至少 3 人，各项按参与人数加权，六项等权。'
  return {period,count,groups,scores,high,low,diff,gap,overall,title,summary,next,detail,strength,contrast,signals,core,tagRows,records,comments,metrics,source,rule}
}
export type Review=NonNullable<ReturnType<typeof summarizeReview>>

// Advice can refer to a project. Scores never depend on project results.
const followUps:Record<string,[number,string]>={
  交易时段应急安排:[1,'下次联演结束前，分别列出交易、结算和技术三方需要整改的问题，定下完成时间。'],
  夜盘异常处置流程:[2,'交接已缩短到 8 分钟。下次可请接班人复述异常上报顺序，看有没有漏项。'],
  交易参数调整清单:[5,'把发现的两处日期差异加入下次参数变更的生效日检查表。'],
  做市商履约评价:[2,'请其与业务部门商定两条报价改进建议的试行品种和观察周期。'],
  异常交易预警优化:[4,'两条新规则正在试运行，可用同一批交易对比新旧规则的误报和漏报，再决定是否推广。'],
  盘中风险通知:[1,'下一次发送盘中风险通知后，按品种跟踪哪些岗位还没有回执。'],
  交易权限变更核验:[2,'可把两笔退回申请缺少的材料写进申请指引，减少会员补交次数。'],
  大额交易影响分析:[5,'参数调整后，比较四个品种在大额委托出现时的价格波动。'],
  开市前检查:[3,'下一轮可由其跟进新增的三项跨系统检查，直到各系统都返回结果。'],
  会员交易咨询:[5,'交易规则变更时，优先检查已发布的七个操作实例是否仍适用。'],
  交易连续性评估:[5,'下次恢复演练可针对已发现的两个薄弱环节，分别记录恢复交易需要多久。'],
  活跃合约流动性研究:[4,'补齐非活跃时段样本后，把四个合约的价差按时段分别展示。'],
  夜盘价格发现研究:[1,'建议把开盘和连续交易两个时段的对照结果分别列入下月研究简报。'],
  申报行为研究:[0,'试运行结束前，请其解释新样本中哪些申报容易被误判，并列出典型例子。'],
  关键岗位接续安排:[2,'还有三个岗位未确定接替人，先与各岗位负责人商定候选人和跟岗时间。'],
  跨部门轮岗安排:[2,'轮岗后，请五个部门的带教人分别反馈首次独立完成任务的时间。'],
  专业序列评价标准:[2,'可请三类专业岗位的负责人用同一份成果试评，找出对评分标准理解不一致的地方。'],
  新员工带教安排:[0,'下一轮回访重点看补充实践任务的六名员工中，哪些已能独立完成。'],
  年度人才盘点:[5,'两项跨部门培养安排都需预留接手人，避免员工调出后原岗位无人承担。'],
  人事档案校验:[1,'下一批岗位变动生效前，先逐笔比对兼岗起止日期，减少事后更正。']
}

// Independent V1.3 rating fixtures in axis order. Existing qualitative feedback
// supplies group sizes and quotations, never a numeric rating.
const profiles:Record<string,number[][]>={
  林嘉宁:[[91,94,91,93,87,90],[89,92,80,92,86,88],[90,92,84,91,84,85]],
  林沐:[[89,95,87,90,85,87],[88,93,78,89,86,90],[88,94,84,88,85,89]],
  周远航:[[94,91,88,92,86,88],[92,90,90,89,86,78],[93,91,89,90,87,83]],
  高帆:[[94,91,88,92,85,96],[91,88,76,89,87,94],[92,89,80,90,86,95]],
  李安:[[87,90,94,87,83,90],[86,88,93,86,82,89]],
  陈岳:[[96,94,86,92,85,95],[96,93,85,90,84,94],[94,91,76,89,82,91]],
  张晨:[[83,90,89,92,80,85],[81,89,91,93,82,88]]
}
export function review360(x:Data){
  const b=x.person?.基本信息
  if(!b?.工号||x.tags?.length||(x as Data&{release?:string}).release!==scopeRelease)return
  const source=x.person?.能力素质
  const original=rows(source?.分角色反馈)
  const fixed=b.单位==='集团本部'&&b.部门==='信息科技二部'?profiles[String(b.姓名)]:undefined
  const assignment=rows(x.person?.成就信息?.个人贡献)[0]
  const novice=Number(b.司龄整月)===0||fixed===profiles.张晨||assignment?.跟岗===1
  // Project participation alone does not establish a reporting line.
  const leads=fixed?fixed.length===3:assignment?.带队!=null?assignment.带队===1:
    original.some(row=>row.角色==='下级')||assignment?.分工==='牵头人'||/总监|主任|总经理|部长|主管|负责人|组长/.test(String(b.登记岗位??''))
  const labels=novice||!leads?['上级','同级']:['上级','同级','下级']
  const task=assignment?.事项
  const check=typeof assignment?.跟进==='string'?assignment.跟进:undefined
  const key=fixed?String(b.姓名):String(task??'')
  const groups=labels.map(label=>original.find(g=>g.角色===label))
  let seed=17
  for(const c of String(b.工号))seed=(seed*31+c.charCodeAt(0))>>>0
  const pick=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
  const high=pick(6),low=(high+1+pick(5))%6, split=pick(3)
  const series=groups.map((g,i)=>{
    const scores=fixed?.[i]??axes.map((_,j)=>j===high?91+pick(6):j!==low?82+pick(8):
      split===0?75+pick(5):split===1?(i===1?74:85)+pick(3):80+pick(3))
    const label=labels[i]
    const rosterSize=i===1?assignment?.同级人数:i===2?assignment?.下级人数:undefined
    const count=Number(g?.人数??rosterSize??(fixed===profiles.陈岳&&i===2?3:[3,5,4][i]))
    const praise=String(g?.肯定||''),suggestion=String(g?.建议||'')
    // Registered feedback takes precedence. In the fixed examples, collaborators
    // may describe a different well-rated behavior from the manager.
    const ranked=axes.map((_,j)=>j).sort((a,b)=>scores[b]-scores[a])
    const observed=!fixed&&i>0&&scores[ranked[i]]>=87?ranked[i]:ranked[0]
    const fallback=commentsFor(key,label,observed,weakest(scores),check)
    return {label,count,scores,praise,suggestion,...(i===0?
      {original:String(g?.评语原文||fallback.original)}:
      {summary:praise?praise+'。'+(suggestion?'建议'+suggestion+'。':''):fallback.summary})}
  })
  const result=summarizeReview(series,novice?'2026 年 11 月 · 跟岗反馈':'2026 年 11 月 · 360评价')
  if(!result)return
  const follow=task&&followUps[String(task)]
  if(fixed===profiles.张晨)result.next='下次跟岗可安排一次模拟告警，请张晨独立说明上报顺序和交接内容。'
  else if(!original.length&&follow&&follow[0]===(result.gap>=8?result.diff:result.low))result.next=follow[1]
  return result
}

export function reviewAnswer(v:Review|undefined,text:string){
  if(!v)return
  const tag=v.signals.find(s=>text.includes(s.label))
  if(tag)return [v.source,tag.label+'。'+tag.fact,tag.rule]
  const i=askAxis(text)
  if(i>=0){
    const signals=v.signals.filter(s=>s.axis===i)
    return [v.source,v.records[i].join(' · '),...signals.map(s=>s.label+'。'+(s.kind==='strength'?s.rule:s.fact)),
      ...(!signals.length?['本轮没有足够依据将'+axes[i]+'列为突出特点。']:[])]
  }
  if(!/能力素质|360|分角色|上级评价|同级评价|下级评价|评分分歧|六项评分|雷达图|上级.*同级|做事特点|行为特点/.test(text))return
  const labels=v.signals.filter(s=>s.meaning==='达标').map(s=>s.label)
  return [v.source,...(labels.length?['本轮得到肯定的表现有'+labels.join('、')+'。']:[]),
    v.summary.replaceAll('*',''),...(/一致|差异|分歧/.test(text)&&!v.summary.includes(v.contrast)?[v.contrast]:[]),v.next,
    ...v.comments.map(row=>row.join(' · '))]
}
export function withReview(r:Reading,x:Data):Reading{
  const v=review360(x)
  if(!v||!r.employee)return r
  r.review=v
  const d=r.dimensions[2]
  const positives=v.signals.filter(s=>s.meaning==='达标')
  const labels=[...new Set([...v.core,...positives])].slice(0,5).concat(v.signals.filter(s=>s.meaning!=='达标')).map(s=>s.label)
  const proof=[v.source,v.rule,...[...v.records,...v.comments,...v.tagRows].map(row=>row.join(' · '))]
  r.dimensions[2]={...d,tags:labels,summary:v.summary,proof,next:v.next,bars:undefined}
  const point={index:2,title:'能力素质',text:v.summary.replaceAll('*',''),cue:v.overall+' 分',tag:labels[0]}
  const index=r.lead.findIndex(p=>p.index===2)
  const lead=[...r.lead]
  if(index>=0)lead[index]=point
  else {
    const annual=lead.findIndex(p=>p.index===3)
    const project=lead.findIndex((p,i)=>p.index===3&&i!==annual)
    if(annual>=0&&project>=0){
      lead[annual]={...lead[annual],title:'绩效与成果',text:lead[annual].text+lead[project].text}
      lead.splice(project,1)
    }
    lead.splice(2,0,point)
  }
  r.lead=lead
  const rest=r.tags.filter(t=>!d.tags.includes(t))
  const [first,second]=v.core.map(s=>s.label)
  const watch=v.signals.find(s=>s.meaning==='关注')
  r.tags=Array.from(new Set([...rest.slice(0,1),first,...rest.slice(1,3),second,...rest.slice(3),watch?.label]
    .filter((s):s is string=>!!s)))
  if(r.coverage){
    const c=r.coverage
    c.titles[2]=v.title
    c.measures[2]=v.metrics
    c.panels[2]=[...v.signals.map(s=>({...s,period:v.period,source:v.source,subject:r.name,dimension:d.name,
      key:'360/'+s.label,panel:'测评记录'})),...c.panels[2]]
  }
  const q='360评价中，哪些表现得到认可？'
  const topics=[q]
  if(first)topics.push('为什么说'+r.name+'“'+first+'”？')
  r.questions=[...topics.map((title):[string,string]=>[title,reviewAnswer(v,title)!.join(' ')]),
    ...r.questions.filter(([title])=>!title.includes('360')&&!topics.includes(title))]
  return r
}
