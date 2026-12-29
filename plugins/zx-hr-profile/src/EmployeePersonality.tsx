import { useState } from 'react'
import { AssessmentReport } from './AssessmentReport'
import { assessment } from './assessment-report'
import type { Personality } from './employee-personality'
import type { EmployeeReading } from './employee-reading'

export function PreferenceLabels({result}:{result:Personality}){
  return <span className="ep-labels"><small>性格测评</small>
    {result.tags.length?result.tags.map(tag=><b key={tag}>{tag}</b>):<small>未呈现明显偏好</small>}
  </span>
}

function Workplace({result}:{result:Personality}){
  const [current,select]=useState(result.primary)
  const axis=result.axes[current]
  return <div className="ep-field ex-measure">
    <h4>性格测评<small>{result.day} · 演示数据</small></h4>
    <div className="ex-scale"><span>个性特质</span><span>1 — 9 分</span><span>报告等级</span></div>
    {result.axes.map((a,i)=><button type="button" key={a.name} className="ex-scale" data-grade={a.tag}
      aria-pressed={i===current} onFocus={()=>select(i)} onClick={()=>select(i)} title={a.description}>
      <span>{a.name}</span><span><i><i style={{width:a.value*100/9+'%'}}/></i><b>{a.value}</b></span><span>{a.tag}</span>
    </button>)}
    <div className="ep-explain" aria-live="polite"><b>{axis.name}</b>{axis.description}</div>
  </div>
}

function Factors({result}:{result:Personality}){
  const [index,select]=useState(result.primary)
  const {axes}=result
  const focus=axes[index]
  const point=(i:number,r:number)=>{
    const angle=i*2*Math.PI/5
    return [145+Math.sin(angle)*r,124-Math.cos(angle)*r]
  }
  const shape=(level?:number)=>axes.map((a,i)=>point(i,17*(level??a.value)).join(',')).join(' ')
  return <div className="ep-field ep-five">
    <h4>五因素性格测评<small>{result.day}</small></h4>
    <div className="ep-axes">
      <svg role="img" aria-label={'性格测评，满分 5 分。'+axes.map(a=>a.name+' '+a.value.toFixed(1)).join('，')} viewBox="0 0 290 240">
        {[1,2,3,4,5].map(n=><polygon key={n} points={shape(n)} stroke={n===3?'var(--oi-muted)':'var(--od-line)'} strokeDasharray={n===3?'3 3':undefined} fill="none"/>)}
        {axes.map((a,i)=>{
          const [x,y]=point(i,85),[tx,ty]=point(i,109)
          return <g key={a.name}>
            <line x1="145" y1="124" x2={x} y2={y} stroke="var(--od-line)"/>
            <text x={tx} y={ty+5} textAnchor="middle" fill={index===i?'var(--oi-blue)':'currentColor'} fontSize="14">{a.name}</text>
          </g>
        })}
        <polygon points={shape()} fill="var(--oi-blue)" fillOpacity=".17" stroke="var(--oi-blue)" strokeWidth="2.4"/>
        {axes.map((a,i)=>{
          const [x,y]=point(i,a.value*17)
          return <circle key={i} cx={x} cy={y} r={index===i?5.5:4} fill="var(--oi-blue)" stroke="var(--surface)" strokeWidth="1.6"
            onMouseEnter={()=>select(i)}><title>{a.name} {a.value.toFixed(1)} 分</title></circle>
        })}
      </svg>
      <div className="ep-factor-list">{axes.map((a,i)=>
        <button key={a.name} aria-pressed={index===i} onClick={()=>select(i)} onFocus={()=>select(i)}>
          <span>{a.name}</span><b>{a.value.toFixed(1)}</b>
        </button>)}</div>
    </div>
    <div className="ep-explain" aria-live="polite"><b>{focus.tag||focus.name}</b>{focus.description}</div>
    <small>每项 1–5 分，虚线为中点 3。分数为合成示例，未经本人作答。</small>
  </div>
}

export function Ratings({x}:{x:EmployeeReading}){
  const {feedback,gap}=x
  const groups=['上级','同事','下级'].filter(source=>feedback.some(r=>r.来源===source))
  const [selected,select]=useState(gap?.name??feedback[0]?.能力)
  const items=[...new Set(feedback.map(r=>r.能力))]
  const rounds=[...new Set(feedback.map(r=>r.轮次))]
  if(!items.length)return <div className="ep-ratings"><h4>360° 协作评价</h4>
    <p>暂无符合展示条件的分组反馈。本人偏好无法代替合作方的意见。</p></div>
  const unique=new Set(feedback.map(r=>JSON.stringify([r.能力,r.来源]))).size===feedback.length
  if(rounds.length!==1||!unique)return <div className="ep-ratings"><h4>360° 协作评价</h4>
    <div className="ep-list">{feedback.map((f,i)=><div key={i}><span>{f.轮次} · {f.能力}</span><b>{f.来源} {Number(f.组均值).toFixed(1)} 分</b></div>)}</div></div>
  return <div className="ep-ratings" data-count={groups.length}>
    <h4>360° 协作评价<small>{rounds[0]} · 满分 5 分</small></h4>
    <div className="ep-rate-head"><span>行为维度</span>{groups.map(g=><b key={g}>{g}</b>)}</div>
    {items.map(name=><button className="ep-rate" key={name} aria-pressed={name===selected} onClick={()=>select(name)} onFocus={()=>select(name)}>
      <span>{name}</span>
      {groups.map(g=>{
        const score=feedback.find(r=>r.能力===name&&r.来源===g)?.组均值
        return <span key={g} aria-label={g+(score?' '+score+' 分':'无可见值')}>
          {score?<><i aria-hidden="true"><i style={{width:Number(score)*20+'%'}}/></i><b>{Number(score).toFixed(1)}</b></>:'—'}
        </span>
      })}
    </button>)}
    <div className="ep-comments" aria-live="polite">{groups.map(g=>{
      const r=feedback.find(f=>f.能力===selected&&f.来源===g)
      return r&&<div key={g}><b>{g} · {r.人数} 人</b><span>{r.行为反馈||'仅有评分'}</span></div>
    })}</div>
  </div>
}

const motivations=[
  ['学习成长','有持续学习、接触新领域的机会。'],['人际和谐','重视同事之间的信任和支持。'],
  ['条件待遇','看重工作条件和相对稳定的回报。'],['追求独立','重视自主选择工作方式的空间。'],
  ['成就欲望','希望解决有挑战的问题并取得成果。'],['尊重认可','看重专业意见受到重视、贡献得到认可。']
]
function ReportProfile({x,result}:{x:EmployeeReading;result:Personality}){
  const report=x.cards.report
  const full=report&&assessment(report.detail,result,report)
  if(full)return <AssessmentReport report={full} subject={{
    name:x.member.name,unit:x.member.unit,gender:x.archive.file?.gender
  }}/>
  const avg=result.axes.reduce((n,a)=>n+a.value,0)/result.axes.length
  const values=report?.values.map((score,i)=>({score,label:motivations[i][0],note:motivations[i][1]})).sort((a,b)=>b.score-a.score)??[]
  return <>
    <div className="ec-report-summary">
      {report&&<div><small>综合测评分</small><strong>{report.overall.toFixed(2)} / 9</strong></div>}
      <div><small>个性特质均分</small><strong>{avg.toFixed(1)} / 9</strong></div>
      {report&&<div><small>岗位工作能力</small><strong>{(report.aptitude.reduce((s,n)=>s+n,0)/4).toFixed(2)} / 9</strong></div>}
      <div><small>测评日期</small><strong>{result.day}</strong></div>
    </div>
    <div className="ep-split"><Workplace result={result}/>
      <section className="ec-trait-list"><h4>典型特征</h4>
        {([['优势',result.positive],['待发展',result.cautions]] as const).map(([label,items])=>
          <div key={label}><h4>{label}</h4>
            {items.length?items.map(t=><p key={t.title}><b>{t.title}</b>　{t.description}</p>):<small>报告未列出此类特征</small>}
          </div>)}
      </section>
    </div>
    {report&&<div className="ep-split">
      <div><h4>岗位工作能力<small>测评结果 · 9 分制</small></h4>
        {['学习能力','分析思维','信息获取','信息理解'].map((label,i)=>
          <div className="ec-report-bar" key={label}><span>{label}</span><i><i style={{width:report.aptitude[i]*100/9+'%'}}/></i><b>{report.aptitude[i]}</b></div>)}
        <small>能力素质页单独列出本人登记的专业技能。</small>
      </div>
      <div><h4>工作价值观<small>动力偏好 · 100 分制</small></h4>
        {values.map(t=><div className="ec-report-bar" key={t.label} title={t.note}><span>{t.label}</span><i><i style={{width:t.score+'%'}}/></i><b>{t.score}</b></div>)}
        <small>主要偏好　{values.slice(0,3).map(t=>t.label).join('、')}</small>
      </div>
    </div>}
    <small>同版十项特质均分用于部门内比较。综合测评分独立列示。工作价值观得分反映偏好强度。</small>
  </>
}

export function PersonalityPanel({x,result}:{x:EmployeeReading;result:Personality}){
  return <div className="ep-personality">
    {result.report?<ReportProfile x={x} result={result}/>:<Factors result={result}/>}
    {!result.report&&x.style.length>0&&<div className="ep-observation"><h4>主管工作观察<small>{x.example?.观察日}</small></h4>
      <div>{x.style.map(r=><span key={r.情境}><small>{r.情境}</small><b>{r.观察结果}</b></span>)}</div>
      {x.example?.具体行为&&<p>{x.example.具体行为}</p>}
    </div>}
  </div>
}
