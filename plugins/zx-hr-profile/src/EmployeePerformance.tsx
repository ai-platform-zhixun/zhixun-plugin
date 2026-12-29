import type { EmployeeReading } from './employee-reading'
import { performanceGrades } from './employee-performance'

type Review=EmployeeReading['performance']
const bands=['低','中','高']
const development=[
  ['分析适岗难点','巩固岗位技能','深化专业优势'],
  ['补足能力差距','拓展专业能力','培养专业骨干'],
  ['关注岗位匹配','拓宽实践领域','探索更大职责']
]

function PerformanceDistribution({review:r}:{review:Review}){
  const rows=[['部门',r.team],['公司',r.company]] as const
  if(!r.team&&!r.company)return null
  return <div className="ep-distribution">
    <h4>{r.year} 年绩效分布<small>当前在册人员中同标准参评者</small></h4>
    {rows.map(([name,group])=>group?<div className="ep-cohort" key={name}>
      <span>{name} <b>{group.count}</b> 人</span>
      <div className="ep-grade-bar" role="img" aria-label={name+' '+group.grades.map((n,i)=>performanceGrades[i]+n+'人').join('，')}>
        {group.grades.map((n,i)=><i key={i} data-grade={i} title={performanceGrades[i]+' '+n+' 人'} style={{flex:n}}/>)}
      </div>
      <span>优秀 <b>{group.grades[0]}</b> 人 · {(100*group.grades[0]/group.count).toFixed(1)}%</span>
    </div>:null)}
    <div className="ep-grades">{performanceGrades.map((g,i)=><span key={g}><i data-grade={i}/>{g}</span>)}</div>
  </div>
}

function NineBox({review:r}:{review:Review}){
  const g=r.grid
  return <div className="ep-nine ep-field">
    <h4>绩效九宫格<small>{r.year} 年度{g?' · 人才盘点':''}</small></h4>
    {g?<p><b>绩效{g.performance} · 潜力{g.potential}</b>　{g.note}</p>:<p>{r.missing}</p>}
    <div className="ep-matrix" role="group" aria-label="横轴年度绩效，纵轴发展潜力">
      <small>发展潜力</small>
      <div>{bands.slice().reverse().map((y,i)=>
        <div className="ep-matrix-row" key={y}><small>{y}</small>
          {bands.map((x,j)=>{
            const active=g?.performance===x&&g.potential===y
            return <div key={x} aria-label={'绩效'+x+'、潜力'+y+(active?'、本人':'')} data-placed={active} data-cell-tone={j+2-i}>
              {active&&<strong>本人</strong>}
              <span>{development[2-i][j]}</span>
            </div>
          })}
        </div>)}
        <div className="ep-matrix-row ep-axis"><span/>{['低 · 待改进','中 · 合格或良好','高 · 优秀'].map(t=><small key={t}>{t}</small>)}</div>
      </div>
    </div>
    <small className="ep-axis-name">年度绩效</small>
    <small>{g?'潜力取自 '+g.date+' 独立人才盘点。':'潜力仅采用同年度独立盘点。'}格内文字为培养建议。</small>
  </div>
}

export function EmployeePerformance({x,detailed=false}:{x:EmployeeReading;detailed?:boolean}){
  const r=x.performance
  return <div className="ep-results">
    <div className="ep-review">
      <h4>近三年绩效盘点</h4>
      <div className="ep-review-status"><b>{r.tag}</b>
        <span>{r.count?'参评 '+r.count+' 年，优秀 '+r.excellent+' 次':'暂无正式考核结果'}</span>
      </div>
      <div className="ep-annual">{r.series.slice().reverse().map((a,i)=>
        <div key={i}><small>{r.year-2+i} 年</small><b data-best={a?.level===0}>{a?.result||'—'}</b>
          <small>{a&&a.level>=0?a.period:a?'未定级':'暂无记录'}</small></div>
      )}</div>
      {detailed?<div className="ed-years">{r.series.slice().reverse().map((a,i)=>{
        const year=String(r.year-2+i)
        const jobs=x.jobs.filter(j=>j.生效日<=year+'-12-31'&&(!j.止日||j.止日>=year+'-01-01')).reverse()
        return <div key={year}><small>{year} 年</small><span>{jobs.map(j=>j.部门+' · '+j.岗位).join(' → ')||'未匹配任职记录'}</span>
          {a?.date&&<small>公布于 {a.date}</small>}</div>
      })}</div>:<PerformanceDistribution review={r}/>}
    </div>
    <NineBox review={r}/>
    <div className="ep-award-line"><b>奖惩情况</b>
      {x.awards.length?x.awards.map((a,i)=><span key={i}>{[a.获得日,a.层级,a.名称,a.角色].filter(Boolean).join(' · ')}</span>):
        <span>暂无表彰或奖励记录</span>}
      <small>处分资料未接入</small>
    </div>
  </div>
}
