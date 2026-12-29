import {useState, type ReactNode} from 'react'
import {I} from './Charts'
import {careerStages, gradePosition, perspectives, skillReview} from './employee-depth.ts'
import {employeeTopics, type EmployeeReading} from './employee-reading'
import {performanceGrades} from './employee-performance'
import {skillTitle} from './employee-cards'

export type DetailProps={x:EmployeeReading;open:(tab:number)=>void}
type Metric=[string,ReactNode,ReactNode?]

// The organization and employee views share the same typography. Keep one
// interpretation beside its evidence and leave the home and chat cards compact.
export function Reading({title,note,open,tab,metrics}:{title:string;note:string;open:DetailProps['open'];tab:number;metrics:Metric[]}){
  return <div className="ed-intro">
    <div className="ed-lead"><div><strong>{title}</strong><p>{note}</p></div>
      <button type="button" className="ep-link" onClick={()=>open(tab)}>对照{employeeTopics[tab-1]}<I k="right" s={16}/></button>
    </div>
    <dl className="ed-metrics">{metrics.map(([label,value,sub])=><div key={label}><dt>{label}</dt>
      <dd>{value??'—'}</dd>{sub&&<small>{sub}</small>}</div>)}</dl>
  </div>
}

const span=(n:number)=>n<12?n+' 个月':Math.floor(n/12)+' 年'+(n%12?' '+n%12+' 个月':'')
const date=(s:string)=>s.slice(0,7).replace('-','.')
export function CareerReview({x,open}:DetailProps){
  const stages=careerStages(x)
  const index=stages.findIndex(s=>s.current)
  const [n,select]=useState(index>=0?index:stages.length-1)
  const stage=stages[n]
  const inside=stages.filter(s=>!s.external)
  const current=stages[index],prior=x.previous
  const departments=new Set(inside.map(s=>s.name)).size
  const jobs=new Set(inside.map(s=>s.note)).size
  if(!stage)return <p>暂无可核对起止时间的任职记录。</p>
  const move=prior&&current
  const longest=Math.max(...stages.map(s=>s.months))
  const cross=x.performance.annual.filter(a=>a.period==='跨岗年度'&&a.level>=0)
  return <div className="ed-depth">
    <Reading title={move?'从'+prior.岗位+'转入'+current.note:current?'现岗方向为'+x.overview.area:'已有 '+stages.length+' 段任职记录'}
      note={move?(prior.部门===current.name?'这次变动在'+current.name+'内部完成。':'有'+prior.部门+'和'+current.name+'两段经历。')+
        (current.grades.length?'现岗已有 '+current.grades.length+' 个完整年度的考核记录。':'转岗以来还没有完整年度的考核结果。'):
        current?'现岗始于 '+current.start.slice(0,7)+'，可结合任期内登记的技能与年度考核判断经验积累。':'尚无法确定当前主岗，各段经历按记录日期排列。'}
      open={open} tab={5} metrics={[
        ['集团内主岗',inside.length+' 段',stages.length-inside.length?'另有 '+(stages.length-inside.length)+' 段入职前经历':'按任期统计'],
        ['任职部门',departments+' 个',jobs+' 种岗位'],['现岗覆盖月份',current?current.months+' 个月':null,'含起始月和当月']
      ]}/>
    <div className="ed-pair">
      <div><h4>任职路径<small>按时间先后</small></h4>
        <div className="ed-path" role="group" aria-label="选择任期">{stages.map((s,i)=>
          <button key={i} type="button" aria-pressed={i===n} onClick={()=>select(i)}>
            <span><small>{date(s.start)} — {s.end?date(s.end):s.current?'至今':'结束时间未记载'}</small>
              <b>{s.name} · {s.note}</b></span><span>{s.current?'现岗':s.change||'任职'}<I k="right" s={15}/></span>
          </button>)}</div>
      </div>
      <div className="ed-detail" aria-live="polite">
        <small>任期内的记录</small><h4>{stage.name} · {stage.note}</h4>
        <div className="ed-kv"><span>任期覆盖</span><b>{stage.end||stage.current?span(stage.months):'—'}</b></div>
        {!stage.external&&<>
          <div className="ed-kv"><span>关联技能</span><b>{stage.skills.join('、')||'暂无对应登记'}</b></div>
          <div className="ed-kv"><span>完整年度考核</span><b>{stage.grades.map(a=>a.year+' 年 '+a.result).join('、')||'暂无完整年度结果'}</b></div>
          {stage.skills.length>0&&<button type="button" className="ep-link" onClick={()=>open(3)}>查看技能登记<I k="right" s={15}/></button>}
        </>}
        {stage.external&&<p>入职前经历仅列原单位和岗位，集团内考核单独展示。</p>}
      </div>
    </div>
    <div><h4>各阶段任职时长<small>自然月</small></h4>
      <div className="ed-tenure">{stages.map((s,i)=><button key={i} type="button" aria-pressed={n===i} onClick={()=>select(i)}>
        <span>{s.note}</span><i><i style={{width:100*s.months/longest+'%'}}/></i><b>{s.end||s.current?s.months+' 个月':'—'}</b>
      </button>)}</div>
      {!!cross.length&&<small>{cross.map(a=>a.year).join('、')} 年跨越岗位变动，全年成绩单列在成就信息中。</small>}
    </div>
  </div>
}

const grades=['了解','熟悉','熟练','精通']
function Level({name,value}:{name:string;value:string|null}){
  const band=value?.split('至')??[]
  return <div className="ed-level"><span>{name}</span><div>{grades.map(g=><i key={g} data-on={band.includes(g)}/>)}</div><b>{value||'—'}</b></div>
}
export function SkillAnalysis({x,open}:DetailProps){
  const skills=skillReview(x).map(s=>({...s,name:skillTitle(s.name)})),fit=x.matchedSkills
  const [selected,choose]=useState(0)
  const current=skills.filter(s=>s.status==='现用')
  const required=current.filter(s=>s.role==='岗位必需').length
  const oldRequired=fit.matched-required
  const expert=current.filter(s=>s.level==='熟练'||s.level==='精通')
  const skill=skills[selected]
  const concentrated=x.coverage?.distinct
  const standout=x.overview.direct
  if(!x.skills.length&&!fit.required)return <p>暂无本人登记技能和可比岗位要求。</p>
  const heading=!fit.required?'已登记 '+x.skills.length+' 项技能':fit.missing.length?'有 '+fit.missing.length+' 项岗位必需技能未登记':
    oldRequired?'必需技能均有登记，其中 '+oldRequired+' 项只见于过往经历':'现用技能已覆盖 '+fit.required+' 项岗位必需技能'
  const summary=fit.missing.length?fit.missing.map(skillTitle).join('、')+'缺少本人登记，暂不能判断熟练程度。':
    concentrated?skillTitle(concentrated.name)+'在本部门同岗 '+x.coverage!.total+' 人中仅本人登记在用。调配时需了解团队还有谁具备相关经验。':
    standout?standout.name+'登记为“'+standout.level+'”，高于部门和公司同技能登记者的中位档。':
    oldRequired?'如需承担相关职责，建议先了解上次使用时间及近期实践。':'可结合近期使用记录，区分当前专业方向与以往经验。'
  return <div className="ed-depth">
    <Reading title={heading} note={summary} open={open} tab={2} metrics={[
      ['必需技能登记',fit.required?fit.matched+' / '+fit.required:null,fit.required?'现用 '+required+' 项':'未配置岗位要求'],
      ['现用技能',current.length+' 项','本人共登记 '+x.skills.length+' 项'],['现用且熟练及以上',expert.length+' 项','其中精通 '+expert.filter(s=>s.level==='精通').length+' 项']
    ]}/>
    <div className="ed-pair">
      <div><h4>技能与岗位要求<small>选择技能查看对照</small></h4>
        <div className="ed-tags">{['岗位必需','岗位优先','其他登记'].map(group=>skills.some(s=>s.role===group)&&<div key={group}>
          <small>{group}</small><div>{skills.map((s,i)=>s.role===group&&<button type="button" key={s.name} onClick={()=>choose(i)}
            aria-pressed={i===selected} data-missing={!s.level}>{s.name}{s.status!=='现用'&&<small>{s.status}</small>}</button>)}</div>
        </div>)}</div>
      </div>
      {skill&&<div className="ed-detail" aria-live="polite">
        <small>{skill.kind||skill.role} · {skill.status}</small><h4>{skill.name}</h4>
        <div className="ed-levels">
          <Level name="本人登记" value={skill.level}/><Level name="部门中位" value={skill.team}/><Level name="公司中位" value={skill.company}/>
        </div>
        <small>依次为了解、熟悉、熟练、精通。双格为中位区间。</small>
        <div className="ed-kv"><span>累计使用</span><b>{skill.months==null?'—':skill.months+' 个月'}</b></div>
        <div className="ed-kv"><span>最近使用</span><b>{skill.last||'—'}</b></div>
        {skill.count!=null&&<div className="ed-kv"><span>部门同岗在用登记</span><b>{skill.count} / {x.coverage?.total} 人</b></div>}
      </div>}
    </div>
  </div>
}

export function AchievementAnalysis({x,open}:DetailProps){
  const r=x.performance,latest=r.series[0]
  const valid=r.series.filter(a=>a&&a.level>=0)
  const count=(label:string)=>valid.filter(a=>a?.period===label).length
  const cohorts=[['部门',r.team],['公司',r.company]] as const
  const comparable=latest?.standard==='年度考核V1'&&latest.level>=0&&cohorts.some(([,g])=>gradePosition(g,latest.level))
  return <div className="ed-depth">
    <Reading title={r.summary.replace(/。$/,'')} note={r.advice} open={open} tab={2} metrics={[
      ['近三年参评',r.count+' 年',r.count?'优秀 '+r.excellent+' 次':'尚无正式等级'],
      ['现岗完整年度',count('现岗')+' 年','原岗 '+count('原岗')+' 年 · 跨岗 '+count('跨岗年度')+' 年'],
      ['最近连续优秀',latest&&latest.level>=0?r.streak+' 年':null,'截至 '+r.year+' 年']
    ]}/>
    {comparable&&<div><h4>本人的绩效在什么位置<small>{r.year} 年 · {latest.result} · {latest.period}</small></h4>
      <div className="ed-cohorts">{cohorts.map(([label,g])=>{
        const p=gradePosition(g,latest.level)
        if(!p||!g)return null
        return <div key={label}><div className="ed-kv"><b>{label} · {p.count} 人</b><span>同档 {p.same} 人　高于该档 {p.above} 人</span></div>
          <div className="ed-hist">{performanceGrades.map((name,i)=><div key={name} data-own={i===latest.level}>
            <div><i style={{height:100*g.grades[i]/Math.max(...g.grades)+'%'}}><b>{g.grades[i]}</b></i></div>
            <span>{name}{i===latest.level&&<small>本人</small>}</span>
          </div>)}</div>
        </div>
      })}</div>
      <small>当前在册且按同一考核标准参评的人员，含本人。同档人员不分先后。</small>
    </div>}
  </div>
}

export function EngagementAnalysis({x,open}:DetailProps){
  const pairs=perspectives(x)
  const widest=pairs.slice().sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0]
  const down=x.pulse.filter(p=>p.before!=null&&p.after!=null&&p.after<p.before)
  const up=x.pulse.filter(p=>p.before!=null&&p.after!=null&&p.after>p.before)
  const count=x.pulse.filter(p=>p.before!=null&&p.after!=null).length
  const e=x.cards.engagement
  const heading=!widest?'尚无可逐项对照的同轮评价':!widest.delta?'同轮可比项目的两方评价一致':
    '对“'+widest.name+'”的评价'+(pairs.length>1?'分歧最大':'有差异')+'，领导评分比 360° 评价'+(widest.delta>0?'高':'低')+' '+Math.abs(widest.delta)+' 分'
  const change=down.length?down.map(p=>p.name).join('、')+'较上期下降。'+(down.some(p=>p.name==='资源支持')?'调整职责时应一并了解资源支持情况。':'讨论职责变化时，可结合本人回访了解原因。'):
    count?up.length?up.map(p=>p.name).join('、')+'较上期改善，可结合评价原话了解具体变化。':'两期可比回访项目均持平。':'只有同一主题的两次回访可以判断变化。'
  return <div className="ed-depth">
    <Reading title={heading} note={change} open={open} tab={6} metrics={[
      ['领导评价',e?.leader.toFixed(2),'满分 5 分'],['360° 评价',e?.peer.toFixed(2),'同事及下级反馈'],
      ['两期回访',count?count+' 项可比':null,count?'上升 '+up.length+' 项 · 下降 '+down.length+' 项':'暂无可比记录']
    ]}/>
    {!!pairs.length&&<div><h4>同一行为的两方评价<small>{x.overview.cycle} · 5 分制</small></h4>
      <div className="ed-gaps">
        <div><small>评价项</small><small>1 至 5 分</small><small>领导</small><small>360°</small><small>分差</small></div>
        {pairs.map(r=><div key={r.name}><span>{r.name}</span>
          <div className="ed-axis"><i style={{left:(Math.min(r.manager,r.others)-1)*25+'%',width:Math.abs(r.delta)*25+'%'}}/>
            <b style={{left:(r.manager-1)*25+'%'}}/><b style={{left:(r.others-1)*25+'%'}}/></div>
          <b>{r.manager.toFixed(2)}</b><b>{r.others.toFixed(2)}</b><span>{r.delta>0?'+':''}{r.delta.toFixed(2)}</span>
        </div>)}
      </div>
      <small>360° 各项按同事与下级的有效反馈人数加权。下方可逐项查看各方评价原话。</small>
    </div>}
  </div>
}
