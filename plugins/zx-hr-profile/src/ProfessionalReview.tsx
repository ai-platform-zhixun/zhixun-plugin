import {DepartmentDetails,useDepartmentReport} from './DepartmentReview'
import {SkillSource} from './WorkPriorities'
import { useState } from 'react'
import { diagnose, type Signals } from './org-reading'
import { Block,DepartmentCard } from './StructureReview'
import { Trend } from './OrgInsights'
import { I } from './Charts'
import { shortRole,type Review } from './structure-review'
import { skillDecision,skillRows,workloadRows,rollout } from './review-evidence'
import { share,sum } from './staffing'

const amount=(n:number)=>n.toLocaleString('zh-CN',{maximumFractionDigits:1})
const pct=(n:number|null)=>n==null?'—':n.toFixed(1)+'%'
const signed=(n:number)=>(n>0?'+':'')+amount(n)
function Scale({text,width,warm=false}:{text:string;width:number;warm?:boolean}){
  return <span className="ev-number"><span><i style={{display:'block',width:Math.min(100,width)+'%'}} data-warm={warm}/></span>{text}</span>
}
type Row=(number|string|React.ReactElement|null|undefined)[]
function Table({labels,rows}:{labels:string[];rows:Row[]}){
  return <div className="ev-scroll"><table><thead><tr>{labels.map(n=><th key={n}>{n}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>)}</tbody></table></div>
}
function Bars({values,names}:{values:number[];names:string[]}){
  const total=sum(values)
  return <div className="ev-segments">
    <div className="ev-strip">{values.map((v,i)=>v>0?<i key={i} data-part={i} style={{flex:v}}/>:null)}</div>
    {names.map((name,i)=><div key={name}><i data-part={i}/>{name}<strong>{values[i]} 人</strong><span>{share(values[i],total)}</span></div>)}
  </div>
}
export function PeopleEvidence({signals:s,data:d}:{signals:Signals;data:Review}){
  const rows=s.review?.ages??[],ages=s.facts.ages
  const [young]=ages,known=sum(ages),experienced=sum(rows.map(r=>r[4]))
  const fresh=sum(rows.map(r=>r[5])),senior=sum(rows.map(r=>r[6])),starters=sum(rows.map(r=>r[7]))
  const ageKnown=known>0&&known===d.policy.count
  return <>
    <Block id="ages" name="年龄结构" warning={false} status={!ageKnown?'资料不全':young>known/2?'年轻型组织':'在册人员'}
      reading={{analysis:ageKnown&&rows.length&&young&&experienced?young+' 名未满 35 岁的员工中有 '+experienced+' 人已工作满 5 年。采用统一的新手培养计划，可能重复占用已有经验员工的时间。':'年龄构成只用于了解队伍分布，无法判断岗位胜任情况。',
      advice:'按从业经历和专业评定确定培养对象，避免把所有年轻员工列入新手培训。'}}>
      <div className="ev-split"><div><h3>在册人员 · 年龄分布</h3><Bars names={['未满 35 岁','35 至 44 岁','45 岁及以上']} values={ages}/></div>
      {rows.length>0&&<Table labels={['岗位','未满 35 岁','35 至 44 岁','45 岁及以上']} rows={rows.map(([job,a,b,c])=>[shortRole(job),a,b,c])}/>}</div>
    </Block>
    <Block id="tenure" name="新老员工搭配" warning={d.staffAlert} status={rows.length?fresh>d.policy.count/2?'近三年入职过半':'从业经历对照':'集团工龄'}
      reading={rows.length&&fresh?{analysis:'近三年首次入职集团的 '+fresh+' 人中，'+senior+' 人已有五年以上工作经历，'+starters+' 人参加工作不足三年。入职年限不能直接代表专业经验。',
        advice:'有同类经验且专业评定达标的员工，可缩短通用培训。专业培养资源优先投向新上岗且仍有能力差距的员工。'}:d.staff}>
      {rows.length?<Table labels={['岗位','近三年入集团','其中从业满 5 年','其中从业不足 3 年']} rows={rows.map(([job,,,,,n,e,b])=>[shortRole(job),n,e,b])}/>:<p>近三年首次入职集团的专业人员 {d.fresh} 人。</p>}
    </Block>
  </>
}

export function AbilityBrief({signals:s,open,report}:{signals:Signals;open:(i:number)=>void;report:boolean}){
  const all=skillRows(s)
  const pending=all.filter(r=>r.below||r.missing||r.advancedGap)
  const rows=(pending.length?pending:all).slice(0,2)
  return <DepartmentCard name="组织能力" evidence="capability" open={()=>open(3)} report={report}
    count={all.length?pending.length:undefined} reading={rows.length?rows.map(skillDecision):skillDecision()}>
    <div className="di-skills">
      <div className="sr-caption"><h3>核心技能覆盖</h3><span>按岗位自评</span></div>
      {rows.map(r=>{
        const advanced=r.advancedGap
        const n=advanced?r.senior:r.total
        const met=advanced?r.expert:r.met
        const below=advanced?n-met:r.below
        const missing=n-met-below
        return <div className="di-skill" data-warn={below>0} key={r.job+r.name}>
          <div className="sr-caption"><b>{r.name}</b><span>{r.job}</span></div>
          <div className="di-bands">{[met,below,missing].map((v,i)=>v>0&&<b key={i} data-band={i} style={{flex:v}}>{v/n>.12?v:''}</b>)}</div>
          <div className="sr-caption"><span>{advanced?'高级及以上 · 精通':'达到职级参考'}</span>
            <strong>{met} / {n} 人</strong></div>
        </div>
      })}
      {rows.length?<div className="sr-key">{['达到参考','低于参考','未登记'].map((v,i)=><span key={v}><i data-band={i}/>{v}</span>)}</div>:<p>暂无岗位技能记录</p>}
    </div>
    <SkillSource/>
  </DepartmentCard>
}

function Capability({s}:{s:Signals}){
  const all=skillRows(s),[index,pick]=useState(0),[only,toggle]=useState(true)
  const pending=all.filter(r=>r.below||r.missing||r.advancedGap)
  const list=only&&pending.length?pending:all
  const item=list[index]??list[0]
  const skills=s.review?.skills
  if(!item)return <Block id="ability" name="岗位技能覆盖" status="暂无可比标准" warning={false} reading={skillDecision()}>
    <p>暂无可比较的岗位要求和自评记录。</p></Block>
  const diff=sum(all.map(r=>r.below)),missing=sum(all.map(r=>r.missing))
  return <>
    <Block id="ability" name="专业技能差距" status={pending.length?pending.length+' 项需关注':'登记符合参考'} warning={!!pending.length} reading={skillDecision(item)}
      action={pending.length>0&&<button onClick={()=>{toggle(!only);pick(0)}}>{only?'全部技能':'只看需关注'}</button>}>
      <div className="ev-split"><div className="ev-skill"><h3>低于参考或未登记 / 应登记人数</h3>
      {list.map((r,i)=><button key={r.job+r.name} aria-pressed={item===r} onClick={()=>pick(i)}>
        <span>{r.name}<small>{r.job}</small></span><span className="ev-rail"><i style={{width:(r.below+r.missing)*100/r.total+'%'}}/></span><b>{r.below+r.missing} / {r.total}</b>
      </button>)}</div>
      <div aria-live="polite"><h3>{item.job} · {item.name}</h3>
        <Bars names={['了解','熟悉','熟练','精通','未登记']} values={[...item.bins,item.missing]}/>
        <small>初级及以下参考“熟悉”，中级及以上参考“熟练”。自评供复核使用。</small></div></div>
    </Block>
    <Block id="register" name="岗位技能登记" warning={!!missing} status={missing?missing+' 条待补':'已登记'}
      reading={{analysis:skills?diff+' 条自评差异涉及 '+skills[1]+' 人，其中 '+skills[2]+' 人有多项差异。按技能逐项组织测评会重复占用同一批人的时间。':'自评按技能统计，一人可以涉及多项。',
        advice:missing?'先补齐缺失登记，避免把没有记录的员工列入补训。':'培养规模按专业评定确认的人数核定，同一人的多项差异合并评估，避免重复安排培训。'}}>
      <Table labels={['岗位','必需技能','已登记人次','低于参考人次','未登记人次']} rows={[...new Set(all.map(a=>a.job))].map(job=>{
        const arr=all.filter(a=>a.job===job)
        return [job,arr.length,sum(arr.map(a=>a.total-a.missing)),sum(arr.map(a=>a.below)),sum(arr.map(a=>a.missing))]
      })}/>
    </Block>
    <Block id="training" name="培养与验证" warning={!!diff&&!!skills&&skills[5]<diff} status={skills?'按同人同技能核对':'培养记录待核'}
      reading={{analysis:skills&&diff&&skills[5]<diff?'尚有自评差异缺少对应的专业评定。现有材料不足以决定要不要追加培训预算。':'培训记录反映培养安排，实际成效还要结合交付结果判断。',
      advice:diff?'培养预算优先用于专业评定已确认、且多人存在的能力差距。仅有自评差异时先安排专业评定。':'先沿用现有培养安排，业务方向变化时再评估。'}}>
      {skills?<div className="ev-stats">{['自评低于参考','有对应培养安排','有对应专业评定'].map((label,i)=><div key={label}>{label}<strong>{[diff,skills[4],skills[5]][i]} <small>条</small></strong></div>)}</div>:<p>当前范围暂无对应培养及评定数据。</p>}
    </Block>
  </>
}

function WorkReview({s}:{s:Signals}){
  const {run:r,review:e}=s
  const months=e?.months??[],latest=months.at(-1),prev=months.at(-2)
  const rows=workloadRows(s),long=rows.find(v=>v.lasting),load=rows.filter(v=>v.decision.warn)
  const shift=latest&&prev&&latest[4]>prev[4]&&latest[3]<=prev[3]&&latest[2]<prev[2]
  const plan=e?.allocation??[],match=!!latest&&Math.abs(sum(plan.map(a=>a[1]))-latest[3])<.01
  const trend=months.length?months.map(([m,,free,used]):[string,number|null]=>[m,free?used*100/free:null]):r.trend
  const initiative=rollout(s)
  return <>
    <Block id="load" name="总体工作负荷" warning={!!latest?.[5]} status={latest?latest[0]+' 已核 · '+latest[5]+' 人高负荷':'最近已核期'}
      reading={shift?{analysis:'加班增加 '+amount(latest[4]-prev[4])+' 小时，但实际工作总时数减少 '+amount(prev[3]-latest[3])+' 小时。可用时间减少了 '+amount(prev[2]-latest[2])+' 小时，暂不宜据此扩大编制。',
      advice:'可用时间恢复后，再看哪些工作仍要靠加班完成。如果相同岗位持续承压且无法调配，再讨论长期补员。'}:
      {analysis:s.facts.sustained?'连续三个月负荷偏高的有 '+s.facts.sustained+' 人，值得优先核实工作分配。':'现有工时记录不足以单独判断长期用人缺口。',
        advice:'将持续高负荷岗位与空编、离岗情况对照，区分短期替补和常设岗位需求。'}}>
      <div className="ev-split"><div><h3>近六个月工时饱和度</h3><Trend points={trend}/>
        <small>已核工时 ÷ 可用工时。可用工时为应出勤扣除休假。</small></div>
        {!!months.length&&<Table labels={['月份','可用工时','已核工时','批准加班','高负荷']} rows={months.map(([m,,free,used,ot,n])=>[m.slice(5)+' 月',amount(free),amount(used),amount(ot),n+' 人'])}/>}</div>
      <small>{r.day?.date}　{r.day?.present==null&&r.day?.travel==null?'当日考勤和差旅记录不完整，暂不统计到岗、休假和出差人数。':<>实际到岗 {r.day?.present??'待核'}　休假 {r.day?.leave??'待核'}　出差 {r.day?.travel??'待核'}（人）</>}</small>
    </Block>
    <Block id="pressure" name="岗位负荷与持续性" warning={!!long||!!load.length}
      status={long?'存在持续高负荷':load.length?load.length+' 个岗位需关注':rows.length?'按岗位核对':'暂无岗位明细'}
      reading={long?{analysis:long.job+'有 '+long.lasting+' 人连续三个月高负荷。',advice:long.decision.advice}:
        load.length?{analysis:load[0].job+'岗位平均负荷超过关注线，尚需区分阶段性高峰与常态缺口。',advice:load[0].decision.advice}:
        {analysis:rows.length?'岗位平均投入没有超过关注线，不能据此判断每个人都有余量。':'当前缺少可比较的岗位工时，不能判断人员余量。',advice:'涉及跨部门调配时，以原岗必须保留的职责和拟调入岗位的要求为依据。'}}>
      {rows.length?<Table labels={['岗位','饱和度','高负荷 / 有效人数','连续三个月','休假占比']} rows={rows.map(v=>[v.job,v.rate==null?'—':<Scale text={pct(v.rate)} width={v.rate*100/Math.max(110,...rows.map(a=>a.rate??0))} warm={v.rate>110}/>,v.high+' / '+v.n,v.lasting,pct(v.leave)])}/>:<p>当前组织暂无可比岗位记录。</p>}
      <small>个人饱和度超过 110% 计入高负荷。连续三个月按同一人核对。休假占比按工时计算。</small>
    </Block>
    <Block id="allocation" name="工作投入方向" warning={false} status={match?'月初计划对照':'分项待核'}
      reading={match&&initiative?initiative:{analysis:match?'当月分项反映职责占用。不能把研发或协调工时直接折算成下期可调配人力。':'分项工时暂时无法与当月总量核对，不能据此判断资源使用情况。',
        advice:'编制测算以常态工作量为依据，单月投入变化不宜直接作为增减员理由。'}}>
      {match?<Table labels={['工作方向','计划小时','实际小时','与计划差额']} rows={plan.map(([label,used,target])=>[label,target,<Scale text={amount(used)} width={100*used/Math.max(1,...plan.map(a=>a[1]))}/>,target==null?null:signed(used-target)])}/>:<p>暂无可核对的工时分项。</p>}
      {match&&initiative&&<small>{e?.project?.[0]} · {e?.project?.[1]} 小时，按当月研发工时计算占比。</small>}
    </Block>
  </>
}

export function ProfessionalReview({signals:s,name,tab,back}:{signals:Signals;name:string;tab:number;back:()=>void}){
  const model=useDepartmentReport(s)
  if(model)return <DepartmentDetails {...{model,tab,back,name}}/>
  const rows=s.children
  const comparison=rows?.length?diagnose(s,sum(rows.map(r=>r.count))):undefined
  return <div className="sr-review">
    <div className="sr-top"><button onClick={back}><I k="back" s={17}/>返回智询洞察</button>
      <h1>{name} · {tab===2?'人员配置':tab===3?'组织能力':'工作投入'}</h1><span>{tab===2?'年龄分布':tab===3?'岗位必需技能 · '+(s.run.day?.date??'当前'):'运行情况 · '+(s.review?.months?.at(-1)?.[0]??s.run.trend.at(-1)?.[0]??'已核期')}</span>
    </div>
    {tab===2?<Block id="mix" name="人员配置" warning={false} status="在册人员"
      reading={{analysis:'年龄结构用于安排培养资源，不能据此判断员工经验或工作能力。',advice:'请结合各部门业务方向和实际职责，分别核对职级配置与岗位需要。'}}>
      <Bars names={['未满 35 岁','35 至 44 岁','45 岁及以上']} values={s.facts.ages}/>
      {rows?.length?<Table labels={['组织','在册','近三年入职','在岗']} rows={rows.map(v=>[v.label,v.count,v.facts.fresh,v.onDuty])}/>:<p>当前范围暂无可比的岗位职级标准。</p>}
    </Block>:rows?.length?<Block id="branches" name={tab===3?'各组织交付情况':'各组织工作负荷'} warning={false} status="同层对照"
      reading={tab===3?{analysis:comparison!.workRisk?comparison!.workNote+'。未按期事项不能直接归因于能力不足。':'按期记录不能证明岗位技能覆盖充分，也不宜据此给部门排名。',advice:'专业培养投入优先支持多项工作共同依赖、且专业评定确认存在差距的岗位。'}:comparison!.loadDecision}>
      <Table labels={tab===3?['组织','在册','到期','按期验收']:['组织','饱和度','高负荷','持续高负荷']} rows={rows.map(v=>tab===3?[v.label,v.count,v.due,v.met]:[v.label,pct(v.rate),v.facts.high,v.facts.sustained])}/>
    </Block>:tab===3?<Capability s={s}/>:<WorkReview s={s}/>}
  </div>
}
