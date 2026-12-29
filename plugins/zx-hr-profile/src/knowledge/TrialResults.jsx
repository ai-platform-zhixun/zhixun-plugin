import {useState} from 'react'

export const value=(n,unit='人')=>Number.isFinite(n)?n+' '+unit:'—'

function Measures({items}){
 return <div className="kb-measures">{items.map(([label,data])=>
   <div key={label}><span>{label}</span><strong>{data}</strong></div>)}</div>
}

export function AgeRule({f,c}){
 const {profile:p,d}=f
 const experienced=d.review?.ages?.reduce((n,row)=>n+row[4],0)
 return <div className="kb-findings">
   <h3>年龄结构 <span>{p.age}</span></h3>
   <Measures items={[['在册人数',value(d.n)],['未满 35 岁',value(p.young)],['其中从业满 5 年',value(p.young!==null&&experienced<=p.young?experienced:null)]]}/>
   <p>未满 35 岁的在册人员占比超过 {c.young}% 时标记“年轻型组织”。标签仅描述年龄构成，不计入需关注项。</p>
 </div>
}

export function AbilityRule({f}){
 const {below,missing,skills,changed}=f.profile
 return <div className="kb-findings">
   <h3>技能登记与培养验证</h3>
   <Measures items={[['自评低于参考',value(below,'条')],['未登记',value(missing,'条')],['差异涉及人数',value(skills?.[1])],
     ['对应培养安排',value(skills?.[4],'条')],['对应专业评定',value(skills?.[5],'条')]]}/>
   <p>{changed?'试算按新标准重算技能记录。涉及人数、培养安排与评定需按人重新核对，暂不显示。':'按岗位和必需技能计关注项。同一人的多项差异只计 1 人，培养和评定按同人同技能核对。'} 自评差异需经业务验证。</p>
 </div>
}

export function OperationsRule({f,c,attendance=false}){
 const {day,month,rate,review}=f.d
 const count=review?.pressure?.length?review.pressure.reduce((n,row)=>n+row[1],0):null
 const amounts=review?.allocation
 const latest=review?.months?.at(-1)
 const matches=amounts?.length>0&&latest?.[0]===month&&Math.abs(amounts.reduce((n,r)=>n+r[1],0)-latest[3])<0.01
 return <div className="kb-findings">
  <h3>运行情况 <span>{day?.date??'当日日期待核'}{day?.demo?' · 演示考勤':''}</span></h3>
  <Measures items={[['当日实际到岗',value(day?.present)],[(month?Number(month.slice(-2))+' 月':'已核月份')+'饱和度',Number.isFinite(rate)?rate.toFixed(f.d.signals?.department?2:1)+'%':'—'],['当日休假',value(day?.leave)],['当日出差',value(day?.travel)]]}/>
  <p>{f.profile.incomplete?'当日记录不全，缺失处显示横线。':''}岗位在岗状态不能代替实际到岗。月度休假工时占比超过 {c.leave}% 时提醒。</p>
  {!attendance&&<>
   <h3>岗位负荷与持续性</h3>
   <p>连续{(c.duration??3)===3?'三':c.duration}个月个人饱和度超过 {c.personal??110}% 的人数为 {value(count)}。岗位平均值超过 {c.load}% 时提醒，调整岗位标准不改变个人统计。</p>
   <h3>工作投入方向</h3>
   {matches?<Measures items={amounts.map(([name,hours])=>[name,value(hours,'小时')])}/>:<p>分项与当月总量尚未核对，暂不判断投入方向。</p>}
  </>}
 </div>
}

export function TrialResults({f,model,children}){
 const [index,choose]=useState(0)
 const {topics,profile}=f
 const operations=topics.slice(3)
 const total=operations.reduce((n,t)=>n+t.alerts.length,0)
 const state=total?total+' 项需关注':profile.incomplete?'当日记录不全':operations.every(t=>t.status==='正常')?'正常':'月度资料不全'
 const sections=[...topics.slice(0,3),{name:'工作投入',status:model?(model.counts[4]?model.counts[4]+' 项需关注':'正常'):state}]
 return <>
  <div className="results-tabs kb-review-nav">{sections.map((t,i)=><button key={t.name} aria-pressed={index===i} onClick={()=>choose(i)}>{t.name} · {t.status}</button>)}</div>
  <section className="kb-trial">{children(index)}</section>
 </>
}
