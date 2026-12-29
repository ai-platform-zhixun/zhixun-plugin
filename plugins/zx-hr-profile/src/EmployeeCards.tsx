import type { ReactNode } from 'react'
import studio from './employee-studio.png'
import { I } from './Charts'
import { Card } from './ui'
import { DefaultPortrait } from './LocalRoster'
import { InsightLogo } from './InsightLogo'
import { questionGroups } from './employee-questions'
import { Work, SkillCloud } from './EmployeeVisuals'
import { comparison } from './employee-cards'
import { highestEducation, shortJourney } from './employee-file'
import { performanceGrades } from './employee-performance'
import type { EmployeeReading } from './employee-reading'

type Detail={x:EmployeeReading}
type Props=Detail&{open:(tab:number)=>void;ask:(text?:string)=>void;report:boolean}
type Layout='two'|'three'
const text=(...parts:(string|undefined|null)[])=>parts.filter(Boolean).join(' · ')

export function EmployeeIdentity({x,open,layout,switchLayout,showLayout,tab,side=false}:Pick<Props,'x'|'open'>&{
  layout:Layout;switchLayout:(next:Layout)=>void;showLayout:boolean;tab:number;side?:boolean
}){
  const {member:m,archive:a}=x
  const role=m.position&&m.position!=='成员'?m.position:''
  const degree=a.file?.study?.length?highestEducation(a.file.study):x.overview.school.at(-1)
  const portrait=a.file?.portrait
  const study=a.file?.study?.find(r=>r[2]===degree?.name&&r[7]==='毕业'&&degree?.note.startsWith(r[4]))
  const qualification=study?.[4]||degree?.note
  const birth=a.file?.birth?.replace(/^(\d{4})-0?(\d+)$/,'$1年$2月')
  const photo=portrait!=null&&Number.isInteger(portrait)&&portrait>=0&&portrait<24?
          <span className="ec-studio" role="img" aria-label="职业照">
            <img alt="" src={studio} draggable={false} style={{left:-(portrait%6)*100+'%',top:-Math.floor(portrait/6)*100+'%',
              transformOrigin:((portrait%6+.5)*100/6)+'% '+((Math.floor(portrait/6)+.5)*25)+'%'}}/>
          </span>:m.defaultPortrait?<DefaultPortrait kind={m.defaultPortrait}/>:<I k="user" s={54}/>
  if(side){
    const info=text(m.department,role||m.job)
    const fields=[
      ['所属单位',m.unit],['职级',m.grade],['最高学历',qualification],['毕业院校',degree?.name],
      ['入职集团',a.file?.joined?.slice(0,7)],['现岗起始',x.home?.生效日?.slice(0,7)]
    ].filter(([,value])=>!!value)
    return <header className="ec-pin ed-side" aria-label="员工信息">
      <Card className="ed-profile">
        <div className="ed-profile-body">
          {photo}
          <div className="ed-identity"><h1>{m.name}</h1><strong title={info}>{info}</strong>
            <small>{text(a.file?.gender,a.age!=null?a.age+' 岁':null,role?m.job:null)}</small>
          </div>
          <dl>{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
        <button type="button" className="ec-file-link" onClick={()=>open(tab===1?0:1)}>
          {tab===1?'返回综合洞察':'完整档案'}<I k="right" s={15}/>
        </button>
      </Card>
    </header>
  }
  const groups=[
    ['基本资料',[['出生年月',birth],['最高学历',qualification],['毕业院校',degree?.name]]],
    ['任职信息',[['所属单位',m.unit],['入职时间',a.file?.joined?.slice(0,7)],['现岗起始',x.home?.生效日?.slice(0,7)]]]
  ] as const
  return <header className="ec-pin" data-file="false">
    <Card className="ec-id">
      <div className="ec-person">
        {photo}
        <div><div className="ec-name"><h1>{m.name}</h1><small>{text(a.file?.gender,a.age!=null?a.age+' 岁':null)}</small></div>
          <strong>{text(m.department,role||m.job)}</strong>
          <p>{text(role?m.job:null,m.grade)}</p>
        </div>
      </div>
      <div className="ec-bio">
        {groups.map(([title,items])=><section key={title}>
          <h3>{title}</h3>
          <dl>{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}
          </dl>
        </section>)}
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
function Tile({index,open,children}:{index:number;open:Props['open'];children:ReactNode}){
  const [label,icon,id]=navigation[index]
  return <Card className={'ex-card ec-tile ec-tile-'+id} onClick={event=>{
    if(!(event.target as Element).closest('button')&&!window.getSelection()?.toString())open(id)
  }}>
    <button className="ec-head" type="button" aria-label={label} onClick={()=>open(id)}>
      <span className="ec-symbol"><I k={icon} s={21}/></span><b>{label}</b>
      <I k="right" s={16}/>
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
  const tone=/回落|起伏|待改进/.test(p.tag)?'caution':/高绩效|优秀|提升|回升|良好/.test(p.tag)?'positive':'normal'
  if(!p.count)return <div className="ec-empty">{p.tag}<small>暂无可比较的年度结果</small></div>
  return <div className="ec-performance">
    <div className="ec-grade-chart" role="img" aria-label={points.map((a,i)=>(p.year-2+i)+' 年 '+text(a?.result||'无记录',a?.period)).join('，')}>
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
    <div className="ec-foot"><b data-tone={tone}>{p.tag}</b></div>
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
      {([['优势',p.positive],['不足',p.cautions]] as const).map(([label,traits])=>
        <div key={label}><small>{label}</small><div>{traits.length?traits.slice(0,4).map(t=>
          <span key={t.title} title={t.title+' · '+t.description}>{t.label}</span>):<small>报告未列出</small>}
          {traits.length>4&&<small>+{traits.length-4}</small>}</div>
        </div>)}
    </div>
    {rank&&<div className="ec-foot"><b data-tone="normal" title={text('同版测评',p.day)}>部门{rank}</b></div>}
  </div>
}

export function Engagement({x,cycle}:Detail&{cycle?:string|null}){
  const e=x.cards.engagement
  if(!e)return <div className="ec-empty">暂无同轮双来源评价</div>
  const rank=comparison(e.rank)
  const diff=Number((e.leader-e.peer).toFixed(2))
  return <div className="ec-engage">
    <div className="ec-score" title={cycle||undefined}><strong>{e.score.toFixed(2)}<small> / 5</small></strong>{rank&&<b>部门{rank}</b>}</div>
    <div className="ec-bars">
      {([['360° 评价',e.peer],['领导评价',e.leader]] as const).map(([label,score])=>
        <div key={label}><span>{label}</span><i><i style={{width:score*20+'%'}}/></i><b>{score.toFixed(2)}</b></div>)}
    </div>
    <div className="ec-foot"><b data-tone={Math.abs(diff)>=.8?'caution':'normal'}>
      {diff===0?'两方评价一致':(diff>0?'领导评价高出 ':'领导评价低于 360° 评价 ')+Math.abs(diff).toFixed(2)+' 分'}
    </b></div>
  </div>
}

const suggestions=['rotate','performance','sustain','proof','style','repeat'].map(key=>questionGroups.flatMap(g=>[...g.items]).find(t=>t.key===key)!)
export function EmployeeLeadership({x,open,ask,report,layout}:Props&{layout:Layout}){
  const tenure=text(x.overview.tenure,x.archive.groupYears?'司龄 '+x.archive.groupYears:null)
  return <div className="ex-leader" data-layout={report?'two':layout} aria-label="员工综合洞察">
    <div className="ex-cards">
      <Tile index={0} open={open}>
        <Experience x={x}/>
        {tenure&&<div className="ec-foot"><b data-tone="normal">{tenure}</b></div>}
      </Tile>
      <Tile index={1} open={open}><GradeChart x={x}/></Tile>
      <Tile index={2} open={open}><Work x={x}/></Tile>
      <Tile index={3} open={open}><SkillCloud x={x}/></Tile>
      <Tile index={4} open={open}><Personality x={x}/></Tile>
      <Tile index={5} open={open}><Engagement x={x} cycle={x.overview.cycle}/></Tile>
    </div>
    {!report&&<Card className="ec-questions">
      <header><InsightLogo size={24}/><h2>智询洞察</h2><button className="ep-link" type="button" onClick={()=>ask()}>追问智询<I k="right" s={15}/></button></header>
      <div>{suggestions.map(t=><button type="button" key={t.key} onClick={()=>ask(t.question)}>{t.question}<I k="right" s={15}/></button>)}</div>
    </Card>}
  </div>
}
