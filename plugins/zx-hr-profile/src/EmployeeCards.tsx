import type { ReactNode } from 'react'
import { I } from './Charts'
import { Card } from './ui'
import { DefaultPortrait } from './LocalRoster'
import { InsightLogo } from './InsightLogo'
import { questionGroups } from './employee-questions'
import { comparison } from './employee-cards'
import { highestEducation, shortJourney } from './employee-file'
import { performanceGrades } from './employee-performance'
import type { EmployeeReading } from './employee-reading'

type Detail={x:EmployeeReading}
type Props=Detail&{open:(tab:number)=>void;ask:(text?:string)=>void;report:boolean}
type Layout='two'|'three'
const text=(...parts:(string|undefined|null)[])=>parts.filter(Boolean).join(' · ')

export function EmployeeIdentity({x,open,layout,switchLayout,showLayout,tab}:Pick<Props,'x'|'open'>&{
  layout:Layout;switchLayout:(next:Layout)=>void;showLayout:boolean;tab:number
}){
  const {member:m,archive:a}=x
  const role=m.position&&m.position!=='成员'?m.position:''
  const degree=a.file?.study?.length?highestEducation(a.file.study):x.overview.school.at(-1)
  const personal=text(a.file?.gender,a.file?.birth,a.age!=null?a.age+' 岁':null)
  return <header className="ec-pin">
    <Card className="ec-id">
      <div className="ec-person">
        {m.defaultPortrait?<DefaultPortrait kind={m.defaultPortrait}/>:<I k="user" s={54}/>}
        <div><div className="ec-name"><h1>{m.name}</h1><span>{m.grade}</span></div>
          <p>{m.unit}　/　{m.department}</p><strong>{text(role,m.job)}</strong>
        </div>
      </div>
      <div className="ec-bio">
        <div><small>基本信息</small><span>{personal||a.file?.employment||'—'}</span></div>
        <div><small>最高学历</small><span>{degree?.note||'—'}</span></div>
        <div><small>毕业院校</small><span>{degree?.name||'—'}</span></div>
      </div>
      <div className="ec-tools">
        <button type="button" className="ec-file-link" onClick={()=>open(tab===1?0:1)}>
          {tab===1?'返回综合洞察':'完整档案'}<I k="right" s={15}/>
        </button>
        {showLayout&&<div className="ec-layout" role="group" aria-label="卡片布局">
          {(['two','three'] as const).map(size=><button type="button" key={size} data-columns={size}
            aria-label={size==='two'?'两列三行':'三列两行'} title={size==='two'?'两列三行':'三列两行'}
            onClick={()=>switchLayout(size)} aria-pressed={layout===size}>
            <svg viewBox="0 0 21 16" width="20" height="16" aria-hidden="true">
              {Array.from({length:6},(_,i)=>{
                const n=size==='two'?2:3,w=21/n,h=16/(6/n)
                return <rect key={i} x={i%n*w+1} y={Math.floor(i/n)*h+.8} width={w-2} height={h-1.6} rx="1" fill="currentColor"/>
              })}
            </svg>
          </button>)}
        </div>}
      </div>
    </Card>
  </header>
}

const navigation=[
  ['关键历练','work',2],['成就信息','trend',5],['工作投入','clock',6],
  ['能力素质','medal',3],['性格特点','compare',4],['敬业度','people',7]
] as const
function Tile({index,open,sub,children}:{index:number;open:Props['open'];sub?:string;children:ReactNode}){
  const [label,icon,id]=navigation[index]
  return <Card className={'ex-card ec-tile ec-tile-'+id} onClick={event=>{
    if(!(event.target as Element).closest('button')&&!window.getSelection()?.toString())open(id)
  }}>
    <button className="ec-head" type="button" aria-label={label} onClick={()=>open(id)}>
      <span className="ec-symbol"><I k={icon} s={19}/></span><b>{label}</b>
      {sub&&<small>{sub}</small>}<I k="right" s={16}/>
    </button>
    {children}
  </Card>
}

function Experience({x}:Detail){
  const rows=shortJourney(x.overview.history)
  return <ol className="ec-path ex-career">
    {rows.map((entry,i)=><li key={i}>
      <time>{entry.when}</time><div><strong>{entry.name}</strong><span>{entry.note}</span></div>
    </li>)}
    {!rows.length&&<li>暂无任职记录</li>}
  </ol>
}

export function GradeChart({x}:Detail){
  const p=x.performance
  const points=p.series.slice().reverse()
  const prior=points.some(a=>a&&a.level>=0)&&points.every(a=>!a||a.level<0||a.period==='原岗')
  const tone=/回落|起伏|待改进/.test(p.tag)?'caution':/高绩效|优秀|提升|回升|良好/.test(p.tag)?'positive':'normal'
  if(!p.count)return <div className="ec-empty">{p.tag}<small>暂无可比较的年度结果</small></div>
  return <div className="ec-performance">
    <div className="ec-grade-chart" role="img" aria-label={points.map((a,i)=>(p.year-2+i)+' 年 '+(a?.result||'无记录')).join('，')}>
      <div className="ec-axis">{performanceGrades.map(g=><span key={g}>{g}</span>)}</div>
      <div className="ec-plot">
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
          {[0,1,2,3].map(i=><line key={i} x1="0" y1={i*100/3} x2="300" y2={i*100/3} stroke="var(--grid)" vectorEffect="non-scaling-stroke"/>)}
          {points.map((a,i)=>{
            const next=points[i+1]
            return a&&next&&a.level>=0&&next.level>=0&&a.standard===next.standard?
              <line key={i} x1={50+100*i} y1={a.level*100/3} x2={150+100*i} y2={next.level*100/3}
                stroke="var(--ec-purple)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>:null
          })}
        </svg>
        {points.map((a,i)=><div className="ec-column" key={i}>
          <time>{p.year-2+i}</time>
          <b data-level-index={a?.level} style={{top:(a&&a.level>=0?a.level*100/3:50)+'%'}}
            title={a?.period}>{a?.result||'—'}</b>
        </div>)}
      </div>
    </div>
    <div className="ec-foot"><b data-tone={tone}>{p.tag}</b>
      <small>{prior?'原岗成绩 · ':''}参评 {p.count} 年，优秀 {p.excellent} 次</small>
    </div>
  </div>
}

function MiniTrend({x}:Detail){
  const list=x.hours.filter(r=>r.rate!=null).slice(-6)
  const values=list.map(r=>r.rate!)
  if(values.length<2)return <span/>
  const lo=Math.min(100,...values)-1,hi=Math.max(100,...values)+1
  const coords=values.map((v,i)=>[4+i*128/(values.length-1),40-36*(v-lo)/(hi-lo)])
  return <svg className="ec-spark" viewBox="0 0 136 48" role="img" aria-label="近六个月饱和度">
    <path d={'M4 46 L'+coords.map(v=>v.join(' ')).join(' L')+' L132 46 Z'} fill="currentColor" opacity=".09"/>
    <polyline fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" points={coords.map(v=>v.join(',')).join(' ')}/>
    {coords.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r={i===coords.length-1?3.6:2.4} fill="currentColor">
      <title>{list[i].month}　{values[i]}%</title></circle>)}
  </svg>
}

function Work({x}:Detail){
  const {cards:c,loadSignal:s,overview:{work:w}}=x
  if(!w)return <div className="ec-empty ex-load">暂无完整考勤周期</div>
  const rank=comparison(c.load)
  const notes=[s.high?'近三个月饱和度均超 105%':'',w.leave===0?'本年尚未休假':c.vacation===0?'本年尚未休年假':'',
    w.trips>=6&&w.trips>=(Number(w.end.slice(5))-Number(w.start.slice(5))+1)/2?'出差较频繁':''].filter(Boolean)
  return <div className="ec-work ex-load">
    <div className="ec-usage">
      <div><small>平均饱和度</small><b>{w.rate==null?'—':w.rate+'%'}</b></div>
      <MiniTrend x={x}/>
      <div className="ec-usage-compare">
        <span>{Number(w.end.slice(5))} 月环比 <b>{s.delta==null?'—':(s.delta>0?'+':'')+s.delta+' 个百分点'}</b></span>
        {rank&&<span>部门 <b>{rank}</b></span>}
      </div>
    </div>
    <div className="ec-work-facts">
      <div><small>平均下班</small><strong title={'现场 '+(c.days||0)+' 天'}>{c.checkout||'—'}</strong></div>
      <div><small>已休年假</small><strong>{c.vacation==null?'—':c.vacation+' 天'}</strong></div>
      <div><small>出差</small><strong>{w.trips} 次 <small> / {w.days} 天</small></strong></div>
    </div>
    <div className="ec-foot">{notes.length?<b data-tone="caution">{notes.join(' · ')}</b>:<small>累计休假 {w.leave} 天，含年假</small>}</div>
  </div>
}

function SkillCloud({x}:Detail){
  const skills=x.overview.skills.filter(s=>!/复验|主责|待办/.test(s.name))
    .sort((a,b)=>Number(b.active)-Number(a.active)||x.overview.top.indexOf(a)-x.overview.top.indexOf(b)).slice(0,12)
  const fit=x.matchedSkills
  const rows=skills.length>4?3:skills.length>2?2:1
  const centers=rows===3?[1,0,2]:[0,1]
  const words=skills.map((s,i)=>({...s,size:({精通:30,熟练:24,熟悉:19,了解:16} as Record<string,number>)[s.level]||16,i}))
  return <div className="ec-cloud-section">
    {words.length?<svg viewBox="0 0 500 130" className="ec-cloud" aria-label="本人登记技能词云" role="img">
      {centers.map((row,k)=>{
        const line=words.filter(w=>w.i%rows===k).sort((a,b)=>a.i%2-b.i%2||b.i-a.i)
        const sizes=line.map(w=>[...w.name].reduce((sum,c)=>sum+(/[A-Z]/.test(c)?.71:/[a-z0-9.+]/.test(c)?.54:1),0)*w.size)
        const gap=17,total=sizes.reduce((sum,n)=>sum+n,0)+(line.length-1)*gap
        const zoom=Math.min(1.16,490/total)
        let left=(500-total*zoom)/2
        return line.map((w,i)=>{
          const width=sizes[i]*zoom,cx=left+width/2
          left+=width+gap*zoom
          return <text key={w.name} x={cx} y={65+(row-(rows-1)/2)*43} textAnchor="middle" dominantBaseline="central"
            textLength={width} lengthAdjust="spacingAndGlyphs" fontWeight={w.size>=24?640:510}
            fill={['var(--oi-blue)','var(--ec-purple)','var(--oi-green)','var(--oi-ink)'][w.i%4]} fontSize={w.size*zoom}>
            {w.name}<title>{w.name} · {w.level}</title></text>
        })
      })}
    </svg>:<div className="ec-empty">暂无本人登记的技能</div>}
    <div className="ec-foot">
      <b data-tone={!fit.required?'normal':fit.missing.length?'caution':'positive'}
        title={fit.missing.join('、')||fit.more.join('、')}>
        {!fit.required?'暂无岗位必需项':fit.missing.length?'尚有 '+fit.missing.length+' 项必需技能未登记':'岗位必需技能已覆盖'}
      </b>
      {!!fit.required&&<small>必需 {fit.matched}/{fit.required} 项　优先 {fit.extra} 项</small>}
    </div>
  </div>
}

function Personality({x}:Detail){
  const p=x.personality
  if(!p?.report)return <div className="ec-empty">{p?'已完成五因素测评':'暂无性格测评结果'}</div>
  const score=p.axes.reduce((sum,a)=>sum+a.value,0)/p.axes.length
  const rank=comparison(x.cards.traits)
  return <div className="ec-traits ex-traits">
    <div className="ec-ring">
      <svg viewBox="0 0 116 116" aria-hidden="true"><circle cx="58" cy="58" r="51" fill="none" stroke="var(--oi-track)" strokeWidth="8"/>
        <circle cx="58" cy="58" r="51" fill="none" stroke="var(--ec-purple)" strokeWidth="8" strokeLinecap="round"
          transform="rotate(-90 58 58)" pathLength="100" strokeDasharray={100*score/9+' 100'}/>
      </svg>
      <div><strong>{score.toFixed(1)}<small> / 9</small></strong><small>特质均分</small></div>
    </div>
    <div className="ec-pairs">
      {([['优势',p.positive],['待发展',p.cautions]] as const).map(([label,traits])=>
        <div key={label}><small>{label}</small><div>{traits.length?traits.slice(0,4).map(t=>
          <span key={t.title} title={t.description}>{t.title}</span>):<small>报告未列出</small>}
          {traits.length>4&&<small>+{traits.length-4}</small>}</div>
        </div>)}
    </div>
    <div className="ec-foot"><small>个性特质 · 同版测评</small>{rank&&<b>部门{rank}</b>}</div>
  </div>
}

export function Engagement({x}:Detail){
  const e=x.cards.engagement
  if(!e)return <div className="ec-empty">暂无同轮双来源评价</div>
  const rank=comparison(e.rank)
  const diff=Number((e.leader-e.peer).toFixed(2))
  return <div className="ec-engage">
    <div className="ec-score"><strong>{e.score.toFixed(2)}<small> / 5</small></strong>{rank&&<b>部门{rank}</b>}</div>
    <div className="ec-bars">
      {([['360° 评价',e.peer],['领导评价',e.leader]] as const).map(([label,score])=>
        <div key={label}><span>{label}</span><i><i style={{width:score*20+'%'}}/></i><b>{score.toFixed(2)}</b></div>)}
    </div>
    <div className="ec-foot"><b data-tone={Math.abs(diff)>=.8?'caution':'normal'}>
      {diff===0?'两方评价一致':(diff>0?'领导评价高出 ':'领导评价低于 360° 评价 ')+Math.abs(diff).toFixed(2)+' 分'}
    </b><small>两方各占 50%</small></div>
  </div>
}

const suggestions=['rotate','performance','sustain','proof','style','repeat'].map(key=>questionGroups.flatMap(g=>[...g.items]).find(t=>t.key===key)!)
export function EmployeeLeadership({x,open,ask,report,layout}:Props&{layout:Layout}){
  const w=x.overview.work
  return <div className="ex-leader" data-layout={layout} aria-label="员工综合洞察">
    <div className="ex-cards">
      <Tile index={0} open={open} sub={text(x.overview.tenure,x.archive.groupYears?'司龄 '+x.archive.groupYears:null)}>
        <Experience x={x}/>
      </Tile>
      <Tile index={1} open={open} sub="近三年绩效"><GradeChart x={x}/></Tile>
      <Tile index={2} open={open} sub={w?w.start.slice(0,4)+' 年 '+Number(w.start.slice(5))+'–'+Number(w.end.slice(5))+' 月':''}><Work x={x}/></Tile>
      <Tile index={3} open={open} sub={(x.skills.length>12?'主要技能 · ':'')+'已登记 '+x.skills.length+' 项'}><SkillCloud x={x}/></Tile>
      <Tile index={4} open={open} sub={x.personality?.day}><Personality x={x}/></Tile>
      <Tile index={5} open={open} sub={x.overview.cycle||''}><Engagement x={x}/></Tile>
    </div>
    {!report&&<Card className="ec-questions">
      <header><InsightLogo size={24}/><h2>智询洞察</h2><button className="ep-link" type="button" onClick={()=>ask()}>追问智询<I k="right" s={15}/></button></header>
      <div>{suggestions.map(t=><button type="button" key={t.key} onClick={()=>ask(t.question)}>{t.question}<I k="right" s={15}/></button>)}</div>
    </Card>}
  </div>
}
