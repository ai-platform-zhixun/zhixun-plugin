import { useState } from 'react'
import { commonFeedback, commonPeriod, comparisonMonths, workPlot, sameTag, skillMatrix,
  type Tag, type Talent, type TalentFacts } from './talent'

type Data={people:Talent[];facts:TalentFacts[]}
const pct=(n?:number)=>n==null?'未登记':n.toFixed(1)+'%'
const hours=(n?:number)=>n==null?undefined:n+' 小时'
const years=(facts:TalentFacts[])=>[0,1,2].map(offset=>facts[0].year-offset)
function Name({person,i}:{person:Talent;i:number}){
  return <span data-person={i} className="tc-key"><i/>{person.member.name}</span>
}
function Names({people}:{people:Talent[]}){
  return <div className="tc-names">{people.map((p,i)=><Name key={p.member.id} person={p} i={i}/>)}</div>
}
function Switch({labels,index,select}:{labels:string[];index:number;select:(i:number)=>void}){
  return <div className="ta-rule">{labels.map((s,i)=><button key={s} aria-pressed={i===index} onClick={()=>select(i)}>{s}</button>)}</div>
}
function Feedback({people,facts}:Data){
  const [source,change]=useState(0)
  const groups=commonFeedback(facts)
  return <section className="ta-panel tc-chart">
    <header><h2>360° 能力评价</h2><Switch labels={['同事','上级']} index={source} select={change}/></header>
    {!groups.length?<div className="tc-none">暂无同轮次且样本充足的共同评价</div>:<>
      <div className="tc-subtitle">{groups[0].round} · 5 分制 · {source?'上级评分':'同事评分均值'}</div>
      <div className="tc-plot-scroll">
        <div className="tc-bars" role="img" aria-label={groups.map(g=>g.name+' '+g[source?'manager':'peer'].map((v,i)=>people[i].member.name+v+'分').join('、')).join('。')}
          style={{minWidth:groups.length*(people.length*24+14)+28}}>
          {[0,1,2,3,4,5].map(n=><span key={n} className="tc-gridline" style={{bottom:n*20+'%'}}><small>{n}</small></span>)}
          {groups.map(group=><div className="tc-category" key={group.name}>
            {group[source?'manager':'peer'].map((n,i)=><div className="tc-column" key={i} data-person={i} style={{height:n*20+'%'}}>
              <b>{n.toFixed(1)}</b>
            </div>)}
            <span>{group.name}</span>
          </div>)}
        </div>
      </div>
      <Names people={people}/>
    </>}
  </section>
}

function useTimeline(facts:TalentFacts[]){
  const [span,choose]=useState<6|12>(6)
  const [focus,inspect]=useState<string>()
  const series=facts.map(t=>t.hours)
  const plot=workPlot(series,span)
  const last=commonPeriod(...series)
  const point=plot.months.find(t=>t.month===focus)??plot.months.find(t=>t.month===last)??plot.months.at(-1)
  return {...plot,point,inspect,span,select:(i:number)=>{choose(i?12:6);inspect(undefined)}}
}

function Workload({people,facts,index,timeline}:Data&{index?:number;timeline:ReturnType<typeof useTimeline>}){
  const {months,ticks,y,point,span,inspect,select}=timeline
  const visible=people.map((_,i)=>i).filter(i=>index===undefined||i===index)
  const one=index!==undefined&&point?facts[index].work.get(point.month):undefined
  const x=(index:number)=>index*100/(span-1)
  return <section className="ta-panel tc-chart tc-workload" data-person={index} aria-label={index===undefined?undefined:people[index].member.name+'的工作饱和度'}>
    <header><h2>工作饱和度</h2><Switch labels={['近6月','近12月']} index={Number(span===12)}
      select={select}/></header>
    {!point?<div className="tc-none">当前人员暂无可核对的工时记录</div>:<>
      {index===undefined?<div className="tc-subtitle">{months[0].month} 至 {months.at(-1)?.month} · 核实工时 ÷ 净应出勤工时</div>:
      <div className="tc-reading" aria-live="polite"><strong>{pct(point.values[index])}</strong><span>{point.month}</span>
        <span>{one?'核实 '+one.total+' / 应出勤 '+one.base+' 小时':'当月无可比记录'}</span>
      </div>}
      <div className="tc-plot-scroll">
        <div className="tc-trend" aria-label="月度工作饱和度" role="group">
          {ticks.map(tick=><span key={tick} className="tc-gridline" style={{top:y(tick)+'%'}}><small>{tick}%</small></span>)}
          <span className="tc-baseline" style={{top:y(100)+'%'}}/>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {visible.map(i=>{
              const p=people[i]
              const path=months.map(({values},j)=>{
                const n=values[i]
                return n===undefined?'':(months[j-1]?.values[i]===undefined?'M':'L')+x(j)+' '+y(n)
              }).join(' ')
              return <path key={p.member.id} data-person={i} d={path} fill="none" strokeWidth="2.6" vectorEffect="non-scaling-stroke"/>
            })}
          </svg>
          {months.map(({month,values},j)=><button key={month} className="tc-point" aria-pressed={point.month===month}
            aria-label={month+' '+visible.map(i=>people[i].member.name+' '+pct(values[i])).join('，')}
            style={{left:x(j)+'%',width:Math.min(12,95/(span-1))+'%'}}
            onMouseEnter={()=>inspect(month)} onFocus={()=>inspect(month)} onClick={()=>inspect(month)}>
            {visible.map(i=>values[i]!==undefined&&<i key={i} data-person={i} style={{top:y(values[i])+'%'}}/>)}
            <span>{Number(month.slice(5))}月</span>
          </button>)}
        </div>
      </div>
      {index===undefined&&<div className="tc-values" aria-live="polite"><strong>{point.month}</strong>
        {people.map((p,i)=><span key={p.member.id}><Name person={p} i={i}/><b>{pct(point.values[i])}</b></span>)}
      </div>}
    </>}
  </section>
}

function Skills({people,facts}:Data){
  const [all,expand]=useState(false)
  const matrix=skillMatrix(people,facts)
  const complete=people.every(t=>t.skills.length)
  const total=matrix.filter(s=>s.everyone).length
  return <section className="ta-panel tc-chart">
    <header><h2>专业技能</h2>
      {matrix.length>6&&<button className="tc-action" aria-expanded={all} onClick={()=>expand(!all)}>{all?'收起':'查看全部 '+matrix.length+' 项'}</button>}
    </header>
    <div className="tc-subtitle">{complete?'共同登记 '+total+' 项':'部分人员缺少登记'} · 等级取自本人申报</div>
    {!matrix.length?<div className="tc-none">暂无技能登记</div>:<div className="tc-matrix">
      <table aria-label="技能自评对照"><thead><tr><th>技能</th>{people.map((p,i)=><th key={i}><Name person={p} i={i}/></th>)}</tr></thead>
        <tbody>{matrix.slice(0,all?matrix.length:6).map(s=><tr key={s.name}><th>{s.name}</th>
          {s.cells.map((v,i)=><td key={i}><span className="tc-level" data-level={v}>{v??'未登记'}</span></td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </section>
}

function History({people,facts}:Data){
  const [axis,set]=useState(0)
  const series=facts.map(f=>[f.experience,f.companyYears,f.tenure][axis])
  const longest=Math.max(1,...series.map(s=>parseInt(s??'')||0))
  return <section className="ta-panel tc-chart">
    <header><h2>任职年限</h2><Switch labels={['从业','集团','现岗']} index={axis} select={set}/></header>
    <div className="tc-time">
      {people.map((p,i)=><div key={i} data-person={i}><Name person={p} i={i}/>
        <span className="tc-track"><i style={{width:(parseInt(series[i]??'')||0)*100/longest+'%'}}/></span>
        <b>{series[i]??'未登记'}</b></div>)}
    </div>
    <h2>历年考核</h2>
    <div className="tc-matrix">
      <table aria-label="近三年考核"><thead><tr><th>员工</th>{years(facts).reverse().map(y=><th key={y}>{y} 年</th>)}</tr></thead>
        <tbody>{people.map((p,i)=><tr key={i}><th><Name person={p} i={i}/></th>
          {years(facts).reverse().map(y=>{
            const r=facts[i].annual.get(y)
            return <td key={y}>{r?.result??'未登记'}{r&&<small>{r.period??r.standard}</small>}</td>
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}
export function TalentOverview(props:Data){
  const {facts}=props
  const timeline=useTimeline(facts)
  const hasFeedback=commonFeedback(facts).length>0
  return <div className="tc-overview" aria-label="人才图表">
    {hasFeedback?<Feedback {...props}/>:<History {...props}/>}
    <Workload {...props} timeline={timeline}/>
    <Skills {...props}/>
    {hasFeedback?<History {...props}/>:<Feedback {...props}/>}
  </div>
}

type Value=string|undefined
type Detail={title:string;cells:Value[]}
export function TalentDetails({people,facts,tags,diff}:Data&{tags:Tag[];diff:boolean}){
  const rows=new Map<string,Detail[]>()
  const group=(name:string)=>{
    const list:Detail[]=[]
    rows.set(name,list)
    return (title:string,fn:(p:Talent,f:TalentFacts,i:number)=>Value)=>{
      const cells=people.map((p,i)=>fn(p,facts[i],i)||undefined)
      if(!diff||new Set(cells).size>1)list.push({title,cells})
    }
  }
  const role=group('岗位与职责')
  if(tags.length)role('命中标签',p=>tags.filter(v=>p.tags.some(t=>sameTag(t,v))).map(t=>t.label).join('、')||'无')
  role('所在单位',p=>p.member.unit)
  role('所属部门',p=>p.member.department)
  role('当前岗位',p=>p.role)
  role('职务',p=>p.member.record?undefined:p.member.position)
  role('职级',p=>p.grade)
  role('专业方向',p=>p.area)
  role('重点工作',p=>p.work)
  const career=group('任职经历')
  career('学历与专业',(_,f)=>f.education)
  career('从业年限',(_,f)=>f.experience)
  career('加入集团',(_,f)=>f.joined)
  career('集团年限',(_,f)=>f.companyYears)
  career('现岗生效日',(_,f)=>f.start)
  career('现岗年限',(_,f)=>f.tenure)
  career('上一主岗',(_,f)=>f.previous)
  career('主岗记录',(_,f)=>f.positions&&f.positions+' 段'||undefined)
  career('任职部门数',(_,f)=>f.departments&&f.departments+' 个'||undefined)
  const skills=group('技能登记与自评')
  const matrix=skillMatrix(people,facts)
  skills('登记技能',p=>p.skills.length?p.skills.length+' 项':undefined)
  if(people.every(p=>p.skills.length)){
    const common=matrix.filter(s=>s.everyone).map(s=>s.name)
    skills('共同登记技能',()=>common.join('、')||'无')
    skills('各自登记技能',p=>p.skills.filter(s=>!common.includes(s)).sort().join('、')||'无')
  }
  for(const s of matrix)skills(s.name,(_p,_f,i)=>s.cells[i])
  const feedback=commonFeedback(facts)
  if(feedback.length){
    const rate=group('360° 评价 · '+feedback[0].round+' · 5 分制')
    for(const d of feedback){
      rate(d.name+' · 同事',(_p,_f,i)=>d.peer[i].toFixed(1))
      rate(d.name+' · 上级',(_p,_f,i)=>d.manager[i].toFixed(1))
    }
  }else if(!diff)group('360° 评价')('同轮次评价',()=>'无可比记录')
  const grades=group('历年考核')
  for(const year of years(facts))grades(year+' 年考核',(_p,f)=>{
    const r=f.annual.get(year)
    return r&&[r.result,r.period,r.standard].filter(Boolean).join(' · ')
  })
  const period=commonPeriod(...facts.map(f=>f.hours))
  if(period){
    const load=group('工作投入 · 最近共同月份')
    load(period+' 饱和度',(_p,f)=>pct(f.hours.get(period)))
    load('核实工时',(_p,f)=>hours(f.work.get(period)?.total))
    load('净应出勤',(_p,f)=>hours(f.work.get(period)?.base))
    load('其中加班',(_p,f)=>hours(f.work.get(period)?.extra))
  }else if(!diff)group('工作投入')('共同月份',()=>'无可比记录')
  const monthly=group('月度饱和度 · 核实工时 ÷ 净应出勤工时')
  for(const point of comparisonMonths(facts.map(t=>t.hours),12).reverse()){
    if(point.values.some(n=>n!==undefined))monthly(point.month,(_p,_f,i)=>pct(point.values[i]))
  }
  const groups=[...rows].filter(([,list])=>list.length)
  return <div className="ta-panel tc-details">
    <div className="ta-scroll">
      <table aria-label="员工对比明细" style={{minWidth:160+people.length*184}}>
        <thead><tr><th>对比项目</th>{people.map((p,i)=><th key={i}><Name person={p} i={i}/></th>)}</tr></thead>
        {groups.map(([title,list])=><tbody key={title}>
          <tr className="tc-section"><th colSpan={people.length+1} scope="rowgroup">{title}</th></tr>
          {list.map(({title,cells})=><tr key={title} data-common={new Set(cells).size===1}>
            <th scope="row">{title}</th>
            {cells.map((v,i)=><td key={i}>{v??<span className="ta-hint">未登记</span>}</td>)}
          </tr>)}
        </tbody>)}
      </table>
      {!groups.length&&<div className="ta-empty">有记录的项目均相同</div>}
    </div>
    <div className="ta-note">未登记不代表不具备。技能等级取自本人申报，工作投入按同月核对。</div>
  </div>
}

function Radar({groups,source,index}:{groups:ReturnType<typeof commonFeedback>;source:number;index:number}){
  const measures=groups.map(g=>({name:g.name,value:(source?g.manager:g.peer)[index]}))
  const vertex=(i:number,scale:number)=>{
    const angle=i*2*Math.PI/measures.length
    return {x:140+Math.sin(angle)*scale,y:104-Math.cos(angle)*scale}
  }
  const point=(i:number,scale:number)=>{
    const {x,y}=vertex(i,scale)
    return x+','+y
  }
  const polygon=measures.map(({value},i)=>point(i,value*15)).join(' ')
  return <div className="tc-radar">
    {measures.length>=3&&<svg role="img" aria-label={measures.map(d=>d.name+' '+d.value.toFixed(1)+' 分').join('，')} viewBox="0 0 280 208">
      {[5,4,3,2,1].map(r=><polygon className="tc-ring" key={r} points={measures.map((_,i)=>point(i,r*15)).join(' ')}/>)}
      {measures.map((_,i)=>{
        const v=vertex(i,75)
        return <line key={i} x1="140" y1="104" x2={v.x} y2={v.y}/>
      })}
      <polygon className="tc-shape" points={polygon}/>
      {measures.map(({name,value},i)=>{
        const p=vertex(i,value*15),label=vertex(i,94)
        return <g key={i}>
          <circle cx={p.x} cy={p.y} r="4"/>
          <text x={label.x+(label.x-140)*.155} y={label.y+4} textAnchor="middle">{name}</text>
        </g>
      })}
    </svg>}
    <div className="tc-ratings">{measures.map(({name,value})=><div key={name}>
      <span>{name}</span><span className="tc-track"><i style={{width:value*20+'%'}}/></span><b>{value.toFixed(1)}</b>
    </div>)}</div>
  </div>
}

const ranks=['了解','熟悉','熟练','精通']
export function TalentSides({people,facts}:Data){
  const [source,change]=useState(0)
  const [all,expand]=useState(false)
  const groups=commonFeedback(facts)
  const matrix=skillMatrix(people,facts)
  const timeline=useTimeline(facts)
  const service=facts.map(f=>[f.experience,f.companyYears,f.tenure])
  const longest=Math.max(1,...service.flat().map(s=>parseInt(s??'')||0))
  const career=people.map((p,i)=><section className="ta-panel tc-chart tc-years" key={p.member.id} data-person={i} aria-label={p.member.name+'的任职经历'}>
    <header><h2>任职经历</h2><span className="tc-subtitle">按已满年数</span></header>
    <div className="tc-time">{['从业年限','集团年限','现岗年限'].map((label,j)=>{
      const value=service[i][j]
      return <div key={j}><span>{label}</span>
        <span className="tc-track"><i style={{width:(parseInt(value??'')||0)*100/longest+'%'}}/></span>
        <b>{value??'未登记'}</b></div>
    })}</div>
    <div className="tc-previous">上一主岗　{facts[i].previous??'未登记'}</div>
  </section>)
  return <>
    {groups.length?people.map((p,i)=><section key={p.member.id} data-person={i} aria-label={p.member.name+'的能力评价'} className="ta-panel tc-chart tc-ability">
      <header><h2>360° 能力评价</h2>
        <Switch labels={['同事','上级']} index={source} select={change}/>
      </header>
      <div className="tc-subtitle">{groups[0].round} · 5 分制 · {source?'上级评分':'同事评分均值'}</div>
      <Radar groups={groups} source={source} index={i}/>
    </section>):career}
    {people.map((p,i)=><Workload key={p.member.id} people={people} facts={facts} timeline={timeline} index={i}/>)}
    {people.map((p,i)=><section className="ta-panel tc-chart tc-skills" key={p.member.id} data-person={i} aria-label={p.member.name+'的专业技能'}>
      <header><h2>专业技能</h2>
        {matrix.length>6&&<button className="tc-action" aria-expanded={all} onClick={()=>expand(!all)}>{all?'收起':'展开全部 '+matrix.length+' 项'}</button>}
      </header>
      <div className="tc-subtitle">{p.skills.length?'登记 '+p.skills.length+' 项':'暂无登记'} · 本人自评 · 未登记不代表不具备</div>
      <div className="tc-proficiency">
        {matrix.slice(0,all?matrix.length:6).map(({name,cells})=>{
          const level=cells[i]
          return <div key={name}><span title={name}>{name}</span><span className="tc-blocks">
            {ranks.map((r,j)=><i key={r} data-filled={!!level&&ranks.indexOf(level)>=j}/>)}
          </span><b>{level??'未登记'}</b></div>
        })}
      </div>
    </section>)}
    {groups.length?career:null}
    {people.map((p,i)=><section className="ta-panel tc-chart tc-grades" key={p.member.id} data-person={i} aria-label={p.member.name+'的历年考核'}>
      <header><h2>历年考核</h2></header>
      <div>{years(facts).reverse().map(y=>{
        const r=facts[i].annual.get(y)
        return <div key={y}><span>{y} 年</span><strong>{r?.result??'未登记'}</strong><small>{r?.period??r?.standard}</small></div>
      })}</div>
    </section>)}
    {!groups.length&&<p className="tc-unavailable">暂无同轮次且样本充足的共同 360° 评价</p>}
  </>
}
