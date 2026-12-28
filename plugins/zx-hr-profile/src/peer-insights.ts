// Only the server's direct children cross this boundary. Neither the directory nor leaf evidence is consulted.
export type Peer={
  path:number[];label:string;count:number;groups_n:number;slots?:number;present_n?:number
  managers?:number;manager_plan?:number;target_mid?:number;junior?:number;middle_n?:number;senior?:number
  young:number;older:number;fresh?:number;move_month?:string;before_n?:number;hires?:number;exits?:number;transfers?:number;prior_year?:number|null
  assessed?:number;gap?:number;unregistered?:number;high_n?:number;sustained?:number;frequent?:number;covered?:number
  hours_n?:number;available?:number;last_rate?:number|null;prior_rate?:number|null
  last_hours?:number;last_capacity?:number;year_hours?:number;year_capacity?:number
  conditional?:number;conditions?:string[]|null;outstanding?:string[]|null;next_item?:string|null;planItems?:string[]
  due?:number;met?:number;upcoming?:number;projects?:number;priority?:string;outlook?:string
}
export const peerTopics=['组织结构','人员配置','组织能力','工时投入','重点工作']
export const pct=(n:number,d:number)=>d>0?(100*n/d).toFixed(1)+'%':'—'
export const signed=(n:number)=>n>0?'+'+n:String(n)
export const loadRate=(r:Peer)=>r.available&&r.hours_n!=null?100*r.hours_n/r.available:null
export const deficit=(r:Peer)=>r.slots==null?0:r.slots-r.count
export const midRate=(r:Peer)=>r.middle_n==null?null:100*r.middle_n/Math.max(1,(r.junior??0)+r.middle_n+(r.senior??0))
export const weakMiddle=(r:Peer)=>r.target_mid!=null&&midRate(r)!=null&&midRate(r)!<r.target_mid-5
export const late=(r:Peer)=>(r.due??0)-(r.met??0)
const total=(rows:Peer[],value:(p:Peer)=>number)=>rows.reduce((n,r)=>n+value(r),0)
export function validatePeers(rows:Peer[],path:number[],count:number){
  return path.length<=1&&rows.length>0&&total(rows,r=>r.count)===count&&
    rows.every((r,i)=>r.path.length===path.length+1&&path.every((v,j)=>r.path[j]===v)&&
      r.path[path.length]===i&&!!r.label&&Number.isInteger(r.count)&&r.count>=0)
}
const top=(rows:Peer[],score:(r:Peer)=>number)=>[...rows].sort((a,b)=>score(b)-score(a)||b.count-a.count)[0] as Peer|undefined
export type Finding={title:string;why:string;action:string;focus?:Peer}
export type Benchmark={rank:number;size:number;average:number;last?:number|null;year?:number|null;now:number}
export function benchmark(units:Peer[]|undefined,path?:number[]):Benchmark|undefined{
  if(!units||path?.length!==1)return
  const valid=units.filter(r=>loadRate(r)!=null&&r.path.length===1)
  const own=valid.find(r=>r.path[0]===path[0])
  if(!own||valid.length<2)return
  const value=(r:Peer)=>Number(loadRate(r)!.toFixed(2))
  return {last:own.last_rate,year:own.prior_rate,now:loadRate(own)!,rank:1+valid.filter(r=>value(r)>value(own)).length,size:valid.length,
    average:100*total(valid,r=>r.hours_n!)/total(valid,r=>r.available!)}
}
function history(rows:Peer[],hours:'last_hours'|'year_hours',capacity:'last_capacity'|'year_capacity'){
  if(!rows.length||rows.some(r=>r[hours]==null||!(r[capacity]!>0)))return null
  return 100*total(rows,r=>r[hours]!)/total(rows,r=>r[capacity]!)
}
export const unresolved=(r:Peer)=>Math.max(0,late(r)-(r.conditional??0))
export function workState(r:Peer){
  const conditions=r.conditional??0,other=unresolved(r)
  if(r.due==null)return '—'
  const parts=[]
  if(conditions)parts.push(conditions+' 项有条件通过')
  if(other)parts.push(other+' 项未按期验收')
  if(r.upcoming)parts.push(r.upcoming+' 项待交付')
  return parts.join(' · ')||(r.due?'全部按期通过':'当月无到期项')
}
export function movement(r:Peer){
  if(!r.move_month||r.before_n==null)return '—'
  const n=r.count-r.before_n
  const flow=[r.hires?'入职 '+r.hires:'',r.exits?'离职 '+r.exits:'',r.transfers?'净调'+(r.transfers>0?'入 ':'出 ')+Math.abs(r.transfers):''].filter(Boolean)
  return Number(r.move_month.slice(-2))+' 月'+(n?(n>0?'净增 ':'净减 ')+Math.abs(n)+' 人':'持平')+(flow.length?' · '+flow.join('、'):'')
}
export function changeText(now:number|null,ref:number|null|undefined){
  return now==null||ref==null?'—':signed(Number((now-ref).toFixed(2)))+' 个百分点'
}
export function comparePeers(rows:Peer[],ref?:Benchmark){
  const group=rows[0].path.length===1,tier=group?'单位':'部门'
  const count=total(rows,r=>r.count),largest=top(rows,r=>r.count)!
  const planned=rows.filter(r=>r.slots!=null),slots=total(planned,r=>r.slots!)
  const available=rows.filter(r=>r.present_n!=null)
  const staffed=total(available,r=>r.present_n!)
  const missing=planned.filter(r=>deficit(r)>0),excess=planned.filter(r=>deficit(r)<0)
  const short=top(missing,deficit),vacant=total(missing,deficit)
  const manager=rows.filter(r=>r.manager_plan!=null&&r.managers!==r.manager_plan)
  const ladder=rows.filter(weakMiddle)
  const assessed=rows.filter(r=>r.assessed),gaps=assessed.filter(r=>r.gap)
  const complete=assessed.filter(r=>r.unregistered===0)
  const gap=top(complete.filter(r=>r.gap),r=>r.gap!/r.assessed!)
  const loads=rows.filter(r=>loadRate(r)!=null)
  const rate=loads.length?100*total(loads,r=>r.hours_n!)/total(loads,r=>r.available!):null
  const high=total(loads,r=>r.high_n!),persistent=total(loads,r=>r.sustained!)
  const pressure=top(loads.filter(r=>r.sustained),r=>r.sustained!/r.covered!)
  const concentration=top(loads.filter(r=>r.high_n),r=>r.high_n!/r.covered!)
  const delivery=rows.filter(r=>r.due!=null)
  const due=total(delivery,r=>r.due!),met=total(delivery,r=>r.met!)
  const delays=delivery.filter(r=>late(r)>0)
  const delayed=top(delays,late)
  const weak=top(ladder,r=>r.target_mid!-midRate(r)!)
  const burden=pressure??concentration
  const conditional=total(delivery,r=>r.conditional??0)
  const other=total(delivery,unresolved)
  // A historical company remains comparable after a departmental reorganization.
  // Use its prior period only when the current totals match its direct children.
  if(ref&&(rate==null||Math.abs(ref.now-rate)>0.00001))ref=undefined
  const running={last:ref?.last??history(loads,'last_hours','last_capacity'),year:ref?.year??history(loads,'year_hours','year_capacity'),
    ref,rank:ref?.rank??null,gap:ref&&rate!=null?rate-ref.average:null}
  const team=[
    {count:new Set([...missing,...excess,...manager]).size,covered:planned.length},
    {count:ladder.length,covered:rows.filter(r=>r.target_mid!=null&&midRate(r)!=null).length},
    {count:assessed.filter(r=>r.unregistered||r.gap).length,covered:assessed.length}
  ]
  const conditionFocus=top(delivery.filter(r=>r.conditional),r=>r.conditional!)
  const caution=conditional>0&&!other
  const highlight=top(delivery.filter(r=>r.upcoming),r=>r.upcoming!)
  const ageFocus=top(rows.filter(r=>r.count&&r.older>r.young&&r.young*count<r.count*total(rows,u=>u.young)),r=>r.older/r.count)
  const read:Finding[]=[
    !planned.length?{title:'先看队伍规模',why:'缺少核定编制，人数多不能说明超编。',action:'取得同一时期的编制标准后再判断是否需要调配。'}:
    short?{title:short.label+'有编制空缺',focus:short,
      why:short.sustained?'空缺与持续高负荷出现在同一'+tier+'，需要先确认二者是否落在相同职责上。':'有可用名额，但没有足够证据说明空缺已影响运转。',
      action:manager.length?'把管理人数差异与总量缺口分开处理，先确认管理分工能否覆盖。':'先在现有编制内调配，有持续缺口再补人。'}:
    excess.length?{title:excess[0].label+'在册超过可用编制',focus:excess[0],why:'其他'+tier+'的空缺不能直接抵消这部分超编。',action:'先核对实际分工与人员归属，再安排调配。'}:
    {title:'在册与编制相符',why:'现有编制没有总量缺口，但满编不代表人员结构合适。',action:'若负荷持续集中，优先核对内部配置。'},
    weak?{title:weak.label+'中级力量偏少',focus:weak,why:'中级占比低于本部门参考区间，可能让资深人员承担更多日常交付。',action:'先评估内部独立履职能力，再决定培养或调入中级人员。'}:
    group&&ageFocus?{title:ageFocus.label+'宜先看经验接续',focus:ageFocus,
      why:'45 岁及以上人数多于 35 岁以下，年轻人员占比也低于集团。年龄结构提示接续需求，不能据此认定人才断层。',
      action:'先核对需要多年经验的专业方向是否有能独立承担工作的人员，再安排培养。'}:
    {title:'按职责比较队伍结构',focus:largest,why:group?'各单位的专业分工和职级体系不同，统一中级比例会掩盖用人差异。':'年龄构成只能说明队伍特点，不能据此断定人才断层。',action:'结合各自的职级目标、专业评定和实际负荷判断是否需要调整。'},
    gap?{title:gap.label+'优先做专业评定',focus:gap,why:'在技能登记完整的'+tier+'中，自评低于参考的人员占比最高。先区分标准差异和实际能力差距。',action:'对照实际成果评定。能独立履职的可扩大分工，有差距的定向培养。'}:
    {title:complete.length===rows.length?'沿用现有能力配置':'暂不比较能力强弱',why:complete.length===rows.length?'自评没有显示低于参考的情况，仍需结合实际表现判断。':'岗位技能登记覆盖不一致，缺记录不能认定能力不足。',action:'以同一口径的专业评定作为调配依据。'},
    pressure?{title:pressure.label+'存在持续高负荷',focus:pressure,why:'月平均值会掩盖连续三个月承压的情况。先判断压力由少数人员承担，还是整个'+tier+'都缺人。',action:'先分担持续高负荷工作，内部调整后仍长期超负荷再评估补员。'}:
    concentration?{title:concentration.label+'高负荷占比较高',focus:concentration,why:'单月集中尚未形成持续压力，暂不据此增加固定编制。',action:'下一期关注压力是否持续，再决定是否调配。'}:
    {title:loads.length?'暂未发现持续高负荷':'缺少同口径工时',why:loads.length?'已核工时中没有持续压力信号。':'未核工时不能作为人员有余力的依据。',action:loads.length?'维持当前分工，继续观察。':'取得确认工时后再比较投入。'},
    conditionFocus?{title:conditionFocus.label+'需跟进验收条件',focus:conditionFocus,
      why:'按时完成的工作中有 '+conditional+' 项有条件通过。'+(other?'另有 '+other+' 项未按期验收，需分开判断。':'交付时间没有推迟，尚不能据此认定人手不足。'),
      action:'先确认验收条件能否落实，再结合所需技能判断是否需要专业支持。'}:
    delayed?{title:delayed.label+'有未按期验收事项',focus:delayed,why:delayed.sustained?'交付偏差和持续高负荷同时出现，需辨别是工作集中还是能力缺口。':'单凭验收偏差无法判断人手不足。',action:'先核对所需技能和可调配人员，排除外部依赖后再决定是否增援。'}:
    highlight?{title:highlight.label+'有近期交付',focus:highlight,why:'当期验收情况不能说明下期仍有余力。',action:'对照近期工作所需技能，优先协调已有专业力量。'}:
    {title:due?'已到期工作均按期验收':'暂无可比验收结果',why:due?'按期验收不能证明仍有人员余量。':'没有到期记录不代表工作量低。',action:'结合下一阶段的工作方向和负荷，再决定人员安排。'},
  ]
  const overall:Finding=caution&&pressure&&conditionFocus?{
    title:'分开处理持续负荷与验收条件',
    why:pressure.label+'持续承压'+(pressure===weak?'，中级人员占比也低于本部门目标区间':'')+'。'+(pressure===conditionFocus?'该'+tier:conditionFocus.label)+'的工作已如期完成，仍有验收条件需要落实。',
    action:(pressure===weak?'先调配能独立承担工作的中级人员，观察负荷是否回落。':'优先为'+pressure.label+'分担持续负荷。')+'跟进'+conditionFocus.label+'的验收条件，暂不据此增编。'
  }:pressure&&weak===pressure&&delayed&&pressure!==delayed?
    {title:'先调配中级力量，再判断是否增编',why:pressure.label+'持续承压，中级力量又偏少。'+delayed.label+'有验收偏差，两处需要分别处理。',action:'先为'+pressure.label+'调配能独立承担工作的中级人员，观察负荷是否回落。另查'+delayed.label+'的验收偏差。'}:
    pressure&&delayed&&pressure!==delayed?
    {title:'交付偏差和持续负荷分布不同',why:pressure.label+'有持续高负荷，'+delayed.label+'的未按期事项'+(delays.length>1?'最多':'需要关注')+'。两处问题不宜用同一种补人方案解决。',action:'优先为'+pressure.label+'分担持续负荷，另查'+delayed.label+'的验收偏差，暂不据此增编。'}:
    pressure&&weak===pressure?{title:'优先优化人员配置',why:weak.label+'中级力量偏少，同时存在持续高负荷。两项信号值得一起查，但不能认定承压的就是中级人员。',action:'先核对分工和独立履职能力，优先调配合适的人员，再评估编制。'}:
    pressure?read[3]:weak?read[1]:delayed?read[4]:read[0]
  return {running,conditional,other,team,highlight,group,tier,count,largest,slots,planned,staffed,available,missing,excess,manager,vacant,ladder,gaps,assessed,loads,rate,high,persistent,burden,delivery,due,met,delays,delayed,read,overall}
}

// Scope answers to organizations already present on the page. Never fall through to role search.
export function peerAnswer(rows:Peer[],q:string,tab=0,ref?:Benchmark):string[]{
  const all=comparePeers(rows,ref),t=all.tier
  let question=q
  const named=[...rows].sort((a,b)=>b.label.length-a.label.length).filter(r=>{
    if(!question.includes(r.label))return false
    question=question.replaceAll(r.label,'')
    return true
  })
  if((all.group&&/(?:部门|[^本总]部(?!分|门|署|队|内|属|长))/.test(question.replaceAll('内部','').replaceAll('全部','')))||/具体人员|员工姓名|哪些员工|谁|姓名|岗位|个人|名单|智能应用岗|工程师|产品经理|业务经理|程序员|总监|主管|下属部门|质控部|审计部|财务部|产品部|平台部|系统部|办公室|研发部|测试.部|人力资源部/.test(question)){
    return ['当前画像只比较直属'+t+'。请先进入'+(named[0]?.label??'对应'+t)+'画像，再查看下一层。']
  }
  const index=/职级|中级|年龄|人员配置|梯队|新人/.test(question)?1:/技能|能力|专业评定/.test(question)?2:
    /工作进展|交付|验收|重点工作|有条件通过|近期事项|延期/.test(question)?4:/压力|负荷|工时|饱和|出差|运行/.test(question)?3:/编制|管理|补编|缺编|超编|人数|结构|人员变动/.test(question)?0:tab-1
  if(named.length){
    const answers=named.map(r=>{
      if(index===4&&(r.conditional||r.planItems?.length||r.next_item||r.outstanding?.length))return [r.label,workState(r),...(r.conditions??[]),...(r.outstanding??[]),...r.planItems??[],r.next_item,r.conditional?'按时完成，先落实验收条件，不据此增编。':unresolved(r)?'核对验收偏差，不能据此推定缺人。':''].filter(Boolean).join(' · ')
      if(/进出|入职|离职|变动/.test(question))return r.label+' · '+movement(r)
      if(index===4)return r.label+' · '+(r.priority||'重点工作')+'，'+(r.due?('11 月按期验收 '+r.met+' / '+r.due+' 项。'+(late(r)?'先查偏差原因，不能直接归因于缺人。':'按期完成不能说明人员有余力。')):'暂无到期记录。')
      if(index===3)return r.label+' · '+(r.covered?'11 月工时饱和度 '+loadRate(r)!.toFixed(1)+'%，'+(r.sustained?'存在持续高负荷，应先分担压力。':'未观察到连续三个月高负荷。'):'缺少可比工时，不能推断有余力。')
      if(index===2)return r.label+' · '+(r.assessed?(r.unregistered?'有必需技能未登记，先补齐再评定。':r.gap?'自评存在差异，先用工作成果做专业评定。':'暂未发现自评低于参考。'):'缺少同口径技能记录。')
      if(index===1)return r.label+' · '+(r.target_mid!=null&&midRate(r)!=null?'中级占比 '+(midRate(r)??0).toFixed(1)+'%，参考 '+r.target_mid+'%。'+(weakMiddle(r)?'建议评估内部培养或调入。':'中级占比不低于参考下限。'):'35 岁以下占 '+pct(r.young,r.count)+'，年龄构成不能单独说明梯队是否合理。')
      return r.label+' · 在册 '+r.count+' 人，'+(r.slots==null?'缺少核定编制。':deficit(r)?'较可用编制'+(deficit(r)>0?'少':'多')+Math.abs(deficit(r))+' 人。':'在册与可用编制相符。')
    })
    return answers
  }
  if(/进出|入职|离职|变动/.test(question)){
    const changed=rows.filter(r=>r.hires||r.exits||r.transfers)
    return changed.length?changed.map(r=>r.label+' · '+movement(r)):['现有记录中未发现人员进出。']
  }
  if(/缺编|空缺|补编|超编/.test(question)){
    const under=/缺编|空缺|补编/.test(question),over=/超编/.test(question)
    const list=rows.filter(r=>under&&deficit(r)>0||over&&deficit(r)<0)
    if(!list.length)return ['有可用编制记录的'+t+'中没有对应情况。']
    return [...list.map(r=>r.label+(deficit(r)>0?'缺编 ':'超编 ')+Math.abs(deficit(r))+' 人'),all.read[0].action]
  }
  if(index===4&&all.conditional)return [all.read[4].why,...all.delays.map(r=>[r.label,workState(r),...r.conditions??[],...r.outstanding??[]].join(' · ')),all.read[4].action]
  ref=all.running.ref
  if(index===3&&all.rate!=null&&/排名|集团|上月|去年/.test(question))return [
    '饱和度 '+all.rate.toFixed(2)+'%，与上月比 '+changeText(all.rate,all.running.last)+'，与去年同期比 '+changeText(all.rate,all.running.year),
    ...(ref?['集团可比单位第 '+ref.rank+' / '+ref.size+'，与集团比 '+changeText(all.rate,ref.average)]:[]),all.read[3].action]
  if(index===2&&all.assessed.length){
    const incomplete=all.assessed.filter(r=>r.unregistered)
    return [all.read[2].title+'。'+all.read[2].why,...(incomplete.length?['先补齐登记　'+incomplete.map(r=>r.label).join('、')]:[]),all.read[2].action]
  }
  const f=/增编|补人|调配建议/.test(question)?all.overall:all.read[index]??all.overall
  return [f.title+'。'+f.why,'建议　'+f.action]
}
