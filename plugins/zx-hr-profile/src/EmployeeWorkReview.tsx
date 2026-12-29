import {useState} from 'react'
import {loadReview} from './employee-depth.ts'
import {Reading,type DetailProps} from './EmployeeDepth'
import {comparison} from './employee-cards'

const measures=[['饱和度','%',['rate','team','company']],['出勤工时',' 小时',['total','base']],['加班',' 小时',['overtime']]] as const
const legend={rate:'本人',team:'部门中位',company:'公司中位',total:'核实工时',base:'净应出勤',overtime:'已含加班'}
const compact=(v:number|null,unit='')=>v==null?'—':Number(v.toFixed(1))+unit
const month=(m:string)=>Number(m.slice(-2))+' 月'
type Rows=ReturnType<typeof loadReview>

function WorkPlot({rows,index,select,metric}:{rows:Rows;index:number;select:(i:number)=>void;metric:number}){
  const [,unit,keys]=measures[metric]
  const scaled=rows.flatMap(row=>keys.flatMap(k=>row[k]==null?[]:[row[k]]))
  const step=metric===0?10:metric===1?25:5
  const floor=metric===0?Math.max(0,Math.floor((Math.min(100,...scaled)-4)/step)*step):0
  const band=Math.max(step,Math.ceil((Math.max(metric===0?100:0,...scaled)-floor+1)/(step*4))*step)
  const pos=(v:number)=>100-100*(v-floor)/(band*4)
  const left=(i:number)=>100*(i+.5)/rows.length
  const current=rows[index]
  return <div className="ed-plot">
    <div className="ed-legend">{keys.map((k,j)=><span data-line={j} key={k}>
      <i/>{legend[k]} <b>{compact(current[k],unit)}</b>
    </span>)}</div>
    <div className="ed-plot-space">
      {[0,1,2,3,4].map(i=><div key={i} className="ed-grid" style={{bottom:i*25+'%'}}>
        <small>{floor+band*i}{metric===0?'%':''}</small></div>)}
      <div className="ed-pointer" style={{left:left(index)+'%'}}/>
      <svg role="img" aria-label={measures[metric][0]+'逐月对照'} viewBox="0 0 100 100" preserveAspectRatio="none">
        {keys.map((k,j)=><g key={k} data-line={j}>{rows.map((r,i)=>{
          const a=r[k],b=rows[i+1]?.[k]
          return a!=null&&b!=null?<line key={i} x1={left(i)} y1={pos(a)} x2={left(i+1)} y2={pos(b)}
            vectorEffect="non-scaling-stroke" stroke="currentColor" strokeLinecap="round" strokeWidth={j?2:3} strokeDasharray={j===1?'6 5':undefined}/>:null
        })}</g>).reverse()}
      </svg>
      <div className="ed-points" role="group" aria-label="查看月份">{rows.map((r,i)=>
        <button type="button" key={r.month} onClick={()=>select(i)} onFocus={()=>select(i)}
          aria-pressed={i===index} aria-label={r.month+' '+keys.map(k=>legend[k]+compact(r[k],unit)).join('，')}>
          {keys.map((k,j)=>r[k]!=null?<i key={k} data-line={j} style={{top:pos(r[k])+'%'}}/>:null).reverse()}
          <time>{+r.month.slice(-2)}</time>
        </button>)}</div>
    </div>
    <small>{rows[0].month} 至 {rows.at(-1)!.month}　{metric===0?'按月比较，缺月断开':'单位为小时'}，选择月份查看详情</small>
  </div>
}

export function WorkReview({x,open}:DetailProps){
  const rows=loadReview(x)
  const [index,select]=useState(rows.length-1)
  const [metric,choose]=useState(0)
  const m=rows[index],last=rows.at(-1)
  const work=x.overview.work
  if(!m||!last)return <p>暂缺完整考勤周期，无法比较月度变化。</p>
  let run=0
  for(const r of rows.slice().reverse()){
    if(r.rate==null||r.rate<=105)break
    run++
  }
  const valid=rows.filter(r=>r.rate!=null)
  const high=valid.filter(r=>r.rate!>105)
  const rank=comparison(x.cards.load)
  const diff=last.rate!=null&&last.team!=null?Number((last.rate-last.team).toFixed(1)):null
  const text=diff===null?'':diff===0?'与部门中位数持平。':(diff>0?'高于':'低于')+'部门中位数 '+Math.abs(diff)+' 个百分点。'
  const title=last.rate==null?'最近一个月缺少有效饱和度':run>=3?'连续 '+run+' 个月饱和度超过 105%':
    month(last.month)+'饱和度 '+last.rate+'%'+(last.delta==null?'':last.delta===0?'，与上月持平':'，环比'+(last.delta>0?'上升 ':'下降 ')+Math.abs(last.delta)+' 个百分点')
  const note=(text?month(last.month)+text:'')+(run>=3?'若安排跨部门支援，宜同步调整原岗职责，避免两边重复计算可用人力。':
    last.rate==null?'本期保留原始工时，不推算可用时间。':last.reason)
  return <div className="ed-depth">
    <Reading title={title} note={note} open={open} tab={7} metrics={[
      ['本年累计饱和度',compact(work?.rate??null,'%'),work?work.start+' 至 '+work.end:'暂无完整周期'],
      ['部门饱和度排名',rank,'同一考勤周期'],['超过 105% 的月份',valid.length?high.length+' / '+valid.length+' 个月':null,'图中有效月份']
    ]}/>
    <div>
      <div className="ed-title"><h4>月度负荷变化</h4><div className="ed-switch" role="group" aria-label="工作投入指标">
        {measures.map(([label],i)=><button type="button" key={i} aria-pressed={metric===i} onClick={()=>choose(i)}>{label}</button>)}
      </div></div>
      <div className="ed-pair ed-work">
        <WorkPlot rows={rows} index={index} select={select} metric={metric}/>
        <div className="ed-detail" aria-live="polite"><small>{m.month} · 工作饱和度</small>
          <div className="ed-mainvalue"><b>{compact(m.rate,'%')}</b><span>{m.delta==null?'暂无可比上月':m.delta===0?'环比持平':'环比 '+(m.delta>0?'+':'')+m.delta+' 个百分点'}</span></div>
          <div className="ed-kv"><span>核实工时</span><b>{compact(m.total,' 小时')}</b></div>
          <div className="ed-kv"><span>其中已含加班</span><b>{compact(m.overtime,' 小时')}</b></div>
          <div className="ed-kv"><span>净应出勤</span><b>{compact(m.base,' 小时')}</b></div>
          <p>{m.reason}</p>
        </div>
      </div>
      {metric===0&&<small>同月个人饱和度的中位数，按当前在册范围统计。{m.teamCount?'部门 '+m.teamCount+' 人。':''}{m.companyCount?'公司 '+m.companyCount+' 人。':''}不足 5 人不显示。</small>}
    </div>
    {work&&<div>
      <h4>休假与出差<small>{work.start} 至 {work.end}</small></h4>
      <div className="ed-calendar" role="group" aria-label="月度休假与出差">
        <div><span>月份</span><span>休假</span><span>出差</span></div>
        {rows.map((r,i)=>r.month>=work.start&&r.month<=work.end&&<button key={r.month} type="button" aria-pressed={index===i} onClick={()=>select(i)}
          aria-label={r.month+' 休假'+compact(r.leave,' 天')+'，出差'+compact(r.days,' 天')}>
          <time>{+r.month.slice(-2)}</time>
          {(['leave','days'] as const).map(k=><span key={k}><i style={{opacity:r[k]?Math.min(.34,.07+r[k]*.045):0}}/>{r[k]??'—'}</span>)}
        </button>)}
      </div>
      <div className="ed-year">
        <div><span>平均下班时间</span><b>{x.cards.checkout||'—'}</b><small>{x.cards.days?x.cards.days+' 个现场工作日':'暂无现场记录'}</small></div>
        <div><span>已休年假</span><b>{compact(x.cards.vacation??null,' 天')}</b><small>各类休假合计 {work.leave} 个工作日</small></div>
        <div><span>出差</span><b>{work.trips} 次</b><small>累计 {work.days} 个自然日</small></div>
      </div>
      <small>饱和度按总核实工时除以扣除休假的应出勤工时计算。休假按工作日，出差按自然日去重。</small>
    </div>}
  </div>
}
